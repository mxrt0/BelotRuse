using System.Security.Claims;
using System.Text;
using BelotRuse.Api.Monitoring;
using Microsoft.AspNetCore.Http.HttpResults;

namespace BelotRuse.Api.Accounts;

/// <summary>What the browser needs to start: accounts (Supabase), error reports (Sentry) and visit counts (Umami).</summary>
public sealed record ClientConfig(bool Accounts, string? SupabaseUrl, string? PublishableKey)
{
    public string? SentryDsn { get; init; }
    public string? UmamiWebsiteId { get; init; }
    public string? UmamiScriptUrl { get; init; }
    /// <summary>Test accounts (development and CI only): the browser signs in with just a name, no Supabase.</summary>
    public bool DevAccounts { get; init; }
    /// <summary>The site's public key for notifications; null while they are off.</summary>
    public string? PushKey { get; init; }
}

/// <summary>What GET and PUT /api/profile return: the saved profile plus the photo address, if any.</summary>
public sealed record ProfileView(string DisplayName, ProfileSettings Settings, string? Photo)
{
    /// <summary>The address of the player's own page, and who may open it (null: never chosen, so the site explains it once).</summary>
    public Guid? PublicId { get; init; }
    public string? Visibility { get; init; }
    /// <summary>When the name can next be changed; null when it can be now.</summary>
    public DateTimeOffset? NameChangeAt { get; init; }
}

public sealed record NameBody(string? Name);

/// <summary>What PUT /api/profile/name answers. Problem is null when the name was saved: "length", "notAllowed", "taken" or "tooSoon".</summary>
public sealed record NameView(string DisplayName, DateTimeOffset? NameChangeAt, string? Problem = null);

public sealed record VisibilityBody(string? Visibility);

public sealed record PhotoView(string? Photo);

/// <summary>Everything we keep about a player, for "Изтегли моите данни" (GDPR access and portability).</summary>
public sealed record AccountExport(DateTimeOffset ExportedAt, Guid UserId, string DisplayName, ProfileSettings Settings,
    bool HasPhoto, MatchStats Belote, MatchStats Poker, IReadOnlyList<RecentMatch> Matches)
{
    /** Who may open the player's page; "players" until they choose. */
    public string ProfileVisibility { get; init; } = ProfileRules.Players;
    public DateTimeOffset? NameChangedAt { get; init; }
    public PlayerRating? BeloteRating { get; init; }
    public MatchStats? Santase { get; init; }
    public PlayerRating? SantaseRating { get; init; }
    public string? FriendCode { get; init; }
    public IReadOnlyList<string> Friends { get; init; } = [];
    public IReadOnlyList<string> Blocked { get; init; } = [];
    public IReadOnlyList<Cups.CupResult> Cups { get; init; } = [];
    public IReadOnlyList<Cups.CupAward> CupTrophies { get; init; } = [];
    /** Premium: until when, from a subscription or cup prizes. Payment details stay with Paddle. */
    public Billing.PremiumStatus? Premium { get; init; }
    /** The private leagues the player is in (their monthly points are under Cups). */
    public IReadOnlyList<string> Leagues { get; init; } = [];
    public IReadOnlyList<AchievementView> Achievements { get; init; } = [];
    public IReadOnlyList<ChallengeDay> DailyChallenges { get; init; } = [];
    public IReadOnlyList<MadeReport> Reports { get; init; } = [];
    /** Friend messages sent or received in the last 30 days; the other person appears by id only. */
    public IReadOnlyList<Social.DirectMessage> Messages { get; init; } = [];
    /** Devices with notifications on, by what each is told about. */
    public IReadOnlyList<Social.PushChoices> NotificationDevices { get; init; } = [];
}

public static class AccountEndpoints
{
    public static void MapAccounts(this WebApplication app, AccountsOptions options, MonitoringOptions monitoring, string? pushKey = null)
    {
        var api = app.MapGroup("/api");
        api.MapGet("/config", () => Config(options, monitoring, pushKey));
        api.MapGet("/leaderboard", (string? game, ClaimsPrincipal user, IServiceProvider services, CancellationToken cancel) =>
            Leaderboard(game, user, services.GetService<Leaderboard>(), cancel));
        if (options.Enabled)
        {
            var profile = api.MapGroup("/profile").RequireAuthorization();
            profile.MapGet("", (ClaimsPrincipal user, IProfileStore store, CancellationToken cancel) => Get(user, store, cancel));
            profile.MapPut("", async (HttpRequest request, ClaimsPrincipal user, IProfileStore store, CancellationToken cancel) =>
            {
                var body = await ReadLimited(request, ProfileRules.MaxRequestBytes, cancel);
                return body is null
                    ? (IResult)TypedResults.StatusCode(StatusCodes.Status413PayloadTooLarge)
                    : await Put(user, store, Encoding.UTF8.GetString(body), cancel);
            });
            profile.MapPut("/name", async (NameBody body, ClaimsPrincipal user, IProfileStore store, TimeProvider time, CancellationToken cancel) =>
                await PutName(user, store, body.Name, time.GetUtcNow(), cancel));
            profile.MapPut("/photo", async (HttpRequest request, ClaimsPrincipal user, IProfileStore store, CancellationToken cancel) =>
            {
                var body = await ReadLimited(request, PhotoRules.MaxBytes, cancel);
                return body is null
                    ? (IResult)TypedResults.StatusCode(StatusCodes.Status413PayloadTooLarge)
                    : await PutPhoto(user, store, body, cancel);
            });
            profile.MapGet("/stats", (ClaimsPrincipal user, IMatchStore matches, Billing.IPremiumStore premium, TimeProvider time, CancellationToken cancel) =>
                Stats(user, matches, cancel, premium, time));
            profile.MapGet("/achievements", async (ClaimsPrincipal user, IAchievementStore store, IChallengeStore challenges, ChallengeCalendar calendar, TimeProvider time, CancellationToken cancel) =>
                UserId(user) is { } id
                    ? Results.Ok(AchievementRules.WithStreak(await store.For(id, cancel), (await challenges.For(id, calendar.Day(time.GetUtcNow()), cancel)).Streak))
                    : Results.Unauthorized());
            profile.MapGet("/export", (ClaimsPrincipal user, IProfileStore store, IMatchStore matches, TimeProvider time, IFriendStore friends, BlockList blocks, IReportStore reports, Cups.ICupStore cups, Billing.IPremiumStore premium, IServiceProvider services, CancellationToken cancel) =>
                Export(user, store, matches, time, cancel, friends, blocks, reports, cups, premium, services.GetService<Leagues.ILeagueStore>(),
                    services.GetService<Social.IMessageStore>(), services.GetService<IAchievementStore>(), services.GetService<IChallengeStore>(), services.GetService<Social.IPushStore>()));
            profile.MapDelete("", (ClaimsPrincipal user, IProfileStore store, IMatchStore matches, Billing.IPremiumStore premium, CancellationToken cancel) =>
                DeleteAccount(user, store, matches, cancel, premium));
            profile.MapPut("/visibility", async (VisibilityBody body, ClaimsPrincipal user, IProfileStore store, CancellationToken cancel) =>
            {
                if (UserId(user) is not { } id) return Results.Unauthorized();
                if (body.Visibility is not { } visibility || !ProfileRules.Visibilities.Contains(visibility)) return Results.BadRequest("Unknown visibility.");
                await store.SetVisibility(id, visibility, cancel);
                return Results.NoContent();
            });
            FriendEndpoints.Map(api);
            PlayerEndpoints.Map(api);
            Social.MessageEndpoints.Map(api);
            BlockEndpoints.Map(api);
            profile.MapDelete("/photo", (ClaimsPrincipal user, IProfileStore store, CancellationToken cancel) => DeletePhoto(user, store, cancel));
            // Photos are public, like the names shown at the table; anyone in a room can load them.
            api.MapGet("/avatars/{userId:guid}", (Guid userId, HttpContext context, IProfileStore store, CancellationToken cancel) =>
                ServePhoto(userId, context, store, cancel));
        }
        // Unknown API paths must not fall through to index.html.
        api.MapFallback(() => TypedResults.NotFound());
    }

    public static Ok<ClientConfig> Config(AccountsOptions options, MonitoringOptions? monitoring = null, string? pushKey = null) => TypedResults.Ok((options.Supabase
        ? new ClientConfig(true, options.Origin, options.PublishableKey)
        : new ClientConfig(false, null, null)) with
        {
            DevAccounts = options.Dev,
            PushKey = pushKey,
            SentryDsn = monitoring?.BrowserDsn,
            UmamiWebsiteId = monitoring?.Analytics == true ? monitoring.UmamiWebsiteId : null,
            UmamiScriptUrl = monitoring?.Analytics == true ? monitoring.UmamiScriptUrl : null
        });

    public static async Task<Results<Ok<ProfileView>, UnauthorizedHttpResult>> Get(ClaimsPrincipal user, IProfileStore store, CancellationToken cancel)
    {
        if (UserId(user) is not { } id) return TypedResults.Unauthorized();
        var profile = await store.GetOrCreate(id, cancel);
        return TypedResults.Ok(await View(id, profile, store, cancel));
    }

    public static async Task<Results<Ok<ProfileView>, BadRequest<string>, UnauthorizedHttpResult>> Put(
        ClaimsPrincipal user, IProfileStore store, string body, CancellationToken cancel)
    {
        if (UserId(user) is not { } id) return TypedResults.Unauthorized();
        var (profile, error) = ProfileRules.Parse(body);
        if (profile is null) return TypedResults.BadRequest(error!);
        await store.Save(id, profile, cancel);
        // The saved name, which may not be the one sent.
        return TypedResults.Ok(await View(id, await store.GetOrCreate(id, cancel), store, cancel));
    }

    /// <summary>The only way to change a name: checked by the rules, unique, and once in <see cref="NameRules.ChangeDays"/> days.</summary>
    public static async Task<Results<Ok<NameView>, BadRequest<NameView>, Conflict<NameView>, UnauthorizedHttpResult>> PutName(
        ClaimsPrincipal user, IProfileStore store, string? wanted, DateTimeOffset now, CancellationToken cancel)
    {
        if (UserId(user) is not { } id) return TypedResults.Unauthorized();
        var current = (await store.GetOrCreate(id, cancel)).DisplayName;
        var name = NameRules.Clean(wanted);
        var open = NextNameChange(await store.Address(id, cancel), now);
        // Saving the same name must not use up the change.
        if (name == current) return TypedResults.Ok(new NameView(current, open));
        if (NameRules.Problem(name) is var problem and not NameProblem.None)
            return TypedResults.BadRequest(new NameView(current, open, problem == NameProblem.Length ? "length" : "notAllowed"));
        var change = await store.Rename(id, name, now, cancel);
        return change.Result switch
        {
            NameResult.Changed => TypedResults.Ok(new NameView(name, change.NextChange)),
            NameResult.Taken => TypedResults.Conflict(new NameView(current, open, "taken")),
            _ => TypedResults.Conflict(new NameView(current, change.NextChange, "tooSoon"))
        };
    }

    private static DateTimeOffset? NextNameChange(ProfileAddress address, DateTimeOffset now) =>
        address.NameChangedAt?.AddDays(NameRules.ChangeDays) is { } next && next > now ? next : null;

    public static async Task<Results<Ok<PhotoView>, BadRequest<string>, UnauthorizedHttpResult>> PutPhoto(
        ClaimsPrincipal user, IProfileStore store, byte[] body, CancellationToken cancel)
    {
        if (UserId(user) is not { } id) return TypedResults.Unauthorized();
        if (PhotoRules.Detect(body) is not { } contentType) return TypedResults.BadRequest("Unsupported image.");
        var version = await store.SavePhoto(id, body, contentType, cancel);
        return TypedResults.Ok(new PhotoView(PhotoRules.Url(id, version)));
    }

    public static async Task<Results<Ok<PhotoView>, UnauthorizedHttpResult>> DeletePhoto(ClaimsPrincipal user, IProfileStore store, CancellationToken cancel)
    {
        if (UserId(user) is not { } id) return TypedResults.Unauthorized();
        await store.DeletePhoto(id, cancel);
        return TypedResults.Ok(new PhotoView(null));
    }

    public const int RecentMatches = 10;
    /// <summary>Premium players see this many of their recent games.</summary>
    public const int PremiumRecentMatches = 100;
    public const int ExportedMatches = 10_000;

    public static async Task<Results<FileContentHttpResult, UnauthorizedHttpResult>> Export(
        ClaimsPrincipal user, IProfileStore store, IMatchStore matches, TimeProvider time, CancellationToken cancel, IFriendStore? friends = null,
        BlockList? blocks = null, IReportStore? reports = null, Cups.ICupStore? cups = null, Billing.IPremiumStore? premium = null,
        Leagues.ILeagueStore? leagues = null, Social.IMessageStore? messages = null, IAchievementStore? achievements = null, IChallengeStore? challenges = null, Social.IPushStore? push = null)
    {
        if (UserId(user) is not { } id) return TypedResults.Unauthorized();
        var profile = await store.GetOrCreate(id, cancel);
        var address = await store.Address(id, cancel);
        var stats = await matches.Stats(id, ExportedMatches, cancel);
        var social = friends is null ? null : await friends.List(id, cancel);
        var blocked = blocks is null ? [] : await blocks.List(id, cancel);
        var export = new AccountExport(time.GetUtcNow(), id, profile.DisplayName, profile.Settings,
            await store.PhotoVersion(id, cancel) is not null, stats.Belote, stats.Poker, stats.Recent)
        {
            ProfileVisibility = address.Visibility ?? ProfileRules.Players,
            NameChangedAt = address.NameChangedAt,
            BeloteRating = stats.BeloteRating,
            Santase = stats.Santase,
            SantaseRating = stats.SantaseRating,
            FriendCode = social?.Code,
            Friends = social?.Friends.Select(friend => friend.Name).ToArray() ?? [],
            Blocked = blocked.Select(person => person.Name).ToArray(),
            Reports = reports is null ? [] : await reports.Made(id, cancel),
            Cups = cups is null ? [] : await cups.Results(id, cancel),
            CupTrophies = cups is null ? [] : await cups.Awards(id, cancel),
            Premium = premium is null ? null : await premium.Status(id, cancel),
            Leagues = leagues is null ? [] : (await leagues.ForUser(id, cancel)).Select(league => league.Name).ToArray(),
            Achievements = achievements is null ? [] : await achievements.For(id, cancel),
            DailyChallenges = challenges is null ? [] : await challenges.History(id, cancel),
            Messages = messages is null ? [] : await messages.Export(id, cancel),
            NotificationDevices = push is null ? [] : await push.Export(id, cancel)
        };
        var json = System.Text.Json.JsonSerializer.SerializeToUtf8Bytes(export, ExportJson);
        return TypedResults.File(json, "application/json", "my-data.json");
    }

    private static readonly System.Text.Json.JsonSerializerOptions ExportJson = new(System.Text.Json.JsonSerializerDefaults.Web) { WriteIndented = true };

    /// <summary>Deletes the account for good: unlinks its games, then removes the sign-in, profile and photo.</summary>
    public const string CancelSubscriptionFirst = "subscriptionActive";

    public static async Task<Results<NoContent, UnauthorizedHttpResult, Conflict<string>>> DeleteAccount(
        ClaimsPrincipal user, IProfileStore store, IMatchStore matches, CancellationToken cancel, Billing.IPremiumStore? premium = null)
    {
        if (UserId(user) is not { } id) return TypedResults.Unauthorized();
        // Deleting the account would leave Paddle charging a card nobody can manage any more.
        if (premium is not null && await premium.HasBillingSubscription(id, cancel)) return TypedResults.Conflict(CancelSubscriptionFirst);
        await matches.Forget(id, cancel);
        await store.DeleteAccount(id, cancel);
        return TypedResults.NoContent();
    }

    /// <summary>Public. Empty when accounts are off; a signed-in caller's own row is marked.</summary>
    public static async Task<Results<Ok<IReadOnlyList<LeaderboardEntry>>, BadRequest<string>>> Leaderboard(
        string? game, ClaimsPrincipal user, Leaderboard? leaderboard, CancellationToken cancel)
    {
        if (game is not (MatchRecord.Belote or MatchRecord.Poker or MatchRecord.Santase)) return TypedResults.BadRequest("Unknown game.");
        if (leaderboard is null) return TypedResults.Ok<IReadOnlyList<LeaderboardEntry>>([]);
        return TypedResults.Ok(await leaderboard.Get(game, UserId(user), cancel));
    }

    public static async Task<Results<Ok<StatsView>, UnauthorizedHttpResult>> Stats(ClaimsPrincipal user, IMatchStore matches, CancellationToken cancel,
        Billing.IPremiumStore? premium = null, TimeProvider? time = null)
    {
        if (UserId(user) is not { } id) return TypedResults.Unauthorized();
        var full = premium is not null && (await premium.Status(id, cancel)).IsActive((time ?? TimeProvider.System).GetUtcNow());
        return TypedResults.Ok(await matches.Stats(id, full ? PremiumRecentMatches : RecentMatches, cancel));
    }

    public static async Task<IResult> ServePhoto(Guid userId, HttpContext context, IProfileStore store, CancellationToken cancel)
    {
        if (await store.GetPhoto(userId, cancel) is not { } photo) return TypedResults.NotFound();
        // Addresses carry the photo's version, so a versioned request can be cached for good.
        var versioned = context.Request.Query["v"] == photo.Version.ToString();
        context.Response.Headers.CacheControl = versioned ? "public, max-age=31536000, immutable" : "public, max-age=60";
        context.Response.Headers.XContentTypeOptions = "nosniff";
        return TypedResults.File(photo.Data, photo.ContentType);
    }

    private static async Task<ProfileView> View(Guid id, Profile profile, IProfileStore store, CancellationToken cancel)
    {
        var address = await store.Address(id, cancel);
        return new(profile.DisplayName, profile.Settings, await store.PhotoVersion(id, cancel) is { } version ? PhotoRules.Url(id, version) : null)
            { PublicId = address.PublicId, Visibility = address.Visibility, NameChangeAt = NextNameChange(address, DateTimeOffset.UtcNow) };
    }

    /// <summary>Supabase puts the user's id in the token's "sub" claim.</summary>
    public static Guid? UserId(ClaimsPrincipal user) =>
        Guid.TryParse(user.FindFirstValue("sub"), out var id) ? id : null;

    private static async Task<byte[]?> ReadLimited(HttpRequest request, int limit, CancellationToken cancel)
    {
        if (request.ContentLength > limit) return null;
        var buffer = new byte[limit + 1];
        var length = 0;
        int read;
        while (length < buffer.Length && (read = await request.Body.ReadAsync(buffer.AsMemory(length), cancel)) > 0) length += read;
        return length > limit ? null : buffer[..length];
    }
}
