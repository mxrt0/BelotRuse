using System.Reflection;
using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;

namespace BelotRuse.Tests.Rooms;

[TestFixture]
public sealed class TurnTimerTests
{
    private Clock _clock = null!;
    private RoomManager _rooms = null!;
    private string _code = null!;
    private GameState State => ((Dictionary<string, GameState>)typeof(RoomManager)
        .GetField("_games", BindingFlags.Instance | BindingFlags.NonPublic)!.GetValue(_rooms)!)[_code];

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
    }

    private TimeSpan CurrentTurnLength()
    {
        var game = _rooms.SyncRoom("North").Game!;
        return game.ActionDeadlineUtc!.Value - game.ActionStartsUtc!.Value;
    }

    [Test]
    public void RoomsDefaultToTheConfiguredTurnLength()
    {
        Assert.That(_rooms.GetSnapshot(_code).TurnSeconds, Is.EqualTo(30));
        _rooms.StartGameAfterCut("North");
        Assert.That(CurrentTurnLength(), Is.EqualTo(TimeSpan.FromSeconds(30)));
    }

    [Test]
    public void OnlyTheHostCanChooseAnAllowedTurnLengthInTheLobby()
    {
        Assert.Throws<InvalidOperationException>(() => _rooms.SetTurnTimer("West", 10));
        Assert.Throws<InvalidOperationException>(() => _rooms.SetTurnTimer("North", 7));
        Assert.Throws<InvalidOperationException>(() => _rooms.SetTurnTimer("North", 0));

        Assert.That(_rooms.SetTurnTimer("North", 10).TurnSeconds, Is.EqualTo(10));
        Assert.That(_rooms.GetSnapshot(_code).TurnSeconds, Is.EqualTo(10));

        _rooms.StartGame("North");
        Assert.Throws<InvalidOperationException>(() => _rooms.SetTurnTimer("North", 20));
    }

    [Test]
    public void ChosenTurnLengthDrivesBiddingAndPlayDeadlines()
    {
        _rooms.SetTurnTimer("North", 8);
        _rooms.StartGameAfterCut("North");
        Assert.That(CurrentTurnLength(), Is.EqualTo(TimeSpan.FromSeconds(8)));

        _rooms.SubmitBid(State.CurrentPlayerSeat.ToString(), new BidRequest("Bid", "AllTrump"));
        while (State.Phase == GamePhase.Bidding)
        {
            _clock.Now = _rooms.SyncRoom("North").Game!.ActionDeadlineUtc!.Value;
            _rooms.ProcessExpiredActions();
        }
        Assert.That(CurrentTurnLength(), Is.EqualTo(TimeSpan.FromSeconds(8)));
    }

    [Test]
    public void FiveSecondTurnsAutoPlayAWholeDeal()
    {
        _rooms.SetTurnTimer("North", 5);
        _rooms.StartGameAfterCut("North");
        _rooms.SubmitBid(State.CurrentPlayerSeat.ToString(), new BidRequest("Bid", "Hearts"));
        var steps = 0;
        while (State.Phase != GamePhase.Scoring && steps++ < 80)
        {
            var game = _rooms.SyncRoom("North").Game!;
            Assert.That(game.ActionDeadlineUtc!.Value - _clock.Now, Is.LessThanOrEqualTo(TimeSpan.FromSeconds(5 + 4)));
            _clock.Now = game.ActionDeadlineUtc!.Value;
            _rooms.ProcessExpiredActions();
        }
        Assert.That(State.Phase, Is.EqualTo(GamePhase.Scoring));
        Assert.That(_rooms.SyncRoom("North").CompletedTricks, Has.Count.EqualTo(8));
    }

    [Test]
    public void TheChosenTurnLengthSurvivesTheHostLeavingMidGame()
    {
        _rooms.SetTurnTimer("North", 15);
        _rooms.StartGame("North");
        _rooms.LeaveRoom("North");
        Assert.That(_rooms.GetSnapshot(_code).TurnSeconds, Is.EqualTo(15));
    }

    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }
}
