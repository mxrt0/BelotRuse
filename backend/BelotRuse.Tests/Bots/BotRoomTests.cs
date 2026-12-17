using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using BelotRuse.Game.Cards;
using System.Reflection;

namespace BelotRuse.Tests.Bots;

public sealed class BotRoomTests
{
    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }
    private static RoomManager Manager(Clock clock)
    {
        var deals = new DealService();
        var announcements = new AnnouncementService();
        return new RoomManager(deals, new BiddingService(deals), new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(), announcements), announcements,
            new DropCardsService(), new RuseScoringOptions(), clock);
    }

    [Test]
    public void HostCanFillAndRemoveBotsAndJoiningHumansReplaceThem()
    {
        var manager = Manager(new Clock());
        var room = manager.CreateRoom("host", "Host");
        manager.JoinRoom("guest", room.Code, "Guest");
        Assert.Throws<InvalidOperationException>(() => manager.FillWithBots("guest"));
        Assert.Throws<InvalidOperationException>(() => manager.SetBot("host", "West", true));
        var filled = manager.FillWithBots("host");
        Assert.That(filled.Players.Count(player => player.IsBot), Is.EqualTo(2));
        Assert.That(filled.Players.Where(player => player.IsBot).Select(player => player.DisplayName),
            Is.EquivalentTo(new[] { "Бот Зет", "Бот У" }));
        Assert.That(filled.CanStart, Is.True);
        manager.JoinRoom("third", room.Code, "Third");
        Assert.That(manager.GetSnapshot(room.Code).Players.Count(player => player.IsBot), Is.EqualTo(1));
        var botSeat = manager.GetSnapshot(room.Code).Players.Single(player => player.IsBot).Seat;
        manager.SetBot("host", botSeat, false);
        Assert.That(manager.GetSnapshot(room.Code).CanStart, Is.False);
        manager.SetBot("host", botSeat, true);
        var privateViews = manager.StartGame("host");
        Assert.That(privateViews.Keys, Is.EquivalentTo(new[] { "host", "guest", "third" }));
        Assert.Throws<InvalidOperationException>(() => manager.SetBot("host", botSeat, false));
    }

    [Test]
    public void HostChoosesEachBotsDifficultyInTheLobby()
    {
        var manager = Manager(new Clock());
        var room = manager.CreateRoom("host", "Host");
        manager.JoinRoom("guest", room.Code, "Guest");
        manager.FillWithBots("host");
        var bot = manager.GetSnapshot(room.Code).Players.First(player => player.IsBot);
        Assert.That(bot.BotLevel, Is.EqualTo("Normal"));
        Assert.That(manager.GetSnapshot(room.Code).Players.Where(player => !player.IsBot)
            .Select(player => player.BotLevel), Is.All.Null);

        Assert.Throws<InvalidOperationException>(() => manager.SetBotLevel("guest", bot.Seat, "Easy"));
        Assert.Throws<InvalidOperationException>(() => manager.SetBotLevel("host", bot.Seat, "Expert"));
        Assert.Throws<InvalidOperationException>(() => manager.SetBotLevel("host", "North", "Easy"));
        Assert.Throws<ArgumentException>(() => manager.SetBotLevel("host", "Nowhere", "Easy"));

        var updated = manager.SetBotLevel("host", bot.Seat, "Easy");
        Assert.That(updated.Players.Single(player => player.Seat == bot.Seat).BotLevel, Is.EqualTo("Easy"));
        Assert.That(updated.Players.Count(player => player.BotLevel == "Easy"), Is.EqualTo(1));
        Assert.That(manager.SetBotLevel("host", bot.Seat, "Hard").Players.Single(player => player.Seat == bot.Seat).BotLevel, Is.EqualTo("Hard"));
        manager.SetBotLevel("host", bot.Seat, "Easy");

        manager.StartGame("host");
        Assert.Throws<InvalidOperationException>(() => manager.SetBotLevel("host", bot.Seat, "Normal"));
    }

    [Test]
    public void EasyBotsFinishADealWithLegalPlay()
    {
        var clock = new Clock();
        var manager = Manager(clock);
        var room = manager.CreateRoom("host", "Host");
        manager.FillWithBots("host");
        foreach (var seat in manager.GetSnapshot(room.Code).Players.Where(player => player.IsBot).Select(player => player.Seat))
            manager.SetBotLevel("host", seat, "Easy");
        manager.StartGame("host");
        var steps = 0;
        var snapshot = manager.SyncRoom("host");
        // The host never bids (a timeout passes) and Easy bots need a strong hand, so most deals are passed out and
        // re-dealt; allow enough steps that a played deal is all but certain.
        while (snapshot.Game!.Phase != "Scoring" && steps++ < 3000)
        {
            clock.Now = snapshot.Game.ActionDeadlineUtc!.Value;
            manager.ProcessExpiredActions();
            snapshot = manager.SyncRoom("host");
        }
        Assert.That(snapshot.Game!.Phase, Is.EqualTo("Scoring"));
        Assert.That(snapshot.CompletedTricks.SelectMany(trick => trick.Plays).Select(play => play.Card).Distinct().Count(), Is.EqualTo(32));
    }

    [Test]
    public void SoloHostAndThreeBotsCanFinishAndStartAnotherDeal()
    {
        var clock = new Clock();
        var manager = Manager(clock);
        manager.CreateRoom("host", "Host");
        manager.FillWithBots("host");
        manager.StartGame("host");
        var steps = 0;
        var snapshot = manager.SyncRoom("host");
        while (snapshot.Game!.Phase != "Scoring" && steps++ < 180)
        {
            clock.Now = snapshot.Game.ActionDeadlineUtc!.Value;
            Assert.That(manager.ProcessExpiredActions(), Has.Count.EqualTo(1));
            snapshot = manager.SyncRoom("host");
        }
        Assert.That(snapshot.Game!.Phase, Is.EqualTo("Scoring"));
        Assert.That(snapshot.CompletedTricks, Has.Count.EqualTo(8));
        Assert.That(snapshot.CompletedTricks.SelectMany(trick => trick.Plays).Select(play => play.Card).Distinct().Count(), Is.EqualTo(32));
        Assert.That(snapshot.LastDealScore, Is.Not.Null);
        clock.Now = snapshot.Game.NextDealAtUtc!.Value;
        manager.ProcessExpiredActions();
        Assert.That(manager.SyncRoom("host").Game!.Phase, Is.EqualTo("Cutting"));
    }

    [Test]
    public void BotsDeclareCombinationsAndBeloteWithTheirPlayedCards()
    {
        var clock = new Clock();
        var manager = Manager(clock);
        var room = manager.CreateRoom("host", "Host");
        manager.FillWithBots("host");
        manager.StartGame("host");
        var games = (Dictionary<string, GameState>)typeof(RoomManager)
            .GetField("_games", BindingFlags.Instance | BindingFlags.NonPublic)!.GetValue(manager)!;
        var game = games[room.Code];
        clock.Now = manager.SyncRoom("host").Game!.ActionDeadlineUtc!.Value;
        manager.ProcessExpiredActions();
        game.HighestBid = ContractType.Hearts;
        game.HighestBidderSeat = PlayerSeat.West;
        new DealService().CompleteBiddingAndDealRemaining(game, ContractType.Hearts);
        Suit[] suits = [Suit.Spades, Suit.Hearts, Suit.Clubs, Suit.Diamonds];
        foreach (var player in game.Players)
        {
            player.ClearHand();
            foreach (var rank in Enum.GetValues<Rank>()) player.AddCard(new Card(suits[(int)player.Seat], rank));
        }
        var calls = new List<PlayerCallout>();
        while (game.Phase != GamePhase.Scoring)
        {
            clock.Now = manager.SyncRoom("host").Game!.ActionDeadlineUtc!.Value;
            foreach (var update in manager.ProcessExpiredActions()) calls.AddRange(update.AdditionalCallouts);
        }
        Assert.That(calls.Any(call => call.Seat == "West" && call.Kind == "Sequence" && call.CardCount == 8), Is.True);
        Assert.That(calls.Any(call => call.Seat == "West" && call.Kind == "Belote"), Is.True);
        Assert.That(manager.SyncRoom("host").LastDealScore!.WestEastBreakdown!.BelotePoints, Is.EqualTo(20));
    }

    [Test]
    public void BotsDoNotKeepAbandonedRoomsAliveOrBecomeHosts()
    {
        var clock = new Clock();
        var manager = Manager(clock);
        var room = manager.CreateRoom("host", "Host");
        manager.FillWithBots("host");
        var token = manager.GetReconnectToken("host");
        manager.StartGame("host");
        manager.Disconnect("host");
        clock.Now = clock.Now.AddMinutes(31);
        manager.ProcessExpiredActions();
        Assert.Throws<InvalidOperationException>(() => manager.Reconnect("returned", room.Code, token));

        room = manager.CreateRoom("new-host", "Host");
        manager.FillWithBots("new-host");
        var result = manager.LeaveRoom("new-host");
        Assert.That(result!.Value.Snapshot, Is.Null);
        Assert.Throws<InvalidOperationException>(() => manager.GetSnapshot(room.Code));
    }
}
