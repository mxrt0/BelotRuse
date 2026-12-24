using BelotRuse.Api.Accounts;
using BelotRuse.Api.Rooms;
using BelotRuse.Api.Santase;

namespace BelotRuse.Tests.Santase;

public sealed class SantaseRoomTests
{
    private sealed class Clock : TimeProvider
    {
        private DateTimeOffset _now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => _now;
        public void Advance(double seconds) => _now = _now.AddSeconds(seconds);
    }

    private sealed class Recorder : IMatchRecorder
    {
        public List<MatchRecord> Matches { get; } = [];
        public void Record(MatchRecord match) => Matches.Add(match);
    }

    private Clock _clock = new();
    private Recorder _recorder = new();

    [SetUp]
    public void Fresh()
    {
        _clock = new Clock();
        _recorder = new Recorder();
    }

    private SantaseRooms Rooms(int quickMatchSeconds = 20) =>
        new(_clock, new RoomLifecycleOptions(), new ActionTimingOptions { QuickMatchSeconds = quickMatchSeconds }, _recorder);

    private static (SantaseRooms Rooms, string Code) Table(SantaseRooms rooms)
    {
        var host = rooms.Create("host", "Host");
        rooms.Join("guest", host.Snapshot.Code, "Guest");
        return (rooms, host.Snapshot.Code);
    }

    // Lets the timer play: timeouts for people, moves for bots, and the pause between deals.
    private void PlayOut(SantaseRooms rooms, string viewer, int maxSteps = 5000)
    {
        for (var step = 0; step < maxSteps && rooms.Sync(viewer).Phase != "Complete"; step++)
        {
            _clock.Advance(61);
            rooms.Tick();
        }
    }

    [Test]
    public void EachPlayerSeesOnlyTheirOwnHandAndPoints()
    {
        var (rooms, code) = Table(Rooms());
        rooms.Start("host");
        rooms.Spectate("watcher", code);

        var host = rooms.Sync("host");
        var guest = rooms.Sync("guest");
        var watcher = rooms.Sync("watcher");
        Assert.Multiple(() =>
        {
            Assert.That(host.Phase, Is.EqualTo("Playing"));
            Assert.That(host.Deal!.YourHand, Has.Count.EqualTo(6));
            Assert.That(guest.Deal!.YourHand, Has.Count.EqualTo(6));
            Assert.That(host.Deal.YourHand.Intersect(guest.Deal.YourHand), Is.Empty);
            Assert.That(host.Players.Single(player => player.Seat == 0).Points, Is.EqualTo(0));
            Assert.That(host.Players.Single(player => player.Seat == 1).Points, Is.Null);
            Assert.That(host.Players.Single(player => player.Seat == 1).CardCount, Is.EqualTo(6));
            Assert.That(watcher.IsSpectator, Is.True);
            Assert.That(watcher.Deal!.YourHand, Is.Empty);
            Assert.That(watcher.Deal.Legal, Is.Null);
            Assert.That(watcher.Players.All(player => player.Points is null), Is.True);
            Assert.That(host.Deal.TalonCount, Is.EqualTo(12));
            Assert.That(host.Deal.TrumpCard, Is.Not.Null);
        });
    }

    [Test]
    public void OnlyThePlayerOnTurnMayActAndOnlyLegally()
    {
        var (rooms, code) = Table(Rooms());
        rooms.Start("host");
        var view = rooms.Sync("host");
        var (actor, waiter) = view.Deal!.ToAct == 0 ? ("host", "guest") : ("guest", "host");
        var waiterCard = rooms.Sync(waiter).Deal!.YourHand[0];
        Assert.Throws<InvalidOperationException>(() => rooms.Act(waiter, "Play", waiterCard.Suit, waiterCard.Rank));
        Assert.Throws<InvalidOperationException>(() => rooms.Act(actor, "Play", waiterCard.Suit, waiterCard.Rank));
        Assert.Throws<ArgumentException>(() => rooms.Act(actor, "Jump"));
        Assert.Throws<InvalidOperationException>(() => rooms.Act(actor, "Declare"), "no trick won yet");

        var legal = rooms.Sync(actor).Deal!.Legal!;
        Assert.That(legal.CanClose, Is.True);
        var card = legal.Plays[0];
        rooms.Act(actor, "Play", card.Suit, card.Rank);
        var after = rooms.Sync(waiter);
        Assert.That(after.Deal!.LedCard, Is.EqualTo(card));
        Assert.That(after.Deal.Legal, Is.Not.Null);
        Assert.That(rooms.Sync(actor).Deal!.Legal, Is.Null);
    }

    [Test]
    public void ClosingIsAnnouncedToTheTable()
    {
        var (rooms, _) = Table(Rooms());
        rooms.Start("host");
        var actor = rooms.Sync("host").Deal!.ToAct == 0 ? "host" : "guest";
        rooms.Act(actor, "Close");
        var view = rooms.Sync("host");
        Assert.That(view.LastCall!.Kind, Is.EqualTo("Close"));
        Assert.That(view.Deal!.ClosedBy, Is.EqualTo(view.Deal.ToAct));
    }

    [Test]
    public void SettingsAreForTheHostAndOnlyBeforeTheStart()
    {
        var (rooms, _) = Table(Rooms());
        Assert.Throws<InvalidOperationException>(() => rooms.SetTurnTimer("guest", 15));
        Assert.Throws<ArgumentException>(() => rooms.SetTurnTimer("host", 7));
        rooms.SetTurnTimer("host", 15);
        Assert.That(rooms.Sync("guest").TurnSeconds, Is.EqualTo(15));
        Assert.Throws<InvalidOperationException>(() => rooms.SetBot("host", true), "the seat is taken by a person");
        rooms.Start("host");
        Assert.Throws<InvalidOperationException>(() => rooms.SetTurnTimer("host", 20));
        Assert.Throws<InvalidOperationException>(() => rooms.Start("host"));
    }

    [Test]
    public void TimedOutPlayersPlayACheapCardAndTheMatchIsSavedWithoutBots()
    {
        var (rooms, _) = Table(Rooms());
        rooms.SetAccount("host", new PlayerAccount(Guid.NewGuid(), null));
        rooms.Start("host");
        PlayOut(rooms, "host");

        var final = rooms.Sync("host");
        Assert.Multiple(() =>
        {
            Assert.That(final.Phase, Is.EqualTo("Complete"));
            Assert.That(final.Score.Max(), Is.GreaterThanOrEqualTo(11));
            Assert.That(final.Winner, Is.EqualTo(final.Score[0] > final.Score[1] ? 0 : 1));
            Assert.That(final.DeadlineUtc, Is.Null);
            Assert.That(final.History.Sum(deal => deal.GamePoints), Is.EqualTo(final.Score.Sum()));
        });
        var record = _recorder.Matches.Single();
        Assert.Multiple(() =>
        {
            Assert.That(record.Game, Is.EqualTo(MatchRecord.Santase));
            Assert.That(record.HasBots, Is.False);
            Assert.That(record.Seats.Select(seat => seat.Place), Is.EquivalentTo(new[] { 1, 2 }));
            Assert.That(record.Seats.Single(seat => seat.Place == 1).Seat, Is.EqualTo(final.Winner));
            Assert.That(RatingRules.Counts(record), Is.True);
        });
    }

    [Test]
    public void BotsPlayTheirTurnsAndTheGameCountsAsABotGame([Values("Easy", "Normal", "Hard")] string level)
    {
        var rooms = Rooms();
        var host = rooms.Create("host", "Host");
        rooms.SetBot("host", true, level);
        var lobby = rooms.Sync("host");
        Assert.That(lobby.Players.Single(player => player.Seat == 1).BotLevel, Is.EqualTo(level));
        rooms.SetAccount("host", new PlayerAccount(Guid.NewGuid(), null));
        rooms.Start("host");
        PlayOut(rooms, "host");

        Assert.That(rooms.Sync("host").Phase, Is.EqualTo("Complete"));
        var record = _recorder.Matches.Single();
        Assert.That(record.HasBots, Is.True);
        Assert.That(RatingRules.Counts(record), Is.False);
        Assert.That(host.Snapshot.Code, Is.EqualTo(rooms.Sync("host").Code));
    }

    [Test]
    public void AfterADealBothPlayersCanSkipThePause()
    {
        var (rooms, _) = Table(Rooms());
        rooms.Start("host");
        for (var step = 0; step < 200 && rooms.Sync("host").Phase == "Playing"; step++)
        {
            _clock.Advance(61);
            rooms.Tick();
        }
        Assert.That(rooms.Sync("host").Phase, Is.EqualTo("DealOver"));
        var over = rooms.Sync("guest");
        Assert.That(over.Players.All(player => player.Points is not null), Is.True, "both counts are shown after the deal");
        Assert.That(over.Deal!.Result, Is.Not.Null);

        rooms.NextDeal("host");
        Assert.That(rooms.Sync("host").Phase, Is.EqualTo("DealOver"));
        Assert.That(rooms.Sync("host").ReadyForNext, Is.True);
        rooms.NextDeal("guest");
        var next = rooms.Sync("host");
        Assert.That(next.Phase, Is.EqualTo("Playing"));
        Assert.That(next.Deal!.TalonCount, Is.EqualTo(12));
        Assert.That(next.Deal.Dealer, Is.EqualTo(1 - over.Deal.Result!.Winner), "the loser deals next");
    }

    [Test]
    public void APlayerReconnectsWithTheirTokenOnly()
    {
        var rooms = Rooms();
        var host = rooms.Create("host", "Host");
        var guest = rooms.Join("guest", host.Snapshot.Code, "Guest");
        rooms.Start("host");
        rooms.Disconnect("guest");
        Assert.That(rooms.Sync("host").Players.Single(player => player.Seat == 1).Connected, Is.False);
        Assert.Throws<InvalidOperationException>(() => rooms.Rejoin("other", host.Snapshot.Code, host.Token[..10]));
        var back = rooms.Rejoin("guest-2", host.Snapshot.Code, guest.Token);
        Assert.That(back.Snapshot.YourSeat, Is.EqualTo(1));
        Assert.That(back.Snapshot.Deal!.YourHand, Has.Count.EqualTo(6));
    }

    [Test]
    public void LeavingLosesTheMatchAtOnce([Values] bool afterADeal, [Values("host", "guest")] string leaver)
    {
        var (rooms, _) = Table(Rooms());
        rooms.SetAccount("host", new PlayerAccount(Guid.NewGuid(), null));
        rooms.SetAccount("guest", new PlayerAccount(Guid.NewGuid(), null));
        rooms.Start("host");
        for (var step = 0; afterADeal && step < 1000 && rooms.Sync("host").History.Count == 0; step++)
        {
            _clock.Advance(31);
            rooms.Tick();
        }
        var (stayed, leaverSeat) = leaver == "host" ? ("guest", 0) : ("host", 1);
        Assert.That(rooms.Sync(leaver).LeavingIsALoss, Is.True);
        rooms.Disconnect(leaver, leave: true);

        var view = rooms.Sync(stayed);
        var record = _recorder.Matches.Single();
        Assert.Multiple(() =>
        {
            Assert.That(view.Phase, Is.EqualTo("Complete"));
            Assert.That(view.Winner, Is.EqualTo(1 - leaverSeat));
            Assert.That(view.LeftName, Is.Not.Empty);
            Assert.That(view.LeavingIsALoss, Is.False);
            Assert.That(view.DeadlineUtc, Is.Null);
            var (left, other) = (record.Seats.Single(seat => seat.Seat == leaverSeat), record.Seats.Single(seat => seat.Seat != leaverSeat));
            Assert.That(left, Has.Property("Left").True.And.Property("Place").EqualTo(2));
            Assert.That(record.CountsFor(left), Is.True);
            Assert.That(other.Place, Is.EqualTo(1));
            Assert.That(record.CountsFor(other), Is.EqualTo(afterADeal), "a win needs at least one finished deal");
            Assert.That(AchievementRules.Changes(record, other).Select(change => change.Achievement.Id), Has.No.Member("santase-shutout"));
        });
        rooms.ReturnToLobby(stayed);
        Assert.That(rooms.Sync(stayed), Has.Property("Phase").EqualTo("Lobby").And.Property("LeftName").Null);
        rooms.Disconnect(stayed, leave: true);
        Assert.That(_recorder.Matches, Has.Count.EqualTo(1));
    }

    [Test]
    public void LeavingAnOpponentWhoIsLongGoneIsFree()
    {
        var (rooms, _) = Table(Rooms());
        rooms.SetAccount("host", new PlayerAccount(Guid.NewGuid(), null));
        rooms.Start("host");
        rooms.Disconnect("guest");
        Assert.That(rooms.Sync("host").LeavingIsALoss, Is.True, "they may still come back");
        _clock.Advance(SantaseRooms.OpponentAway.TotalSeconds);
        Assert.That(rooms.Sync("host").LeavingIsALoss, Is.False);
        rooms.Disconnect("host", leave: true);
        Assert.That(_recorder.Matches, Is.Empty);
    }

    [Test]
    public void ARoomWithOnlyBotsLeftIsClosed()
    {
        var rooms = Rooms();
        var host = rooms.Create("host", "Host");
        rooms.SetBot("host", true);
        rooms.Disconnect("host", leave: true);
        Assert.Throws<InvalidOperationException>(() => rooms.Spectate("watcher", host.Snapshot.Code));
    }

    [Test]
    public void TwoWaitingPlayersGetATableAndOneAloneGetsABot()
    {
        var rooms = Rooms(quickMatchSeconds: 10);
        rooms.FindMatch("a", "Ana");
        Assert.That(rooms.ProcessQuickMatches(), Is.Empty);
        rooms.FindMatch("b", "Boris");
        var pair = rooms.ProcessQuickMatches().Single();
        Assert.That(pair.Sessions.Keys, Is.EquivalentTo(new[] { "a", "b" }));
        var view = rooms.Sync("a");
        Assert.Multiple(() =>
        {
            Assert.That(view.IsQuick, Is.True);
            Assert.That(view.Phase, Is.EqualTo("Playing"));
            Assert.That(view.Players.Any(player => player.IsBot), Is.False);
        });
        Assert.Throws<InvalidOperationException>(() => rooms.SetListing(view.Players.Single(player => player.IsHost).Seat == view.YourSeat ? "a" : "b", true, null));

        rooms.FindMatch("c", "Cveta");
        _clock.Advance(5);
        Assert.That(rooms.ProcessQuickMatches(), Is.Empty);
        _clock.Advance(6);
        var alone = rooms.ProcessQuickMatches().Single();
        Assert.That(alone.Sessions.Keys, Is.EquivalentTo(new[] { "c" }));
        Assert.That(rooms.Sync("c").Players.Count(player => player.IsBot), Is.EqualTo(1));
        Assert.That(rooms.QueueStatus().Waiting, Is.Zero);
    }

    [Test]
    public void CancellingLeavesTheQueue()
    {
        var rooms = Rooms();
        rooms.FindMatch("a", "Ana");
        Assert.Throws<InvalidOperationException>(() => rooms.FindMatch("a", "Ana"));
        Assert.Throws<InvalidOperationException>(() => rooms.Create("a", "Ana"));
        Assert.That(rooms.CancelMatch("a"), Is.True);
        Assert.That(rooms.QueueStatus().Waiting, Is.Zero);
    }

    [Test]
    public void PublicTablesAreListedUntilTheyFill()
    {
        var rooms = Rooms();
        var host = rooms.Create("host", "Host");
        Assert.That(rooms.ListPublic(), Is.Empty);
        rooms.SetListing("host", true, "  Маса   за 66 ");
        var listed = rooms.ListPublic().Single();
        Assert.Multiple(() =>
        {
            Assert.That(listed.Code, Is.EqualTo(host.Snapshot.Code));
            Assert.That(listed.Name, Is.EqualTo("Маса за 66"));
            Assert.That(listed.MaxPlayers, Is.EqualTo(2));
            Assert.That(listed.Joinable, Is.True);
        });
        rooms.Join("guest", host.Snapshot.Code, "Guest");
        Assert.That(rooms.ListPublic().Single().Joinable, Is.False);
        Assert.Throws<InvalidOperationException>(() => rooms.Join("third", host.Snapshot.Code, "Third"));
    }

    [Test]
    public void ReactionsAreCheckedAndRateLimited()
    {
        var (rooms, _) = Table(Rooms());
        Assert.Throws<InvalidOperationException>(() => rooms.SendReaction("host", "Smile"), "not before the game");
        rooms.Start("host");
        Assert.Throws<ArgumentException>(() => rooms.SendReaction("host", "Dance"));
        var (_, reaction) = rooms.SendReaction("host", "Smile");
        Assert.That(reaction, Is.EqualTo(new SantaseReaction(0, "Smile")));
        Assert.Throws<InvalidOperationException>(() => rooms.SendReaction("host", "Laugh"));
        _clock.Advance(2);
        Assert.DoesNotThrow(() => rooms.SendReaction("host", "Laugh"));
    }

    [Test]
    public void SignedInSeatsShowTheirSantaseRatingAndCanBeFound()
    {
        var (rooms, code) = Table(Rooms());
        var id = Guid.NewGuid();
        rooms.SetAccount("guest", new PlayerAccount(id, "/api/avatars/x?v=1", BeloteRating: 1300, SantaseRating: 1120));
        var guest = rooms.Sync("host").Players.Single(player => player.Seat == 1);
        Assert.That(guest.Rating, Is.EqualTo(1120));
        Assert.That(guest.Photo, Is.EqualTo("/api/avatars/x?v=1"));
        Assert.That(rooms.FindAccount(id), Is.EqualTo(new TableSeat(TableSeat.Santase, code, "Guest", "/api/avatars/x?v=1", false)));
    }

    [Test]
    public void AfterTheMatchTheHostReturnsToTheLobby()
    {
        var (rooms, _) = Table(Rooms());
        Assert.Throws<InvalidOperationException>(() => rooms.ReturnToLobby("host"));
        rooms.Start("host");
        PlayOut(rooms, "host");
        Assert.Throws<InvalidOperationException>(() => rooms.ReturnToLobby("guest"));
        rooms.ReturnToLobby("host");
        var lobby = rooms.Sync("guest");
        Assert.That(lobby.Phase, Is.EqualTo("Lobby"));
        Assert.That(lobby.Score, Is.EqualTo(new[] { 0, 0 }));
        rooms.Start("host");
        Assert.That(rooms.Sync("guest").Phase, Is.EqualTo("Playing"));
    }
}
