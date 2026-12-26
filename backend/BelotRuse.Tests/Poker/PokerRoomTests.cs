using BelotRuse.Api.Poker;
using BelotRuse.Api.Rooms;

namespace BelotRuse.Tests.Poker;

public sealed class PokerRoomTests
{
    private sealed class Clock : TimeProvider
    {
        private DateTimeOffset _now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => _now;
        public void Advance(int seconds) => _now = _now.AddSeconds(seconds);
    }

    [Test]
    public void BlindsIncreaseOnlyOnANewHandAndCatchUpAfterMultipleLevels()
    {
        var clock = new Clock();
        var rooms = new PokerRooms(clock, new RoomLifecycleOptions());
        var host = rooms.Create("host", "Host");
        rooms.Join("guest", host.Snapshot.Code, "Guest");
        rooms.Start("host");
        var first = rooms.Sync("host");
        Assert.That(first.NextBlindUtc, Is.EqualTo(clock.GetUtcNow().AddMinutes(3)));
        clock.Advance(180);
        Assert.That(rooms.Sync("host").SmallBlind, Is.EqualTo(25));
        rooms.Tick(); // Timeout ends the existing hand at its original stakes.
        clock.Advance(6);
        rooms.Tick();
        var second = rooms.Sync("host");
        Assert.Multiple(() =>
        {
            Assert.That(second.SmallBlind, Is.EqualTo(50));
            Assert.That(second.BigBlind, Is.EqualTo(100));
            Assert.That(second.BlindLevel, Is.EqualTo(2));
            Assert.That(second.Players.Sum(player => player.Chips + player.Bet), Is.EqualTo(4000));
        });
        clock.Advance(540);
        rooms.Tick();
        clock.Advance(6);
        rooms.Tick();
        Assert.That(rooms.Sync("host").SmallBlind, Is.EqualTo(400));
        Assert.That(rooms.Sync("host").BlindLevel, Is.EqualTo(5));
    }

    [Test]
    public void WithThreeOrMorePlayersBlindsRiseOnlyWhenSomeoneIsOut()
    {
        var clock = new Clock();
        var rooms = new PokerRooms(clock, new RoomLifecycleOptions());
        var host = rooms.Create("host", "Host");
        rooms.Join("guest", host.Snapshot.Code, "Guest");
        rooms.Join("third", host.Snapshot.Code, "Third");
        rooms.Start("host");
        Assert.That(rooms.Sync("host").NextBlindUtc, Is.Null);

        clock.Advance(600); // Time alone does not raise the blinds while three are playing.
        PlayUntilHand(rooms, clock, 2);
        var second = rooms.Sync("host");
        Assert.That(second.SmallBlind, Is.EqualTo(25));
        Assert.That(second.BlindLevel, Is.EqualTo(1));
        Assert.That(second.NextSmallBlind, Is.EqualTo(50));
        Assert.That(second.NextBlindUtc, Is.Null);

        rooms.Disconnect("third", leave: true);
        PlayUntilHand(rooms, clock, 3);
        var headsUp = rooms.Sync("host");
        Assert.Multiple(() =>
        {
            Assert.That(headsUp.SmallBlind, Is.EqualTo(50));
            Assert.That(headsUp.BlindLevel, Is.EqualTo(2));
            // Heads-up: the timer starts now.
            Assert.That(headsUp.NextBlindUtc, Is.EqualTo(clock.GetUtcNow().AddMinutes(3)));
        });

        clock.Advance(180);
        PlayUntilHand(rooms, clock, 4);
        Assert.That(rooms.Sync("host").SmallBlind, Is.EqualTo(100));
        Assert.That(rooms.Sync("host").BlindLevel, Is.EqualTo(3));
    }

    private static void PlayUntilHand(PokerRooms rooms, Clock clock, int hand)
    {
        for (var step = 0; step < 40 && rooms.Sync("host").HandNumber < hand; step++)
        {
            clock.Advance(30);
            rooms.Tick();
        }
        Assert.That(rooms.Sync("host").HandNumber, Is.EqualTo(hand));
    }

    [Test]
    public void BlindScheduleCapsAtTotalChipsWithoutOverflow()
    {
        var clock = new Clock();
        var rooms = new PokerRooms(clock, new RoomLifecycleOptions());
        var host = rooms.Create("host", "Host");
        rooms.Join("guest", host.Snapshot.Code, "Guest");
        rooms.Start("host");
        clock.Advance(86400);
        rooms.Tick();
        clock.Advance(6);
        rooms.Tick();
        var state = rooms.Sync("host");
        Assert.That(state.SmallBlind, Is.EqualTo(2000));
        Assert.That(state.BigBlind, Is.EqualTo(4000));
        Assert.That(state.NextBlindUtc, Is.Null);
        Assert.That(state.Players.Sum(player => player.Chips) + (state.Phase is "Results" or "Complete" ? 0 : state.Pot), Is.EqualTo(4000));
    }

    [Test]
    public void HostChoosesEqualStartingStacksAndCardsRemainPrivateAfterReconnect()
    {
        var rooms = new PokerRooms(TimeProvider.System, new RoomLifecycleOptions());
        var host = rooms.Create("host", "Host");
        var guest = rooms.Join("guest", host.Snapshot.Code, "Guest");
        Assert.Throws<InvalidOperationException>(() => rooms.Configure("guest", 5000, 50));
        rooms.Configure("host", 5000, 50);
        Assert.That(rooms.Sync("guest").StartingChips, Is.EqualTo(5000));
        rooms.Start("host");
        var before = rooms.Sync("guest");
        Assert.That(before.Players.Sum(player => player.Chips + player.Bet), Is.EqualTo(10000));
        Assert.That(before.Players.Single(player => player.Seat == before.YourSeat).Cards, Has.Count.EqualTo(2));
        Assert.That(before.Players.Single(player => player.Seat != before.YourSeat).Cards, Is.Empty);
        var restored = rooms.Rejoin("new-guest", host.Snapshot.Code, guest.Token);
        Assert.That(restored.Snapshot.Players.Single(player => player.Seat == before.YourSeat).Cards,
            Is.EqualTo(before.Players.Single(player => player.Seat == before.YourSeat).Cards));
        Assert.That(restored.Snapshot.DeadlineUtc, Is.EqualTo(before.DeadlineUtc));
        Assert.Throws<InvalidOperationException>(() => rooms.Sync("guest"));
        Assert.Throws<InvalidOperationException>(() => rooms.Configure("host", 10000, 25));
    }

    [Test]
    public void LeavingHostTransfersControlAndDoesNotStallTheGame()
    {
        var clock = new Clock();
        var rooms = new PokerRooms(clock, new RoomLifecycleOptions());
        var host = rooms.Create("host", "Host");
        rooms.Join("guest", host.Snapshot.Code, "Guest");
        rooms.Start("host");
        rooms.Disconnect("host", leave: true);
        Assert.That(rooms.Sync("guest").Players.Single(player => player.Seat == 1).IsHost, Is.True);
        clock.Advance(6);
        rooms.Tick();
        Assert.That(rooms.Sync("guest").Phase, Is.EqualTo("Complete"));
        rooms.ReturnToLobby("guest");
        Assert.That(rooms.Sync("guest").Players, Has.Count.EqualTo(1));
        rooms.Join("third", host.Snapshot.Code, "Third");
        rooms.Start("guest");
        Assert.That(rooms.Sync("guest").Phase, Is.EqualTo("Preflop"));
    }

    [Test]
    public void InvalidSettingsAndSeventhPlayerLeaveTheRoomUnchanged()
    {
        var rooms = new PokerRooms(TimeProvider.System, new RoomLifecycleOptions());
        var session = rooms.Create("host", "Host");
        Assert.Throws<ArgumentException>(() => rooms.Configure("host", 1, 25));
        Assert.That(rooms.Sync("host").StartingChips, Is.EqualTo(2000));
        for (var index = 1; index < 6; index++)
            rooms.Join(index.ToString(), session.Snapshot.Code, $"Player {index}");
        Assert.Throws<InvalidOperationException>(() => rooms.Join("seventh", session.Snapshot.Code, "Seventh"));
        Assert.That(rooms.Sync("host").Players, Has.Count.EqualTo(6));
    }

    [Test]
    public void QuickRefreshKeepsTheHostAndExtendedAbsenceTransfersControl()
    {
        var clock = new Clock();
        var rooms = new PokerRooms(clock, new RoomLifecycleOptions());
        var host = rooms.Create("host", "Host");
        rooms.Join("guest", host.Snapshot.Code, "Guest");
        rooms.Disconnect("host");
        clock.Advance(2);
        rooms.Tick();
        var restored = rooms.Rejoin("host-returned", host.Snapshot.Code, host.Token);
        Assert.That(restored.Snapshot.Players.Single(player => player.Seat == 0).IsHost, Is.True);
        rooms.Disconnect("host-returned");
        clock.Advance(30);
        Assert.That(rooms.Tick(), Does.Contain(host.Snapshot.Code));
        Assert.That(rooms.Sync("guest").Players.Single(player => player.Seat == 1).IsHost, Is.True);
        rooms.RemoveDisconnectedPlayer("guest", 0);
        Assert.That(rooms.Sync("guest").Players, Has.Count.EqualTo(1));
        Assert.Throws<InvalidOperationException>(() => rooms.Rejoin("removed-host", host.Snapshot.Code, host.Token));
        rooms.Join("new", host.Snapshot.Code, "New");
        rooms.Start("guest");
        Assert.That(rooms.Sync("guest").Phase, Is.EqualTo("Preflop"));
    }

    [Test]
    public void ConnectedPlayersAndActiveGameSeatsCannotBeRemoved()
    {
        var rooms = new PokerRooms(TimeProvider.System, new RoomLifecycleOptions());
        var host = rooms.Create("host", "Host");
        rooms.Join("guest", host.Snapshot.Code, "Guest");
        Assert.Throws<InvalidOperationException>(() => rooms.RemoveDisconnectedPlayer("host", 1));
        Assert.Throws<InvalidOperationException>(() => rooms.RemoveDisconnectedPlayer("guest", 0));
        rooms.Start("host");
        rooms.Disconnect("guest");
        Assert.Throws<InvalidOperationException>(() => rooms.RemoveDisconnectedPlayer("host", 1));
    }

    [Test]
    public void TimeoutFoldsAndNextHandStartsAutomatically()
    {
        var clock = new Clock();
        var rooms = new PokerRooms(clock, new RoomLifecycleOptions());
        var host = rooms.Create("host", "Host");
        rooms.Join("guest", host.Snapshot.Code, "Guest");
        rooms.Start("host");
        clock.Advance(30);
        Assert.That(rooms.Tick(), Has.Count.EqualTo(1));
        var result = rooms.Sync("guest");
        Assert.That(result.Phase, Is.EqualTo("Results"));
        Assert.That(result.Players.Select(player => player.Cards.Count), Is.EqualTo(new[] { 0, 2 }));
        clock.Advance(6);
        rooms.Tick();
        Assert.That(rooms.Sync("guest").HandNumber, Is.EqualTo(2));
        Assert.That(rooms.Sync("guest").DealerSeat, Is.EqualTo(1));
    }

    [Test]
    public void PokerRoomsArePrivateUntilTheHostListsThem()
    {
        var rooms = new PokerRooms(TimeProvider.System, new RoomLifecycleOptions());
        var code = rooms.Create("host", "Host").Snapshot.Code;
        rooms.Join("guest", code, "Guest");
        Assert.That(code, Does.Match("^[A-HJ-NP-Z2-9]{6}$"));
        Assert.That(rooms.ListPublic(), Is.Empty);
        Assert.Throws<InvalidOperationException>(() => rooms.SetListing("guest", true, null));

        rooms.SetListing("host", true, " Покер вечер ");
        rooms.SetBot("host", 2, true);
        Assert.That(rooms.Sync("guest").IsPublic, Is.True);
        Assert.That(rooms.Sync("guest").RoomName, Is.EqualTo("Покер вечер"));
        var card = rooms.ListPublic().Single();
        Assert.That(card.Players.Select(player => (player.Name, player.IsHost, player.IsBot)).Take(2),
            Is.EqualTo(new[] { ("Host", true, false), ("Guest", false, false) }));
        Assert.That(card.Players.Select(player => player.IsBot), Is.EqualTo(new[] { false, false, true }));
        Assert.That(card with { Players = [] }, Is.EqualTo(
            new PublicRoomView(code, "Покер вечер", "Host", Humans: 2, Bots: 1, MaxPlayers: 6, InGame: false, Joinable: true)));
        Assert.Throws<ArgumentException>(() => rooms.SetListing("host", true, new string('x', 31)));

        rooms.SetListing("host", false, null);
        Assert.That(rooms.ListPublic(), Is.Empty);
    }

    [Test]
    public void PokerGamesInProgressAreListedButCannotBeJoined()
    {
        var rooms = new PokerRooms(TimeProvider.System, new RoomLifecycleOptions());
        var code = rooms.Create("host", "Host").Snapshot.Code;
        rooms.FillWithBots("host");
        rooms.SetListing("host", true, null);
        Assert.That(rooms.ListPublic().Single().Joinable, Is.True);

        rooms.Start("host");
        var listed = rooms.ListPublic().Single();
        Assert.That(listed.InGame, Is.True);
        Assert.That(listed.Joinable, Is.False);

        rooms.Disconnect("host", leave: true);
        Assert.That(rooms.ListPublic().Select(room => room.Code), Does.Not.Contain(code));
    }

    [Test]
    public void TheHostPicksTheVariantInTheLobbyAndUntouchedSettingsFollowIt()
    {
        var rooms = new PokerRooms(TimeProvider.System, new RoomLifecycleOptions());
        rooms.Create("host", "Host");
        rooms.Join("guest", rooms.Sync("host").Code, "Guest");
        Assert.That(rooms.Sync("guest").Variant, Is.EqualTo("Holdem"));
        Assert.Throws<InvalidOperationException>(() => rooms.SetVariant("guest", "Ante"));
        Assert.Throws<ArgumentException>(() => rooms.SetVariant("host", "Omaha"));

        rooms.SetVariant("host", "Ante");
        var ante = rooms.Sync("guest");
        Assert.That((ante.Variant, ante.StartingChips, ante.SmallBlind), Is.EqualTo(("Ante", 200, 5)));
        rooms.SetVariant("host", "Holdem");
        Assert.That((rooms.Sync("host").StartingChips, rooms.Sync("host").SmallBlind), Is.EqualTo((2000, 25)));

        rooms.Configure("host", 500, 10);
        rooms.SetVariant("host", "Ante");
        Assert.That((rooms.Sync("host").StartingChips, rooms.Sync("host").SmallBlind), Is.EqualTo((500, 10)));

        rooms.Start("host");
        Assert.Throws<InvalidOperationException>(() => rooms.SetVariant("host", "Holdem"));
        var table = rooms.Sync("host");
        Assert.That(table.Players.Select(player => player.LastAction), Is.All.EqualTo("Ante"));
        Assert.That(table.Pot, Is.EqualTo(20));
    }

    [Test]
    public void TheAnteDoublesWhenSomeoneIsOut()
    {
        var clock = new Clock();
        var rooms = new PokerRooms(clock, new RoomLifecycleOptions());
        var host = rooms.Create("host", "Host");
        rooms.Join("guest", host.Snapshot.Code, "Guest");
        rooms.Join("third", host.Snapshot.Code, "Third");
        rooms.SetVariant("host", "Ante");
        rooms.Start("host");
        Assert.That(rooms.Sync("host").SmallBlind, Is.EqualTo(5));

        rooms.Disconnect("third", leave: true);
        PlayUntilHand(rooms, clock, 2);
        var headsUp = rooms.Sync("host");
        Assert.Multiple(() =>
        {
            Assert.That(headsUp.SmallBlind, Is.EqualTo(10));
            Assert.That(headsUp.BlindLevel, Is.EqualTo(2));
            Assert.That(headsUp.Pot, Is.EqualTo(20));
            Assert.That(headsUp.NextBlindUtc, Is.EqualTo(clock.GetUtcNow().AddMinutes(3)));
        });
    }
}
