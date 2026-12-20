using BelotRuse.Api.Poker;
using BelotRuse.Api.Rooms;
using BelotRuse.Api.Santase;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;

namespace BelotRuse.Tests.Rooms;

public sealed class TableChatTests
{
    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private Clock _clock = null!;
    private TableChat _chat = null!;

    [SetUp]
    public void SetUp()
    {
        _clock = new Clock();
        _chat = new TableChat(_clock);
    }

    [TestCase("  здравей  ", "здравей")]
    [TestCase("до\n\nскоро\t!", "до скоро !")]
    [TestCase("a\u0000b\u200Bc\u202Ed", "abcd")]
    [TestCase(" \r\n ", "")]
    [TestCase(null, "")]
    public void CleaningTrimsCollapsesSpaceAndDropsHiddenCharacters(string? text, string expected) =>
        Assert.That(TableChat.Clean(text), Is.EqualTo(expected));

    [Test]
    public void EmptyLongAndOffensiveMessagesAreRefused()
    {
        Assert.Throws<InvalidOperationException>(() => _chat.Post("belote", "AAAAAA", "South", "Ана", "   "));
        Assert.Throws<InvalidOperationException>(() => _chat.Post("belote", "AAAAAA", "South", "Ана", new string('а', TableChat.MaxLength + 1)));
        Assert.Throws<InvalidOperationException>(() => _chat.Post("belote", "AAAAAA", "South", "Ана", "ти си пИчКа"));
        Assert.That(_chat.Post("belote", "AAAAAA", "South", "Ана", new string('а', TableChat.MaxLength)).Text, Has.Length.EqualTo(TableChat.MaxLength));
        Assert.That(_chat.Log("belote", "AAAAAA"), Has.Count.EqualTo(1));
    }

    [Test]
    public void ASeatWaitsASecondBetweenMessagesAndSendsAtMostTenInThirtySeconds()
    {
        _chat.Post("poker", "AAAAAA", "0", "Ана", "1");
        Assert.Throws<InvalidOperationException>(() => _chat.Post("poker", "AAAAAA", "0", "Ана", "2"));
        // Another seat is not held up.
        Assert.DoesNotThrow(() => _chat.Post("poker", "AAAAAA", "1", "Борис", "здрасти"));

        for (var sent = 2; sent <= TableChat.BurstLimit; sent++)
        {
            _clock.Now += TableChat.MinimumGap;
            _chat.Post("poker", "AAAAAA", "0", "Ана", sent.ToString());
        }
        _clock.Now += TableChat.MinimumGap;
        Assert.Throws<InvalidOperationException>(() => _chat.Post("poker", "AAAAAA", "0", "Ана", "11"));

        _clock.Now += TableChat.BurstWindow;
        Assert.DoesNotThrow(() => _chat.Post("poker", "AAAAAA", "0", "Ана", "пак"));
    }

    [Test]
    public void TheLogKeepsTheLastFiftyInOrderPerRoom()
    {
        for (var index = 0; index < TableChat.LogSize + 5; index++)
        {
            _clock.Now += TableChat.BurstWindow;
            _chat.Post("santase", "AAAAAA", "0", "Ана", $"m{index}");
        }
        _chat.Post("santase", "BBBBBB", "0", "Борис", "друга маса");

        var log = _chat.Log("santase", "AAAAAA");
        Assert.That(log, Has.Count.EqualTo(TableChat.LogSize));
        Assert.That(log[0].Text, Is.EqualTo("m5"));
        Assert.That(log[^1].Text, Is.EqualTo($"m{TableChat.LogSize + 4}"));
        Assert.That(log.Select(message => message.Id), Is.Ordered.Ascending);
        Assert.That(_chat.Log("belote", "AAAAAA"), Is.Empty, "games keep separate logs");

        _chat.Remove("santase", "AAAAAA");
        Assert.That(_chat.Log("santase", "AAAAAA"), Is.Empty);
        Assert.That(_chat.Log("santase", "BBBBBB"), Has.Count.EqualTo(1));
    }

    [Test]
    public void BeloteSeatsWriteSpectatorsReadAndTheLogGoesWithTheRoom()
    {
        var deals = new DealService();
        var announcements = new AnnouncementService();
        var rooms = new RoomManager(deals, new BiddingService(deals),
            new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(), announcements),
            announcements, new DropCardsService(), new RuseScoringOptions(), _clock);
        var removed = new List<string>();
        rooms.RoomRemoved += removed.Add;
        var code = rooms.CreateRoom("ana", "Ана").Code;
        rooms.Spectate("viewer", code);

        Assert.That(rooms.ChatSender("ana"), Is.EqualTo((code, "North", "Ана")));
        Assert.That(rooms.ChatRoom("viewer"), Is.EqualTo(code));
        var refused = Assert.Throws<InvalidOperationException>(() => rooms.ChatSender("viewer"));
        Assert.That(refused!.Message, Is.EqualTo(TableChat.SpectatorsRead));
        Assert.Throws<InvalidOperationException>(() => rooms.ChatRoom("stranger"));

        _chat.Post("belote", code, "North", "Ана", "здравейте");

        rooms.LeaveRoom("ana");
        Assert.That(removed, Is.EqualTo(new[] { code }));
    }

    [Test]
    public void PokerAndSantaseSeatsWriteAndSpectatorsRead()
    {
        var poker = new PokerRooms(_clock, new RoomLifecycleOptions());
        var removed = new List<string>();
        poker.RoomRemoved += removed.Add;
        var pokerCode = poker.Create("ana", "Ана").Snapshot.Code;
        poker.Spectate("viewer", pokerCode);
        Assert.That(poker.ChatSender("ana"), Is.EqualTo((pokerCode, "0", "Ана")));
        Assert.That(poker.ChatRoom("viewer"), Is.EqualTo(pokerCode));
        Assert.That(poker.ViewerConnections(pokerCode), Is.EquivalentTo(new[] { "ana", "viewer" }));
        Assert.That(Assert.Throws<InvalidOperationException>(() => poker.ChatSender("viewer"))!.Message, Is.EqualTo(TableChat.SpectatorsRead));
        poker.StopSpectating("viewer");
        poker.Disconnect("ana", leave: true);
        Assert.That(removed, Is.EqualTo(new[] { pokerCode }));

        var santase = new SantaseRooms(_clock, new RoomLifecycleOptions(), new ActionTimingOptions());
        var santaseCode = santase.Create("ana", "Ана").Snapshot.Code;
        santase.Spectate("viewer", santaseCode);
        Assert.That(santase.ChatSender("ana"), Is.EqualTo((santaseCode, "0", "Ана")));
        Assert.That(santase.ChatRoom("viewer"), Is.EqualTo(santaseCode));
        Assert.That(santase.ViewerConnections(santaseCode), Is.EquivalentTo(new[] { "ana", "viewer" }));
        Assert.That(Assert.Throws<InvalidOperationException>(() => santase.ChatSender("viewer"))!.Message, Is.EqualTo(TableChat.SpectatorsRead));
    }
}
