using System.Buffers.Text;
using System.Collections.Concurrent;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using BelotRuse.Api.Accounts;
using BelotRuse.Api.Cups;
using BelotRuse.Api.Poker;
using BelotRuse.Api.Rooms;
using BelotRuse.Api.Santase;
using BelotRuse.Api.Social;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using Microsoft.Extensions.Logging.Abstractions;

namespace BelotRuse.Tests.Social;

public sealed class PushTests
{
    // The example in RFC 8291, section 5 and appendix A. Published test values, not anyone's keys.
    private const string SenderPrivate = "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw";
    private const string SenderPublic = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
    private const string BrowserPrivate = "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94";
    private const string BrowserPublic = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";
    private const string Auth = "BTBZMqHH6r4Tts7J_aSIgg";
    private const string Salt = "DGv6ra1nlYgDCS1FRnbzlw";
    private const string Body = "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN";

    private static byte[] Bytes(string text) => Base64Url.DecodeFromChars(text);
    private static PushSubscription Device(string name) => new($"https://fcm.googleapis.com/fcm/send/{name}", BrowserPublic, Auth);

    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now = new(2030, 1, 6, 12, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    /// <summary>Stands in for the browsers' push services and keeps what was sent.</summary>
    private sealed class Services : HttpMessageHandler, IHttpClientFactory
    {
        public readonly ConcurrentQueue<(HttpRequestMessage Request, byte[] Body)> Sent = [];
        public HttpStatusCode Answer = HttpStatusCode.Created;
        public HttpClient CreateClient(string name) => new(this, disposeHandler: false);
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellation)
        {
            Sent.Enqueue((request, await request.Content!.ReadAsByteArrayAsync(cancellation)));
            return new HttpResponseMessage(Answer);
        }
    }

    /// <summary>What a browser does with a notification: the receiving half of RFC 8291.</summary>
    private static JsonElement Read(byte[] body)
    {
        using var browser = ECDiffieHellman.Create(PushCrypto.KeyPair(Bytes(BrowserPrivate)));
        var senderKey = body[21..86];
        using var sender = ECDiffieHellman.Create(new ECParameters { Curve = ECCurve.NamedCurves.nistP256, Q = new ECPoint { X = senderKey[1..33], Y = senderKey[33..] } });
        var material = HKDF.DeriveKey(HashAlgorithmName.SHA256, browser.DeriveRawSecretAgreement(sender.PublicKey), 32, Bytes(Auth),
            [.. "WebPush: info\0"u8, .. Bytes(BrowserPublic), .. senderKey]);
        var key = HKDF.DeriveKey(HashAlgorithmName.SHA256, material, 16, body[..16], "Content-Encoding: aes128gcm\0"u8.ToArray());
        var nonce = HKDF.DeriveKey(HashAlgorithmName.SHA256, material, 12, body[..16], "Content-Encoding: nonce\0"u8.ToArray());
        var plain = new byte[body.Length - 86 - 16];
        using var aes = new AesGcm(key, 16);
        aes.Decrypt(nonce, body[86..^16], body[^16..], plain);
        Assert.That(plain[^1], Is.EqualTo(2), "the last record's mark");
        return JsonDocument.Parse(plain.AsMemory(..^1)).RootElement;
    }

    private static RoomManager Rooms()
    {
        var deals = new DealService();
        var announcements = new AnnouncementService();
        return new RoomManager(deals, new BiddingService(deals), new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(), announcements), announcements, new DropCardsService(), new RuseScoringOptions());
    }

    private Clock _clock = null!;
    private Services _services = null!;
    private InMemoryPushStore _store = null!;
    private Presence _presence = null!;
    private PushSender _sender = null!;
    private PushNotifications _push = null!;
    private InMemoryMessageStore _messages = null!;
    private static readonly PushOptions Options = new() { PrivateKey = SenderPrivate };
    private static readonly PushChoices Everything = new(true, true, true);
    private readonly Guid _ana = Guid.NewGuid(), _boris = Guid.NewGuid();

    [SetUp]
    public async Task SetUp()
    {
        _clock = new Clock();
        _services = new Services();
        _store = new InMemoryPushStore();
        var lifecycle = new RoomLifecycleOptions();
        _presence = new Presence(Rooms(), new PokerRooms(TimeProvider.System, lifecycle), new SantaseRooms(TimeProvider.System, lifecycle, new ActionTimingOptions()), _clock);
        _sender = new PushSender(_services, _store, Options, _clock, NullLogger<PushSender>.Instance);
        var profiles = new InMemoryProfileStore();
        await profiles.Save(_ana, (await profiles.GetOrCreate(_ana, default)) with { DisplayName = "Ана" }, default);
        _push = new PushNotifications(_store, _sender, _presence, profiles, _messages = new InMemoryMessageStore(_clock), _clock, NullLogger<PushNotifications>.Instance)
            { SecondLook = TimeSpan.FromMilliseconds(100) };
        await _sender.StartAsync(default);
    }

    [TearDown]
    public async Task TearDown()
    {
        await _sender.StopAsync(default);
        _sender.Dispose();
        _services.Dispose();
    }

    private async Task<JsonElement[]> Sent(int count)
    {
        for (var wait = 0; wait < 200 && _services.Sent.Count < count; wait++) await Task.Delay(10);
        await Task.Delay(50);
        Assert.That(_services.Sent, Has.Count.EqualTo(count));
        return _services.Sent.Select(item => Read(item.Body)).ToArray();
    }

    [Test]
    public void EncryptsExactlyLikeThePublishedExample()
    {
        using var sender = ECDiffieHellman.Create(PushCrypto.KeyPair(Bytes(SenderPrivate)));
        var body = PushCrypto.Encrypt(Encoding.UTF8.GetBytes("When I grow up, I want to be a watermelon"), Bytes(BrowserPublic), Bytes(Auth), sender, Bytes(Salt));
        Assert.That(Base64Url.EncodeToString(body), Is.EqualTo(Body));
        Assert.That(Options.PublicKey, Is.EqualTo(SenderPublic), "the public key is worked out from the private one");
    }

    [Test]
    public void SignsForOnePushServiceWithTheSitesKey()
    {
        var header = PushCrypto.Authorization(Options.Key!.Value, "https://push.example.net", "https://kartarena.bg", DateTimeOffset.FromUnixTimeSeconds(1453523768));
        var parts = header["vapid t=".Length..].Split(", k=");
        var token = parts[0].Split('.');
        using var key = ECDsa.Create(new ECParameters { Curve = ECCurve.NamedCurves.nistP256, Q = Options.Key!.Value.Q });
        using var claims = JsonDocument.Parse(Bytes(token[1]));
        Assert.Multiple(() =>
        {
            Assert.That(parts[1], Is.EqualTo(SenderPublic));
            Assert.That(Encoding.UTF8.GetString(Bytes(token[0])), Is.EqualTo("""{"typ":"JWT","alg":"ES256"}"""));
            Assert.That(claims.RootElement.GetRawText(), Is.EqualTo("""{"aud":"https://push.example.net","exp":1453523768,"sub":"https://kartarena.bg"}"""));
            Assert.That(key.VerifyData(Encoding.ASCII.GetBytes($"{token[0]}.{token[1]}"), Bytes(token[2]), HashAlgorithmName.SHA256), Is.True);
        });
    }

    [TestCase(null), TestCase(""), TestCase("not a key!"), TestCase("AAAA"), TestCase("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"), TestCase("_____________________________________________")]
    public void WithoutAUsableKeyNotificationsStayOff(string? key)
    {
        var options = new PushOptions { PrivateKey = key };
        Assert.That((options.Ready, options.PublicKey), Is.EqualTo((false, (string?)null)));
    }

    [TestCase("https://fcm.googleapis.com/fcm/send/abc", true)]
    [TestCase("https://updates.push.services.mozilla.com/wpush/v2/abc", true)]
    [TestCase("https://db5p.notify.windows.com/w/?token=abc", true)]
    [TestCase("https://web.push.apple.com/abc", true)]
    [TestCase("http://fcm.googleapis.com/fcm/send/abc", false)]
    [TestCase("https://fcm.googleapis.com:8443/abc", false)]
    [TestCase("https://user@fcm.googleapis.com/abc", false)]
    [TestCase("https://fcm.googleapis.com@evil.example/abc", false)]
    [TestCase("https://fcm.googleapis.com.evil.example/abc", false)]
    [TestCase("https://evilpush.apple.com/abc", false)]
    [TestCase("https://localhost/abc", false)]
    [TestCase("https://169.254.169.254/latest/meta-data", false)]
    [TestCase("file:///etc/passwd", false)]
    [TestCase(null, false)]
    public void OnlyTheBrowsersOwnPushServicesAreAccepted(string? endpoint, bool accepted) =>
        Assert.That(PushRules.IsPushService(endpoint), Is.EqualTo(accepted));

    [Test]
    public void AKeyMustBeARealPoint()
    {
        var off = Bytes(BrowserPublic);
        off[40] ^= 1;
        Assert.Multiple(() =>
        {
            Assert.That(PushRules.IsValid(Device("a")), Is.True);
            Assert.That(PushRules.IsValid(Device("a") with { P256dh = Base64Url.EncodeToString(off) }), Is.False);
            Assert.That(PushRules.IsValid(Device("a") with { P256dh = "BAAA" }), Is.False);
            Assert.That(PushRules.IsValid(Device("a") with { Auth = "AAAA" }), Is.False);
        });
    }

    [Test]
    public async Task ANotificationSaysWhoWroteButNotWhat()
    {
        await _store.Save(_boris, Device("boris"), Everything, default);
        await _push.Message(_ana, _boris, default);
        var shown = (await Sent(1))[0];
        var request = _services.Sent.Single().Request;
        Assert.Multiple(() =>
        {
            Assert.That(shown.GetProperty("title").GetString(), Is.EqualTo("Ана"));
            Assert.That(shown.GetProperty("body").GetString(), Is.EqualTo("Ново съобщение"));
            Assert.That(shown.GetProperty("url").GetString(), Is.EqualTo($"/#/friends?chat={_ana}"));
            Assert.That(request.RequestUri!.AbsoluteUri, Is.EqualTo(Device("boris").Endpoint));
            Assert.That(request.Headers.GetValues("Topic").Single(), Does.Match("^[A-Za-z0-9_-]{32}$").And.EqualTo(shown.GetProperty("tag").GetString()));
            Assert.That(request.Headers.GetValues("TTL").Single(), Is.EqualTo("86400"));
            Assert.That(request.Content!.Headers.ContentEncoding.Single(), Is.EqualTo("aes128gcm"));
        });
    }

    [Test]
    public async Task ManyMessagesMakeOneNotificationUntilThePauseIsOver()
    {
        await _store.Save(_boris, Device("boris"), Everything, default);
        for (var i = 0; i < 5; i++) await _push.Message(_ana, _boris, default);
        await Sent(1);
        _clock.Now += PushNotifications.MessagePause;
        await _push.Message(_ana, _boris, default);
        await Sent(2);
    }

    [Test]
    public async Task NobodyWithAnOpenTabOrTheSwitchOffIsNotified()
    {
        await _store.Save(_boris, Device("boris"), new PushChoices(true, false, true), default);
        await _push.Message(_ana, _boris, default);
        await _store.Save(_boris, Device("boris"), Everything, default);
        _presence.Join("tab", _boris, [_ana]);
        await _push.Message(_ana, _boris, default);
        Assert.That(await _push.Reachable([_boris], default), Is.Empty);
        await Sent(0);
        _presence.Leave("tab");
        Assert.That(await _push.Reachable([_boris, Guid.NewGuid()], default), Is.EqualTo(new[] { _boris }));
        await _push.Message(_ana, _boris, default);
        await Sent(1);
    }

    [TestCase(false, true, 1), TestCase(true, true, 0), TestCase(false, false, 0)]
    public async Task AMessageToATabThatWasJustClosedIsLookedAtAgain(bool read, bool closed, int sent)
    {
        await _store.Save(_boris, Device("boris"), Everything, default);
        _presence.Join("tab", _boris, [_ana]);
        await _messages.Add(_ana, _boris, "здрасти", default);
        // The server still sees the tab when both messages come.
        var looks = new[] { _push.Message(_ana, _boris, default), _push.Message(_ana, _boris, default) };
        if (read) await _messages.MarkRead(_boris, _ana, default);
        if (closed) _presence.Leave("tab");
        await Task.WhenAll(looks);
        await Sent(sent);
    }

    [Test]
    public async Task AnInviteOpensTheTable()
    {
        await _store.Save(_boris, Device("phone"), Everything, default);
        await _store.Save(_boris, Device("laptop"), new PushChoices(true, false, false), default);
        await _push.Invite(new TableInvite(_ana, "Ана", null, TableSeat.Santase, "ABCDEF"), _boris, default);
        var shown = (await Sent(2))[0];
        Assert.That(shown.GetProperty("title").GetString(), Is.EqualTo("Ана те кани на маса"));
        Assert.That(shown.GetProperty("body").GetString(), Is.EqualTo("Сантасе, маса ABCDEF"));
        Assert.That(shown.GetProperty("url").GetString(), Is.EqualTo("/#/santase?room=ABCDEF&join"));
    }

    [Test]
    public async Task EachDeviceIsWrittenToInItsOwnLanguage()
    {
        await _store.Save(_boris, Device("phone"), Everything, default);
        await _store.Save(_boris, Device("laptop") with { Language = PushRules.English }, Everything, default);
        await _push.Invite(new TableInvite(_ana, "Играч", null, TableSeat.Santase, "ABCDEF"), _boris, default);
        var shown = (await Sent(2)).Single(item => item.GetProperty("lang").GetString() == "en");
        Assert.Multiple(() =>
        {
            Assert.That(shown.GetProperty("title").GetString(), Is.EqualTo("Player invites you to a table"));
            Assert.That(shown.GetProperty("body").GetString(), Is.EqualTo("Santase, table ABCDEF"));
            Assert.That(shown.GetProperty("url").GetString(), Is.EqualTo("/en/#/santase?room=ABCDEF&join"));
        });

        // Both devices changed language since.
        await _store.SetLanguage(_boris, Device("phone").Endpoint, PushRules.English, default);
        await _store.SetLanguage(_boris, Device("laptop").Endpoint, PushRules.Bulgarian, default);
        await _store.SetLanguage(_ana, Device("laptop").Endpoint, PushRules.English, default);
        await _push.Message(_ana, _boris, default);
        var bodies = (await Sent(4)).TakeLast(2).Select(item => (item.GetProperty("body").GetString(), item.GetProperty("url").GetString()));
        Assert.That(bodies, Is.EquivalentTo(new[] { ("New message", $"/en/#/friends?chat={_ana}"), ("Ново съобщение", $"/#/friends?chat={_ana}") }));
        Assert.That(PushRules.Language("de"), Is.EqualTo(PushRules.Bulgarian));
    }

    [TestCase(HttpStatusCode.Gone, 0), TestCase(HttpStatusCode.NotFound, 0), TestCase(HttpStatusCode.TooManyRequests, 1)]
    public async Task ABrowserThatIsGoneIsForgotten(HttpStatusCode answer, int left)
    {
        _services.Answer = answer;
        await _store.Save(_boris, Device("boris"), Everything, default);
        await _sender.Send(Device("boris"), new PushMessage("а", "б", "/", "t") { KeepFor = TimeSpan.FromMinutes(1) }, default);
        Assert.That(await _store.Export(_boris, default), Has.Count.EqualTo(left));
    }

    [Test]
    public async Task NothingIsSentToAnAddressThatIsNotAPushService()
    {
        await _sender.Send(new PushSubscription("https://localhost/steal", BrowserPublic, Auth), new PushMessage("а", "б", "/", "t") { KeepFor = TimeSpan.FromMinutes(1) }, default);
        Assert.That(_services.Sent, Is.Empty);
    }

    [Test]
    public async Task ADeviceBelongsToWhoeverTurnedItOnLastAndTheOldestGoes()
    {
        await _store.Save(_ana, Device("shared"), Everything, default);
        await _store.Save(_boris, Device("shared"), Everything, default);
        Assert.That(await _store.Choices(_ana, Device("shared").Endpoint, default), Is.Null);
        await _store.Remove(_ana, Device("shared").Endpoint, default);
        Assert.That(await _store.Choices(_boris, Device("shared").Endpoint, default), Is.EqualTo(Everything), "only its owner can remove it");
        for (var i = 0; i < PushRules.MaxDevices; i++) await _store.Save(_boris, Device($"d{i}"), Everything, default);
        Assert.That(await _store.Export(_boris, default), Has.Count.EqualTo(PushRules.MaxDevices));
        Assert.That(await _store.Choices(_boris, Device("shared").Endpoint, default), Is.Null);
    }

    // Sunday 6 January 2030, 20:00 in Sofia is 18:00 UTC; on 7 July it is 17:00 UTC.
    [TestCase("2030-01-06T17:29:00Z", 0), TestCase("2030-01-06T17:30:00Z", 1), TestCase("2030-01-06T17:59:00Z", 1), TestCase("2030-01-06T18:00:00Z", 0)]
    [TestCase("2030-07-07T16:35:00Z", 1), TestCase("2030-07-07T17:35:00Z", 0)]
    public async Task ACupReminderGoesOutOnceInTheLastHalfHour(string at, int sent)
    {
        _clock.Now = DateTimeOffset.Parse(at, System.Globalization.CultureInfo.InvariantCulture);
        await _store.Save(_ana, Device("ana"), new PushChoices(false, false, true), default);
        await _store.Save(_boris, Device("boris"), new PushChoices(true, true, false), default);
        var schedule = new CupSchedule(new CupOptions());
        // The second one is a server that restarted meanwhile.
        for (var start = 0; start < 2; start++)
        {
            using var reminders = new CupReminders(_push, schedule, _clock, NullLogger<CupReminders>.Instance);
            await reminders.SendDue(default);
            await reminders.SendDue(default);
        }
        var shown = await Sent(sent);
        if (sent > 0) Assert.That(shown[0].GetProperty("title").GetString(), Is.EqualTo("Турнир по белот в 20:00"));
        if (sent > 0) Assert.That(shown[0].GetProperty("body").GetString(), Does.Contain("до 21:30"));
    }
}
