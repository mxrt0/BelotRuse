using System.Buffers.Text;
using System.Net;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading.Channels;
using BelotRuse.Api.Accounts;
using BelotRuse.Api.Cups;
using BelotRuse.Api.Rooms;

namespace BelotRuse.Api.Social;

/// <summary>
/// The "Push" configuration section: one secret, 32 random bytes in base64url. Without it (or without accounts)
/// notifications are off and the site doesn't mention them. Changing the key ends every existing subscription.
/// </summary>
public sealed class PushOptions
{
    public string? PrivateKey { get; init; }
    /// <summary>Who push services can contact about this server: the site's address.</summary>
    public string Subject { get; init; } = "https://kartarena.bg";

    private ECParameters? _key;
    private bool _read;

    /// <summary>The site's key pair, or null when it is missing or not a valid key.</summary>
    public ECParameters? Key
    {
        get
        {
            if (_read) return _key;
            _read = true;
            if (PushRules.Decode(PrivateKey?.Trim(), 32) is not { } secret) return _key = null;
            try { return _key = PushCrypto.KeyPair(secret); }
            catch (Exception error) when (error is CryptographicException or PlatformNotSupportedException) { return _key = null; }
        }
    }

    public bool Ready => Key is not null;
    public string? PublicKey => Key is { } key ? Base64Url.EncodeToString(PushCrypto.PublicKey(key)) : null;
}

/// <summary>What the service worker shows, in the device's language. A newer notification with the same tag replaces the older one.</summary>
public sealed record PushMessage(string Title, string Body, string Url, string Tag)
{
    public required TimeSpan KeepFor { get; init; }
    public bool Urgent { get; init; }
}

/// <summary>
/// Sends notifications from a queue, so no hub call or room waits on a push service. A lost one is not sent again:
/// they are about something happening now.
/// </summary>
public sealed class PushSender(IHttpClientFactory clients, IPushStore store, PushOptions options, TimeProvider time, ILogger<PushSender> logger) : BackgroundService
{
    public const string Client = "push";
    private const int Workers = 4;
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    private readonly Channel<(PushSubscription Device, PushMessage Message)> _queue =
        Channel.CreateBounded<(PushSubscription, PushMessage)>(new BoundedChannelOptions(20_000) { FullMode = BoundedChannelFullMode.DropWrite });

    public void Enqueue(PushSubscription device, PushMessage message) => _queue.Writer.TryWrite((device, message));

    protected override Task ExecuteAsync(CancellationToken stoppingToken) => Task.WhenAll(Enumerable.Range(0, Workers).Select(async _ =>
    {
        await foreach (var (device, message) in _queue.Reader.ReadAllAsync(stoppingToken))
        {
            try { await Send(device, message, stoppingToken); }
            catch (Exception error) when (error is not OperationCanceledException || !stoppingToken.IsCancellationRequested)
            {
                logger.LogWarning("A notification could not be sent: {Error}.", error.GetType().Name);
            }
        }
    }));

    /// <summary>One request to the device's push service; a device it no longer knows is removed.</summary>
    public async Task Send(PushSubscription device, PushMessage message, CancellationToken cancellation)
    {
        // Checked again here: this is where the server would call an address it was given.
        if (options.Key is not { } key || !PushRules.IsPushService(device.Endpoint)) return;
        var address = new Uri(device.Endpoint);
        var payload = JsonSerializer.SerializeToUtf8Bytes(new { message.Title, message.Body, message.Url, message.Tag, Lang = device.Language }, Json);
        using var request = new HttpRequestMessage(HttpMethod.Post, address)
        {
            Content = new ByteArrayContent(PushCrypto.Encrypt(payload,
                PushRules.Decode(device.P256dh, PushCrypto.KeyLength)!, PushRules.Decode(device.Auth, PushCrypto.AuthLength)!))
        };
        request.Content.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
        request.Content.Headers.ContentEncoding.Add("aes128gcm");
        request.Headers.TryAddWithoutValidation("Authorization",
            PushCrypto.Authorization(key, address.GetLeftPart(UriPartial.Authority), options.Subject, time.GetUtcNow().AddHours(12)));
        request.Headers.Add("TTL", ((int)message.KeepFor.TotalSeconds).ToString(System.Globalization.CultureInfo.InvariantCulture));
        request.Headers.Add("Urgency", message.Urgent ? "high" : "normal");
        // Replaces one with the same tag that is still waiting for the device.
        request.Headers.Add("Topic", message.Tag);

        using var response = await clients.CreateClient(Client).SendAsync(request, cancellation);
        if (response.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.Gone) await store.Forget(device.Endpoint, cancellation);
        // Never the address itself: it is the device's secret.
        else if (!response.IsSuccessStatusCode) logger.LogWarning("{Host} refused a notification: {Status}.", address.Host, (int)response.StatusCode);
    }
}

/// <summary>
/// Decides who is told what. Only players with no open tab get a notification; anyone on the site already sees
/// invites and messages there. A notification says who wrote, never what.
/// </summary>
public sealed class PushNotifications(IPushStore store, PushSender sender, Presence presence, IProfileStore profiles, IMessageStore messages,
    TimeProvider time, ILogger<PushNotifications> logger)
{
    /// <summary>One notification per conversation in this time, however many messages come.</summary>
    public static readonly TimeSpan MessagePause = TimeSpan.FromMinutes(5);
    /// <summary>
    /// A closed tab or a locked phone counts as open until SignalR misses its pings (30 seconds). A message in that time
    /// is looked at again after this, and notified if nobody is there and it is still unread.
    /// </summary>
    public TimeSpan SecondLook { get; init; } = TimeSpan.FromSeconds(45);
    private static readonly TimeSpan InviteLife = TimeSpan.FromMinutes(10);

    private readonly Lock _lock = new();
    private readonly Dictionary<(Guid From, Guid To), DateTimeOffset> _messages = [];
    private readonly HashSet<(Guid From, Guid To)> _waiting = [];

    /// <summary>Which of a player's friends are away but can be invited by a notification.</summary>
    public async Task<IReadOnlyList<Guid>> Reachable(IReadOnlyCollection<Guid> friends, CancellationToken cancellation) =>
        await store.Reachable(friends.Where(Away).ToArray(), PushKind.Invites, cancellation);

    private bool Away(Guid userId) => presence.Status(userId).State == FriendPresence.Offline;

    public async Task Invite(TableInvite invite, Guid to, CancellationToken cancellation)
    {
        foreach (var device in await store.Devices(to, PushKind.Invites, cancellation))
        {
            var (from, game) = (Name(device, invite.FromName), GameNames.TryGetValue(invite.Game, out var names) ? Say(device, names.Bulgarian, names.English) : invite.Game);
            sender.Enqueue(device, new PushMessage(Say(device, $"{from} те кани на маса", $"{from} invites you to a table"),
                Say(device, $"{game}, маса {invite.RoomCode}", $"{game}, table {invite.RoomCode}"),
                Page(device, $"{invite.Game}?room={invite.RoomCode}&join"), Tag("invite", invite.FromId)) { KeepFor = InviteLife, Urgent = true });
        }
    }

    /// <summary>Never throws: the message is already stored, whatever happens to its notification.</summary>
    public async Task Message(Guid from, Guid to, CancellationToken cancellation)
    {
        try
        {
            if (!Away(to))
            {
                // One second look per conversation covers every message sent meanwhile.
                lock (_lock) if (!_waiting.Add((from, to))) return;
                try { await Task.Delay(SecondLook, cancellation); }
                finally { lock (_lock) _waiting.Remove((from, to)); }
                if (!Away(to) || !(await messages.Conversations(to, cancellation)).Any(item => item.FriendId == from && item.Unread > 0)) return;
            }
            var devices = await store.Devices(to, PushKind.Messages, cancellation);
            if (devices.Count == 0) return;
            var now = time.GetUtcNow();
            lock (_lock)
            {
                foreach (var old in _messages.Where(item => now - item.Value >= MessagePause).Select(item => item.Key).ToArray()) _messages.Remove(old);
                if (!_messages.TryAdd((from, to), now)) return;
            }
            var name = (await profiles.GetOrCreate(from, cancellation)).DisplayName;
            foreach (var device in devices)
                sender.Enqueue(device, new PushMessage(Name(device, name), Say(device, "Ново съобщение", "New message"),
                    Page(device, $"friends?chat={from}"), Tag("message", from)) { KeepFor = TimeSpan.FromDays(1), Urgent = true });
        }
        catch (Exception error) { logger.LogWarning("Could not notify about a message: {Error}.", error.GetType().Name); }
    }

    /// <summary>Tells everyone who asked, once per cup. Returns whether this call was the one that sent it.</summary>
    public async Task<bool> Cup(CupWindow cup, string starts, string ends, CancellationToken cancellation)
    {
        if (!await store.ClaimReminder(cup.Id, cancellation)) return false;
        foreach (var (userId, device) in await store.CupDevices(cancellation))
            if (Away(userId))
                sender.Enqueue(device, new PushMessage(
                    Say(device, $"Турнир по {CupNames[cup.Game]} в {starts}", $"{GameNames[cup.Game].English} tournament at {starts}"),
                    Say(device, $"Играе се до {ends}. Участието е безплатно.", $"Runs until {ends}, Sofia time. Free to enter."),
                    Page(device, "cups"), Tag("cup", cup.Game)) { KeepFor = cup.EndsAt - time.GetUtcNow() });
        return true;
    }

    private static string Say(PushSubscription device, string bulgarian, string english) => device.Language == PushRules.English ? english : bulgarian;
    private static string Name(PushSubscription device, string name) => name.Length > 0 && name != ProfileRules.Unnamed ? name : Say(device, ProfileRules.Unnamed, "Player");
    /// <summary>A page of the site in the device's language; public/sw.js opens only these two kinds of address.</summary>
    private static string Page(PushSubscription device, string route) => Say(device, "/#/", "/en/#/") + route;

    private static readonly Dictionary<string, (string Bulgarian, string English)> GameNames = new()
    {
        [TableSeat.Belote] = ("Белот", "Belote"), [TableSeat.Poker] = ("Покер", "Poker"), [TableSeat.Santase] = ("Сантасе", "Santase")
    };
    private static readonly Dictionary<string, string> CupNames = new() { [TableSeat.Belote] = "белот", [TableSeat.Santase] = "сантасе" };

    /// <summary>At most 32 characters, as the Topic header allows, and hashed so push services never see an account id.</summary>
    private static string Tag(string kind, object about) =>
        Base64Url.EncodeToString(SHA256.HashData(Encoding.UTF8.GetBytes($"{kind}:{about}")).AsSpan(0, 24));
}

/// <summary>
/// Reminds players shortly before a cup. The free server sleeps, so .github/workflows/cup-reminders.yml wakes it in time;
/// an hour's difference between summer and winter only means one of its calls finds nothing to do.
/// </summary>
public sealed class CupReminders(PushNotifications push, CupSchedule schedule, TimeProvider time, ILogger<CupReminders> logger) : BackgroundService
{
    public static readonly TimeSpan Before = TimeSpan.FromMinutes(30);
    private readonly HashSet<string> _done = [];

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1), time);
        do
        {
            try { await SendDue(stoppingToken); }
            catch (Exception error) when (error is not OperationCanceledException) { logger.LogWarning(error, "Could not send cup reminders."); }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }

    public async Task SendDue(CancellationToken cancellation)
    {
        var now = time.GetUtcNow();
        foreach (var game in CupSchedule.Games)
        {
            if (schedule.Next(game, now) is not { } cup || cup.StartsAt - now > Before || _done.Contains(cup.Id)) continue;
            if (await push.Cup(cup, schedule.LocalTime(cup.StartsAt), schedule.LocalTime(cup.EndsAt), cancellation))
                logger.LogInformation("Sent the reminder for {Cup}.", cup.Id);
            _done.Add(cup.Id);
        }
    }
}

public static class PushEndpoints
{
    public sealed record DeviceBody(string? Endpoint, string? P256dh, string? Auth, bool Invites, bool Messages, bool Cups, string? Language = null);
    public sealed record EndpointBody(string? Endpoint);
    public sealed record LanguageBody(string? Endpoint, string? Language);

    public static void AddPushNotifications(this IServiceCollection services)
    {
        services.AddHttpClient(PushSender.Client, client => client.Timeout = TimeSpan.FromSeconds(10))
            // A push service never redirects; following one could lead the server anywhere.
            .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler { AllowAutoRedirect = false, UseCookies = false })
            // Its request logs would hold the devices' addresses.
            .RemoveAllLoggers();
        services.AddSingleton<PushSender>();
        services.AddHostedService(provider => provider.GetRequiredService<PushSender>());
        services.AddSingleton<PushNotifications>();
        services.AddHostedService<CupReminders>();
    }

    /// <summary>Signed-in only. The address goes in the body, never in the URL, because it is a secret.</summary>
    public static void MapPush(this IEndpointRouteBuilder app)
    {
        var push = app.MapGroup("/api/push").RequireAuthorization();
        push.MapPost("/status", async (EndpointBody body, ClaimsPrincipal user, IPushStore store, CancellationToken cancel) =>
            AccountEndpoints.UserId(user) is not { } id ? Results.Unauthorized()
                : PushRules.IsPushService(body.Endpoint) && await store.Choices(id, body.Endpoint!, cancel) is { } choices ? Results.Ok(choices)
                : Results.NoContent());
        push.MapPut("", async (DeviceBody body, ClaimsPrincipal user, IPushStore store, CancellationToken cancel) =>
        {
            if (AccountEndpoints.UserId(user) is not { } id) return Results.Unauthorized();
            var device = new PushSubscription(body.Endpoint ?? "", body.P256dh ?? "", body.Auth ?? "", PushRules.Language(body.Language));
            var choices = new PushChoices(body.Invites, body.Messages, body.Cups);
            if (!choices.Any || !PushRules.IsValid(device)) return Results.BadRequest("Unknown push subscription.");
            await store.Save(id, device, choices, cancel);
            return Results.NoContent();
        });
        push.MapPost("/language", async (LanguageBody body, ClaimsPrincipal user, IPushStore store, CancellationToken cancel) =>
        {
            if (AccountEndpoints.UserId(user) is not { } id) return Results.Unauthorized();
            if (body.Endpoint is { Length: > 0 } endpoint) await store.SetLanguage(id, endpoint, PushRules.Language(body.Language), cancel);
            return Results.NoContent();
        });
        push.MapPost("/remove", async (EndpointBody body, ClaimsPrincipal user, IPushStore store, CancellationToken cancel) =>
        {
            if (AccountEndpoints.UserId(user) is not { } id) return Results.Unauthorized();
            if (body.Endpoint is { Length: > 0 } endpoint) await store.Remove(id, endpoint, cancel);
            return Results.NoContent();
        });
    }
}
