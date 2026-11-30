using System.Reflection;
using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;

namespace BelotRuse.Tests.Rooms;

[TestFixture]
public sealed class SeatTakeoverTests
{
    private Clock _clock = null!;
    private RoomManager _rooms = null!;
    private string _code = null!;
    private GameState State => ((Dictionary<string, GameState>)typeof(RoomManager)
        .GetField("_games", BindingFlags.Instance | BindingFlags.NonPublic)!.GetValue(_rooms)!)[_code];

    // Connection ids equal seat names: North hosts, the others join in seat order.
    [SetUp]
    public void SetUp()
    {
        _clock = new Clock();
        var deals = new DealService();
        var announcements = new AnnouncementService();
        _rooms = new RoomManager(deals, new BiddingService(deals),
            new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(), announcements),
            announcements, new DropCardsService(), new RuseScoringOptions(), _clock);
        _code = _rooms.CreateRoom("North", "North").Code;
        foreach (var seat in new[] { "West", "South", "East" }) _rooms.JoinRoom(seat, _code, seat);
        _rooms.StartGameAfterCut("North");
    }

    private string CurrentSeat => State.CurrentPlayerSeat.ToString();

    private void RunExpiredTurn()
    {
        _clock.Now = _rooms.SyncRoom("North").Game!.ActionDeadlineUtc!.Value;
        Assert.That(_rooms.ProcessExpiredActions(), Has.Count.EqualTo(1));
    }

    [Test]
    public void LeavingOnYourBiddingTurnHandsTheSeatToABotThatActsPromptly()
    {
        var leaver = CurrentSeat;
        var host = leaver == "North" ? "South" : "North";
        var humanDeadline = _rooms.SyncRoom(host).Game!.ActionDeadlineUtc!.Value;

        var result = _rooms.LeaveRoom(leaver);

        var room = result!.Value.Snapshot!;
        Assert.That(room.Players, Has.Count.EqualTo(4));
        Assert.That(room.Players.Single(player => player.Seat == leaver).IsBot, Is.True);
        var botDeadline = _rooms.SyncRoom(host).Game!.ActionDeadlineUtc!.Value;
        Assert.That(botDeadline, Is.LessThan(humanDeadline.AddSeconds(-25)));

        _clock.Now = botDeadline;
        var update = _rooms.ProcessExpiredActions().Single();
        Assert.That(update.Callout!.Seat, Is.EqualTo(leaver));
        Assert.That(CurrentSeat, Is.Not.EqualTo(leaver));
    }

    [Test]
    public void LeavingMidTrickKeepsTheHandAndScoreForTheBot()
    {
        _rooms.SubmitBid(CurrentSeat, new BidRequest("Bid", "AllTrump"));
        for (var i = 0; i < 3 && State.Phase == GamePhase.Bidding; i++) RunExpiredTurn();
        Assert.That(State.Phase, Is.EqualTo(GamePhase.Playing));
        var leaver = State.Players.First(player => player.Seat != State.CurrentPlayerSeat &&
            player.Seat != PlayerSeat.North).Seat;
        var hand = State.GetPlayer(leaver).Hand.ToArray();
        var score = _rooms.SyncRoom("North").MatchScore;

        _rooms.LeaveRoom(leaver.ToString());

        Assert.That(State.GetPlayer(leaver).Hand, Is.EqualTo(hand));
        Assert.That(_rooms.SyncRoom("North").MatchScore, Is.EqualTo(score));
        var steps = 0;
        while (State.Phase == GamePhase.Playing && steps++ < 40) RunExpiredTurn();
        Assert.That(State.Phase, Is.EqualTo(GamePhase.Scoring));
        Assert.That(_rooms.SyncRoom("North").CompletedTricks, Has.Count.EqualTo(8));
    }

    [Test]
    public void NewcomerTakesOverTheBotSeatWithItsCards()
    {
        var leaver = CurrentSeat == "West" ? "South" : "West";
        var hand = _rooms.GetMyGame(leaver).YourHand;
        _rooms.LeaveRoom(leaver);

        var room = _rooms.JoinRoom("newcomer", _code, "Newcomer");

        Assert.That(room.Players.Single(player => player.Seat == leaver).DisplayName, Is.EqualTo("Newcomer"));
        Assert.That(room.Players.Any(player => player.IsBot), Is.False);
        var view = _rooms.SyncRoom("newcomer");
        Assert.That(view.YourSeat, Is.EqualTo(leaver));
        Assert.That(view.Game!.YourHand, Is.EqualTo(hand));
        Assert.That(view.LegalActions, Is.Not.Null);
        Assert.Throws<InvalidOperationException>(() => _rooms.JoinRoom("fifth", _code, "Fifth"));
    }

    [Test]
    public void NewcomerOnTheBotsTurnGetsAFullHumanTurn()
    {
        var leaver = CurrentSeat;
        var other = leaver == "North" ? "South" : "North";
        _rooms.LeaveRoom(leaver);
        var botDeadline = _rooms.SyncRoom(other).Game!.ActionDeadlineUtc!.Value;

        _rooms.JoinRoom("newcomer", _code, "Newcomer");

        Assert.That(_rooms.SyncRoom("newcomer").Game!.ActionDeadlineUtc!.Value,
            Is.GreaterThan(botDeadline.AddSeconds(25)));
    }

    [Test]
    public void HostLeavingPassesTheHostToAConnectedHuman()
    {
        _rooms.Disconnect("West");
        var room = _rooms.LeaveRoom("North")!.Value.Snapshot!;

        Assert.That(room.Players.Single(player => player.IsHost).Seat, Is.EqualTo("South"));
        Assert.That(room.Players.Single(player => player.Seat == "North").IsBot, Is.True);
    }

    [Test]
    public void LastHumanLeavingClosesTheGame()
    {
        _rooms.LeaveRoom("West");
        _rooms.LeaveRoom("South");
        Assert.That(_rooms.LeaveRoom("East")!.Value.Snapshot, Is.Not.Null);

        var result = _rooms.LeaveRoom("North");

        Assert.That(result!.Value.Snapshot, Is.Null);
        Assert.Throws<InvalidOperationException>(() => _rooms.GetSnapshot(_code));
        Assert.Throws<InvalidOperationException>(() => _rooms.JoinRoom("late", _code, "Late"));
    }

    [Test]
    public void DisconnectedPlayersBidWithTheBotsJudgmentButIdleConnectedPlayersPass()
    {
        GiveCurrentPlayerAStrongHeartsHand();
        _rooms.Disconnect(CurrentSeat);
        _clock.Now = _rooms.SyncRoom(CurrentSeat == "North" ? "South" : "North").Game!.ActionDeadlineUtc!.Value;
        Assert.That(_rooms.ProcessExpiredActions().Single().Callout!.Kind, Is.EqualTo("Bid"));

        SetUp();
        GiveCurrentPlayerAStrongHeartsHand();
        RunExpiredTurn();
        Assert.That(State.LastBidActions.Values.Single().Type.ToString(), Is.EqualTo("Pass"));
    }

    private void GiveCurrentPlayerAStrongHeartsHand()
    {
        var player = State.GetPlayer(State.CurrentPlayerSeat);
        player.ClearHand();
        foreach (var rank in new[] { Rank.Jack, Rank.Nine, Rank.Ace, Rank.Ten, Rank.King })
            player.AddCard(new Card(Suit.Hearts, rank));
    }

    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }
}
