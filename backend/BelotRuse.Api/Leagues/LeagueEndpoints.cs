using System.Security.Claims;
using BelotRuse.Api.Accounts;
using BelotRuse.Api.Billing;
using BelotRuse.Api.Cups;

namespace BelotRuse.Api.Leagues;

public sealed record CreateLeagueBody(string? Name, string? Game);

/// <summary>A league in "my leagues". Active is false while the owner has no premium: play pauses, standings stay.</summary>
public sealed record LeagueSummary(string Code, string Name, string Game, bool IsOwner, bool Active, int? Place, int Points);

public sealed record LeaguesView(IReadOnlyList<LeagueSummary> Leagues, bool Premium, bool CanCreate, int MaxOwned);

/// <summary>A member, with an id only for the owner (to remove someone).</summary>
public sealed record LeagueMemberView(string Name, string? Avatar, string? Color, string? Photo, bool IsOwner, Guid? Id);

public sealed record LeagueSeasonView(string Id, DateTimeOffset StartsAt, DateTimeOffset EndsAt, IReadOnlyList<CupRow> Standings);

/// <summary>
/// One league. Someone opening an invite link sees only the name, game, owner and size until they join.
/// </summary>
public sealed record LeagueView(string Code, string Name, string Game, string OwnerName, int MemberCount, bool IsOwner, bool IsMember,
    bool Active, IReadOnlyList<LeagueMemberView> Members, LeagueSeasonView? Season, IReadOnlyList<CupRow> Champions);

public sealed record LeagueJoinView(string Result);

public static class LeagueEndpoints
{
    public const string PremiumRequired = "premiumRequired";
    public const string TooManyOwned = "tooManyOwned";

    public static void MapLeagues(this IEndpointRouteBuilder app)
    {
        var leagues = app.MapGroup("/api/leagues").RequireAuthorization();
        leagues.MapGet("", (ClaimsPrincipal user, ILeagueStore store, ICupStore cups, IPremiumStore premium, LeagueSeasons seasons, TimeProvider time, CancellationToken cancel) =>
            List(user, store, cups, premium, seasons, time.GetUtcNow(), cancel));
        leagues.MapPost("", (CreateLeagueBody body, ClaimsPrincipal user, ILeagueStore store, IPremiumStore premium, TimeProvider time, CancellationToken cancel) =>
            Create(body, user, store, premium, time.GetUtcNow(), cancel));
        leagues.MapGet("/{code}", (string code, ClaimsPrincipal user, ILeagueStore store, ICupStore cups, IPremiumStore premium, LeagueSeasons seasons, TimeProvider time, CancellationToken cancel) =>
            Get(code, user, store, cups, premium, seasons, time.GetUtcNow(), cancel));
        leagues.MapPost("/{code}/join", (string code, ClaimsPrincipal user, ILeagueStore store, CancellationToken cancel) => Join(code, user, store, cancel));
        leagues.MapDelete("/{code}/members/{memberId:guid}", (string code, Guid memberId, ClaimsPrincipal user, ILeagueStore store, CancellationToken cancel) =>
            Remove(code, memberId, user, store, cancel));
        // Leaving: members never get their own id, so this one needs none.
        leagues.MapDelete("/{code}/membership", (string code, ClaimsPrincipal user, ILeagueStore store, CancellationToken cancel) =>
            AccountEndpoints.UserId(user) is { } id ? Remove(code, id, user, store, cancel) : Task.FromResult(Results.Unauthorized()));
        leagues.MapDelete("/{code}", (string code, ClaimsPrincipal user, ILeagueStore store, CancellationToken cancel) => Delete(code, user, store, cancel));
    }

    public static async Task<IResult> List(ClaimsPrincipal user, ILeagueStore store, ICupStore cups, IPremiumStore premium, LeagueSeasons seasons,
        DateTimeOffset now, CancellationToken cancel)
    {
        if (AccountEndpoints.UserId(user) is not { } id) return Results.Unauthorized();
        var mine = await store.ForUser(id, cancel);
        var rows = new List<LeagueSummary>();
        foreach (var league in mine)
        {
            var standing = await cups.Standing(seasons.Current(league, now).Id, id, cancel);
            rows.Add(new LeagueSummary(league.Code, league.Name, league.Game, league.OwnerId == id,
                await Active(league, premium, now, cancel), standing?.Place, standing?.Points ?? 0));
        }
        var isPremium = (await premium.Status(id, cancel)).IsActive(now);
        var owned = mine.Count(league => league.OwnerId == id);
        return Results.Ok(new LeaguesView(rows, isPremium, isPremium && owned < LeagueRules.MaxOwned, LeagueRules.MaxOwned));
    }

    public static async Task<IResult> Create(CreateLeagueBody body, ClaimsPrincipal user, ILeagueStore store, IPremiumStore premium,
        DateTimeOffset now, CancellationToken cancel)
    {
        if (AccountEndpoints.UserId(user) is not { } id) return Results.Unauthorized();
        if (!(await premium.Status(id, cancel)).IsActive(now)) return Results.Json(new { error = PremiumRequired }, statusCode: StatusCodes.Status403Forbidden);
        string name;
        try { name = LeagueRules.Name(body.Name); }
        catch (ArgumentException error) { return Results.BadRequest(new { error = error.Message }); }
        if (body.Game is not { } game || !LeagueRules.Games.Contains(game)) return Results.BadRequest(new { error = "Unknown game." });
        if ((await store.ForUser(id, cancel)).Count(league => league.OwnerId == id) >= LeagueRules.MaxOwned)
            return Results.Conflict(new { error = TooManyOwned });
        var created = await store.Create(id, name, game, cancel);
        return Results.Ok(new { code = created.Code });
    }

    public static async Task<IResult> Get(string code, ClaimsPrincipal user, ILeagueStore store, ICupStore cups, IPremiumStore premium,
        LeagueSeasons seasons, DateTimeOffset now, CancellationToken cancel)
    {
        if (AccountEndpoints.UserId(user) is not { } id) return Results.Unauthorized();
        if (await Find(code, store, cancel) is not { } league) return Results.NotFound();
        var members = await store.Members(league.Id, cancel);
        var owner = members.FirstOrDefault(member => member.UserId == league.OwnerId)?.Name ?? "Играч";
        var isOwner = league.OwnerId == id;
        var isMember = members.Any(member => member.UserId == id);
        var active = await Active(league, premium, now, cancel);
        if (!isMember)
            return Results.Ok(new LeagueView(league.Code, league.Name, league.Game, owner, members.Count, false, false, active, [], null, []));

        var season = seasons.Current(league, now);
        var standings = await cups.Standings(season.Id, LeagueRules.MaxMembers, cancel);
        var champions = await cups.Standings(seasons.Previous(league, now).Id, 3, cancel);
        return Results.Ok(new LeagueView(league.Code, league.Name, league.Game, owner, members.Count, isOwner, true, active,
            members.Select(member => new LeagueMemberView(member.Name, member.Avatar, member.Color, member.Photo,
                member.UserId == league.OwnerId, isOwner && member.UserId != id ? member.UserId : null)).ToArray(),
            new LeagueSeasonView(season.Id, season.StartsAt, season.EndsAt, standings.Select(row => Row(row, id)).ToArray()),
            champions.Where(row => row.Points > 0).Select(row => Row(row, id)).ToArray()));
    }

    public static async Task<IResult> Join(string code, ClaimsPrincipal user, ILeagueStore store, CancellationToken cancel)
    {
        if (AccountEndpoints.UserId(user) is not { } id) return Results.Unauthorized();
        if (await Find(code, store, cancel) is not { } league) return Results.NotFound();
        var result = await store.Join(league, id, cancel);
        return result is JoinResult.Joined or JoinResult.AlreadyMember
            ? Results.Ok(new LeagueJoinView(result == JoinResult.Joined ? "joined" : "alreadyMember"))
            : Results.Conflict(new LeagueJoinView(result == JoinResult.Full ? "full" : "tooMany"));
    }

    /// <summary>The owner removes a member, or a member removes themself (leaves). The owner can't leave: they delete the league.</summary>
    public static async Task<IResult> Remove(string code, Guid memberId, ClaimsPrincipal user, ILeagueStore store, CancellationToken cancel)
    {
        if (AccountEndpoints.UserId(user) is not { } id) return Results.Unauthorized();
        if (await Find(code, store, cancel) is not { } league) return Results.NotFound();
        if (memberId == league.OwnerId || (id != league.OwnerId && memberId != id)) return Results.StatusCode(StatusCodes.Status403Forbidden);
        return await store.Remove(league.Id, memberId, cancel) ? Results.NoContent() : Results.NotFound();
    }

    public static async Task<IResult> Delete(string code, ClaimsPrincipal user, ILeagueStore store, CancellationToken cancel)
    {
        if (AccountEndpoints.UserId(user) is not { } id) return Results.Unauthorized();
        if (await Find(code, store, cancel) is not { } league) return Results.NotFound();
        if (league.OwnerId != id) return Results.StatusCode(StatusCodes.Status403Forbidden);
        await store.Delete(league, cancel);
        return Results.NoContent();
    }

    /// <summary>A league plays while its owner has premium.</summary>
    public static async Task<bool> Active(League league, IPremiumStore premium, DateTimeOffset now, CancellationToken cancel) =>
        (await premium.Status(league.OwnerId, cancel)).IsActive(now);

    private static async Task<League?> Find(string code, ILeagueStore store, CancellationToken cancel) =>
        LeagueRules.Code(code) is { } normalized ? await store.Find(normalized, cancel) : null;

    private static CupRow Row(CupStanding row, Guid me) =>
        new(row.Place, row.Name, row.Avatar, row.Color, row.Photo, row.Points, row.Games, row.Wins, row.UserId == me);
}
