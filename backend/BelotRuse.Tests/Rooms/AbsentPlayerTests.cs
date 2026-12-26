using System.Reflection;
using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;

namespace BelotRuse.Tests.Rooms;

/// <summary>An offline player must not hold up the others, and one broken room must not hold up the rest.</summary>
[TestFixture]
public sealed class AbsentPlayerTests
{
    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private Clock _clock = null!;
    private RoomManager _rooms = null!;
    private string _code = null!;

    [SetUp]
    public void SetUp()
    {
        _clock = new Clock();
        var deals = new DealService();
        var announcements = new AnnouncementService();
        _rooms = new RoomManager(deals, new BiddingService(deals), new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(), announcements), announcements, new DropCardsService(),
            new RuseScoringOptions(), _clock);
        _code = _rooms.CreateRoom("North", "North").Code;
        _rooms.JoinRoom("West", _code, "West");
    }

    [Test]
    public void TheHostFreesOnlyTheSeatOfAnOfflinePlayer()
    {
        Assert.Throws<InvalidOperationException>(() => _rooms.RemovePlayer("North", "West"), "still here");
        _rooms.Disconnect("West");
        Assert.Throws<InvalidOperationException>(() => _rooms.RemovePlayer("North", "East"), "empty seat");
        Assert.That(_rooms.RemovePlayer("North", "West").Players.Select(player => player.Seat), Is.EqualTo(new[] { "North" }));
    }

    [Test]
    public void OnlyTheHostMayFreeASeat()
    {
        _rooms.JoinRoom("South", _code, "South");
        _rooms.Disconnect("West");
        Assert.Throws<InvalidOperationException>(() => _rooms.RemovePlayer("South", "West"));
    }

    [Test]
    public void AHostAwayForHalfAMinuteHandsTheRoomOver()
    {
        _rooms.Disconnect("North");
        _clock.Now = _clock.Now.AddSeconds(29);
        Assert.That(_rooms.ProcessExpiredActions(), Is.Empty);
        _clock.Now = _clock.Now.AddSeconds(1);

        Assert.That(_rooms.ProcessExpiredActions().Single().Change.RoomCode, Is.EqualTo(_code));
        Assert.That(_rooms.GetSnapshot(_code).Players.Single(player => player.IsHost).Seat, Is.EqualTo("West"));
        Assert.That(_rooms.ProcessExpiredActions(), Is.Empty, "handed over once");
    }

    [Test]
    public void ARoomThatFailsDoesNotStopTheOthers()
    {
        Start(_code, "North", "West");
        var other = _rooms.CreateRoom("North2", "North").Code;
        _rooms.JoinRoom("West2", other, "West");
        Start(other, "North2", "West2");
        var games = (Dictionary<string, GameState>)typeof(RoomManager)
            .GetField("_games", BindingFlags.Instance | BindingFlags.NonPublic)!.GetValue(_rooms)!;
        games[_code] = null!;

        _clock.Now = _clock.Now.AddMinutes(2);
        Assert.That(_rooms.ProcessExpiredActions().Select(update => update.Change.RoomCode), Is.EqualTo(new[] { other }));
    }

    private void Start(string code, string host, string guest)
    {
        _rooms.JoinRoom(guest + "-a", code, "Player A");
        _rooms.JoinRoom(guest + "-b", code, "Player B");
        _rooms.StartGame(host);
    }
}
