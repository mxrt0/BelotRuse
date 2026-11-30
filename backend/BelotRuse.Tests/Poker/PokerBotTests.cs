using BelotRuse.Api.Poker;
using BelotRuse.Api.Rooms;
using BelotRuse.Game.Poker;

namespace BelotRuse.Tests.Poker;

public sealed class PokerBotTests
{
    private sealed class Clock : TimeProvider
    {
        private DateTimeOffset _now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => _now;
        public void Advance(double seconds) => _now = _now.AddSeconds(seconds);
    }

    private static readonly PokerCard[] FullDeck = Enumerable.Range(0, 4)
        .SelectMany(suit => Enumerable.Range(2, 13).Select(rank => new PokerCard(rank, suit))).ToArray();

    [Test]
    public void HostAddsRemovesAndFillsBotsOnlyInEmptySeatsBeforeTheGame()
    {
        var rooms = new PokerRooms(new Clock(), new RoomLifecycleOptions());
        var host = rooms.Create("host", "Host");
        rooms.Join("guest", host.Snapshot.Code, "Guest");

        Assert.Throws<InvalidOperationException>(() => rooms.SetBot("guest", 3, true));
        Assert.Throws<InvalidOperationException>(() => rooms.SetBot("host", 1, true), "A human holds seat 1.");
        Assert.Throws<ArgumentException>(() => rooms.SetBot("host", 6, true));

        rooms.SetBot("host", 4, true);
        var withBot = rooms.Sync("guest");
        var bot = withBot.Players.Single(player => player.Seat == 4);
        Assert.Multiple(() =>
        {
            Assert.That(bot.IsBot, Is.True);
            Assert.That(bot.Connected, Is.True);
            Assert.That(withBot.Players.Where(player => player.Seat != 4).All(player => !player.IsBot), Is.True);
        });

        rooms.SetBot("host", 4, false);
        Assert.That(rooms.Sync("host").Players.Select(player => player.Seat), Is.EquivalentTo(new[] { 0, 1 }));

        rooms.FillWithBots("host");
        var full = rooms.Sync("host");
        Assert.That(full.Players.Select(player => player.Seat), Is.EquivalentTo(Enumerable.Range(0, 6)));
        Assert.That(full.Players.Count(player => player.IsBot), Is.EqualTo(4));

        rooms.Start("host");
        Assert.Throws<InvalidOperationException>(() => rooms.SetBot("host", 2, false));
        Assert.Throws<InvalidOperationException>(() => rooms.FillWithBots("host"));
    }

    [Test]
    public void AJoiningPlayerTakesABotSeatWhenTheLobbyIsFull()
    {
        var rooms = new PokerRooms(new Clock(), new RoomLifecycleOptions());
        var host = rooms.Create("host", "Host");
        rooms.FillWithBots("host");
        var guest = rooms.Join("guest", host.Snapshot.Code, "Guest");
        var state = rooms.Sync("host");
        Assert.Multiple(() =>
        {
            Assert.That(state.Players, Has.Count.EqualTo(6));
            Assert.That(state.Players.Count(player => player.IsBot), Is.EqualTo(4));
            Assert.That(state.Players.Single(player => player.Seat == guest.Snapshot.YourSeat).IsBot, Is.False);
        });
    }

    [Test]
    public void BotsOnlyMakeLegalMovesThroughManyFullGames()
    {
        var random = new Random(1234);
        var bot = new PokerBot(new Random(99));
        for (var gameIndex = 0; gameIndex < 6; gameIndex++)
        {
            var seats = Enumerable.Range(0, 6).OrderBy(_ => random.Next()).Take(random.Next(2, 7)).ToArray();
            var game = new PokerGame(seats, 1000, 10 + gameIndex * 10);
            for (var hand = 0; hand < 25 && game.Phase != "Complete"; hand++)
            {
                var deck = FullDeck.OrderBy(_ => random.Next()).ToArray();
                game.StartHand(deck);
                var chips = game.Players.Sum(player => player.Chips + player.Contribution);
                while (game.IsBetting)
                {
                    var seat = game.ActorSeat!.Value;
                    var view = PokerBotObservation.From(game, seat);
                    var decision = bot.Decide(view);
                    Assert.That(IsLegal(view, decision), Is.True, $"{decision} for {view}");
                    Assert.DoesNotThrow(() => game.Act(seat, decision.Action, decision.Amount));
                }
                Assert.That(game.Players.Sum(player => player.Chips), Is.EqualTo(chips));
            }
        }
    }

    [Test]
    public void OneHumanAndFiveBotsFinishAHandDrivenByTheTimer()
    {
        var clock = new Clock();
        var rooms = new PokerRooms(clock, new RoomLifecycleOptions());
        var host = rooms.Create("host", "Host");
        rooms.FillWithBots("host");
        rooms.Start("host");
        var botMoves = 0;
        var state = rooms.Sync("host");
        for (var step = 0; step < 400 && state.HandNumber == 1; step++)
        {
            if (state.ActorSeat == state.YourSeat)
                rooms.Act("host", state.ToCall == 0 ? "Check" : "Call", 0);
            else
            {
                clock.Advance(0.5);
                if (rooms.Tick().Count > 0 && state.Phase is not ("Results" or "Complete")) botMoves++;
            }
            state = rooms.Sync("host");
            if (state.Phase == "Complete") break;
        }
        Assert.Multiple(() =>
        {
            Assert.That(botMoves, Is.GreaterThan(0));
            Assert.That(state.HandNumber == 2 || state.Phase == "Complete", Is.True, "The first hand never finished.");
            // During betting the pot holds every contribution; after a hand it is already paid into stacks.
            Assert.That(state.Players.Sum(player => player.Chips) + (state.Phase is "Results" or "Complete" ? 0 : state.Pot),
                Is.EqualTo(12000));
        });
    }

    [Test]
    public void BotTurnsAreQuickWhileHumanTurnsKeepTheFullTimer()
    {
        var clock = new Clock();
        var rooms = new PokerRooms(clock, new RoomLifecycleOptions());
        var host = rooms.Create("host", "Host");
        rooms.SetBot("host", 1, true);
        rooms.Start("host");
        var state = rooms.Sync("host");
        var deadline = (state.DeadlineUtc!.Value - state.ServerTimeUtc).TotalSeconds;
        Assert.That(deadline, state.ActorSeat == 1 ? Is.LessThanOrEqualTo(1.5) : Is.EqualTo(30));
    }

    [Test]
    public void BotDecisionsUseOnlyItsOwnCardsAndPublicInformation()
    {
        // Two deals with identical cards for seat 0 and the board, but different hidden cards everywhere else.
        var baseDeck = FullDeck.ToArray();
        var game = Deal(baseDeck);
        var botSeat = game.ActorSeat!.Value;
        var ownCards = game.Player(botSeat).Cards.ToArray();
        var rest = baseDeck.Except(ownCards).ToArray();
        var swapped = new PokerCard[52];
        // Seat dealing order is fixed, so rebuild a deck that keeps the bot's cards in place and shuffles the others.
        var shuffled = new Queue<PokerCard>(rest.Reverse());
        for (var index = 0; index < 52; index++)
            swapped[index] = ownCards.Contains(baseDeck[index]) ? baseDeck[index] : shuffled.Dequeue();
        var other = Deal(swapped);

        var first = PokerBotObservation.From(game, botSeat);
        var second = PokerBotObservation.From(other, botSeat);
        Assert.Multiple(() =>
        {
            Assert.That(first.HoleCards, Is.EqualTo(ownCards));
            Assert.That(game.Players.Where(player => player.Seat != botSeat).Select(player => player.Cards[0]),
                Is.Not.EqualTo(other.Players.Where(player => player.Seat != botSeat).Select(player => player.Cards[0])));
            Assert.That(first with { HoleCards = second.HoleCards, Board = second.Board }, Is.EqualTo(second));
            Assert.That(second.HoleCards, Is.EqualTo(first.HoleCards));
            Assert.That(second.Board, Is.EqualTo(first.Board));
            Assert.That(new PokerBot(new Random(7)).Decide(first), Is.EqualTo(new PokerBot(new Random(7)).Decide(second)));
        });
        var visible = typeof(PokerBotObservation).GetProperties()
            .Where(property => property.PropertyType == typeof(IReadOnlyList<PokerCard>)).Select(property => property.Name);
        Assert.That(visible, Is.EquivalentTo(new[] { "HoleCards", "Board" }));

        static PokerGame Deal(PokerCard[] deck)
        {
            var game = new PokerGame([0, 1, 2], 1000, 10);
            game.StartHand(deck);
            return game;
        }
    }

    [Test]
    public void RoomClosesWhenOnlyBotsRemainAndBotsDoNotKeepItAlive()
    {
        var clock = new Clock();
        var lifecycle = new RoomLifecycleOptions();
        var rooms = new PokerRooms(clock, lifecycle);
        var lobby = rooms.Create("host", "Host");
        rooms.FillWithBots("host");
        rooms.Disconnect("host", leave: true);
        Assert.Throws<InvalidOperationException>(() => rooms.Join("late", lobby.Snapshot.Code, "Late"), "Lobby left to bots must close.");

        var playing = rooms.Create("host2", "Host");
        rooms.FillWithBots("host2");
        rooms.Start("host2");
        rooms.Disconnect("host2", leave: true);
        Assert.That(rooms.Views(playing.Snapshot.Code), Is.Empty);
        Assert.Throws<InvalidOperationException>(() => rooms.Rejoin("again", playing.Snapshot.Code, playing.Token));

        var abandoned = rooms.Create("host3", "Host");
        rooms.FillWithBots("host3");
        rooms.Start("host3");
        rooms.Disconnect("host3");
        var handBefore = rooms.Rejoin("peek", abandoned.Snapshot.Code, abandoned.Token).Snapshot;
        rooms.Disconnect("peek");
        clock.Advance(lifecycle.AbandonedMinutes * 60 + 1);
        rooms.Tick();
        Assert.Throws<InvalidOperationException>(() => rooms.Rejoin("back", abandoned.Snapshot.Code, abandoned.Token),
            "Connected bots must not keep an abandoned room open.");
        Assert.That(handBefore.Players.Where(player => player.IsBot).All(player => player.Connected), Is.True);
    }

    [Test]
    public void BotsWaitWhileEveryHumanIsOffline()
    {
        var clock = new Clock();
        var rooms = new PokerRooms(clock, new RoomLifecycleOptions());
        var host = rooms.Create("host", "Host");
        rooms.FillWithBots("host");
        rooms.Start("host");
        var state = rooms.Sync("host");
        for (var step = 0; step < 20 && state.ActorSeat == state.YourSeat; step++)
        {
            rooms.Act("host", state.ToCall == 0 ? "Check" : "Call", 0);
            state = rooms.Sync("host");
        }
        Assume.That(state.ActorSeat, Is.Not.EqualTo(state.YourSeat));
        rooms.Disconnect("host");
        clock.Advance(5);
        Assert.That(rooms.Tick(), Is.Empty);
        var after = rooms.Rejoin("back", host.Snapshot.Code, host.Token).Snapshot;
        Assert.That(after.ActorSeat, Is.EqualTo(state.ActorSeat));
    }

    private static bool IsLegal(PokerBotObservation view, PokerBotDecision decision) => decision.Action switch
    {
        "Fold" => true,
        "Check" => view.ToCall == 0,
        "Call" => view.ToCall > 0,
        "Raise" => view.CanRaise && decision.Amount > view.CurrentBet && decision.Amount <= view.MaximumRaiseTo &&
            (decision.Amount >= view.MinimumRaiseTo || decision.Amount == view.MaximumRaiseTo),
        _ => false
    };
}
