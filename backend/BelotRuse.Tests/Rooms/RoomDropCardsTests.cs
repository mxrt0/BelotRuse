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
public sealed class RoomDropCardsTests
{
    private RoomManager _manager = null!;
    private GameState _state = null!;
    private RevealClock _clock = null!;
    private readonly DropSimulation _simulation = new();

    [SetUp]
    public void SetUp() => CreateDeal(new RuseScoringOptions());

    private void CreateDeal(RuseScoringOptions options)
    {
        var deals = new DealService();
        var announcements = new AnnouncementService();
        _clock = new RevealClock();
        _manager = new RoomManager(deals, new BiddingService(deals),
            new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(options), announcements),
            announcements, new DropCardsService(), options, _clock);
        var room = _manager.CreateRoom("North", "North");
        foreach (var seat in new[] { "West", "South", "East" })
            _manager.JoinRoom(seat, room.Code, seat);
        _manager.StartGameAfterCut("North");
        _manager.SubmitBid("West", new BidRequest("Bid", "Hearts"));
        foreach (var seat in new[] { "South", "East", "North" })
            _manager.SubmitBid(seat, new BidRequest("Pass", null));

        // Arrange a deterministic full 32-card deal without changing production dealing.
        var games = (Dictionary<string, GameState>)typeof(RoomManager)
            .GetField("_games", BindingFlags.Instance | BindingFlags.NonPublic)!
            .GetValue(_manager)!;
        _state = games[room.Code];
        Suit[] suits = [Suit.Spades, Suit.Hearts, Suit.Clubs, Suit.Diamonds];
        foreach (var player in _state.Players)
        {
            player.ClearHand();
            foreach (var rank in Enum.GetValues<Rank>())
                player.AddCard(new Card(suits[(int)player.Seat], rank));
        }
    }

    [Test]
    public void DropFinishesAllTricksAndMatchesNormalScoringIncludingBelote()
    {
        Assert.That(_manager.SyncRoom("West").LegalActions!.CanDropRemaining, Is.False);
        PlayFirstTrick();
        var before = _manager.SyncRoom("West");
        Assert.That(before.LegalActions!.CanDropRemaining, Is.True);
        Assert.That(_manager.SyncRoom("North").LegalActions!.CanDropRemaining, Is.False);

        var manual = _simulation.Clone(_state);
        while (manual.Phase == GamePhase.Playing)
        {
            var seat = manual.CurrentPlayerSeat;
            _simulation.PlayCard(manual, seat, _simulation.GetLegalCards(manual, seat)[0]);
        }
        var expected = new ScoringService(new RuseScoringRules()).Score(manual);

        _manager.DropRemaining("West");
        var after = _manager.SyncRoom("West");

        Assert.Multiple(() =>
        {
            Assert.That(after.Game!.Phase, Is.EqualTo("Scoring"));
            Assert.That(after.CompletedTricks, Has.Count.EqualTo(8));
            Assert.That(after.CompletedTricks.All(trick => trick.WinnerSeat == "West"), Is.True);
            Assert.That(after.CompletedTricks.SelectMany(trick => trick.Plays)
                .Select(play => play.Card).Distinct().Count(), Is.EqualTo(32));
            Assert.That(_state.Players.All(player => player.Hand.Count == 0), Is.True);
            Assert.That(after.LastDealScore, Is.EqualTo(expected));
            Assert.That(after.LastDealScore!.WestEastBreakdown!.BelotePoints, Is.EqualTo(20));
            Assert.That(after.DealAnnouncements.Single(bonus => bonus.IsBelote).Cards.Select(card => card.Suit),
                Is.EqualTo(new[] { "Hearts", "Hearts" }));
            Assert.That(after.Version, Is.EqualTo(before.Version + 28));
            Assert.That(after.LegalActions!.CanDropRemaining, Is.False);
        });
        Assert.Throws<InvalidOperationException>(() => _manager.DropRemaining("West"));
        Assert.That(_manager.SyncRoom("West").Version, Is.EqualTo(after.Version));
    }

    [Test]
    public void TiedDeclarationsAppearInResultsWithoutAwardingPoints()
    {
        _manager.SubmitAnnouncement("West", new AnnouncementRequest("Sequence", "Hearts", "Seven"));
        _manager.SubmitCard("West", new CardPlayRequest("Hearts", "Queen", true));
        _manager.SubmitAnnouncement("South", new AnnouncementRequest("Sequence", "Clubs", "Seven"));
        foreach (var seat in new[] { "South", "East", "North" })
        {
            var card = _manager.SyncRoom(seat).LegalActions!.PlayableCards[0];
            _manager.SubmitCard(seat, new CardPlayRequest(card.Suit, card.Rank));
        }

        _manager.DropRemaining("West");
        var result = _manager.SyncRoom("North");
        var sequences = result.DealAnnouncements.Where(announcement => !announcement.IsBelote).ToArray();

        Assert.Multiple(() =>
        {
            Assert.That(sequences.Select(sequence => (sequence.Team, sequence.IsCanceled)),
                Is.EqualTo(new[] { (1, true), (0, true) }));
            Assert.That(result.LastDealScore!.NorthSouthBreakdown!.AnnouncementPoints, Is.Zero);
            Assert.That(result.LastDealScore.WestEastBreakdown!.AnnouncementPoints, Is.Zero);
            Assert.That(result.DealAnnouncements.Single(announcement => announcement.IsBelote).IsCanceled, Is.False);
        });
    }

    [Test]
    public void DisconnectDisablesDropAndRejectedDropDoesNotChangeState()
    {
        PlayFirstTrick();
        _manager.Disconnect("North");
        var before = _manager.SyncRoom("West");
        Assert.That(before.LegalActions!.CanDropRemaining, Is.False);
        Assert.Throws<InvalidOperationException>(() => _manager.DropRemaining("West"));
        var after = _manager.SyncRoom("West");
        Assert.That(after.DropReveal, Is.Null);
        Assert.That(after.Version, Is.EqualTo(before.Version));
        Assert.That(after.CompletedTricks, Has.Count.EqualTo(1));
        Assert.That(after.Game!.YourHand, Has.Count.EqualTo(7));
    }

    [Test]
    public void SuccessfulDropRevealsOnlyRemainingCardsToEveryoneForFourSeconds()
    {
        PlayFirstTrick();
        Assert.That(_manager.SyncRoom("North").DropReveal, Is.Null);
        var hands = _state.Players.ToDictionary(p => p.Seat.ToString(), p =>
            p.Hand.Select(c => new CardDto(c.Suit.ToString(), c.Rank.ToString())).ToArray());
        _manager.DropRemaining("West");
        var reveal = _manager.SyncRoom("North").DropReveal!;
        Assert.That(reveal.Seat, Is.EqualTo("West"));
        Assert.That(reveal.Hands, Has.Count.EqualTo(4));
        foreach (var hand in reveal.Hands) Assert.That(hand.Cards, Is.EqualTo(hands[hand.Seat]));
        Assert.That(_manager.SyncRoom("East").DropReveal, Is.EqualTo(reveal));
        Assert.Throws<InvalidOperationException>(() => _manager.StartNextDeal("North"));
        _clock.Advance(4);
        Assert.That(_manager.SyncRoom("North").DropReveal, Is.Null);
        Assert.That(_manager.SyncRoom("North").Game!.NextDealAtUtc,
            Is.EqualTo(reveal.EndsAtUtc.AddSeconds(5)));
        _clock.Advance(4);
        Assert.That(_manager.ProcessExpiredActions(), Is.Empty);
        _clock.Advance(1);
        Assert.That(_manager.ProcessExpiredActions(), Has.Count.EqualTo(1));
        Assert.That(_manager.SyncRoom("North").Game!.Phase, Is.EqualTo("Cutting"));
    }

    [Test]
    public void ReturnToLobbyRequiresACompletedMatch()
    {
        Assert.Throws<InvalidOperationException>(() => _manager.ReturnToLobby("North"));
        PlayFirstTrick();
        _manager.DropRemaining("West");
        _clock.Advance(4);

        var before = _manager.SyncRoom("North");
        Assert.That(before.MatchScore!.MatchWinner, Is.Null);
        Assert.Throws<InvalidOperationException>(() => _manager.ReturnToLobby("North"));
        Assert.That(_manager.SyncRoom("North").Version, Is.EqualTo(before.Version));
    }

    [Test]
    public void HostReturnsEveryoneToTheSameLobbyAndStartsASecondMatch()
    {
        CreateDeal(new RuseScoringOptions { WinningScore = 1, NoExitOnCapot = false });
        PlayFirstTrick();
        _manager.DropRemaining("West");

        var finished = _manager.SyncRoom("North");
        var eastToken = _manager.GetReconnectToken("East");
        Assert.That(finished.MatchScore!.MatchWinner, Is.EqualTo("WestEast"));
        Assert.That(finished.Game!.NextDealAtUtc, Is.Null);
        Assert.Throws<InvalidOperationException>(() => _manager.ReturnToLobby("North"));
        _clock.Advance(4);
        Assert.Throws<InvalidOperationException>(() => _manager.ReturnToLobby("West"));
        Assert.That(_manager.SyncRoom("North").Version, Is.EqualTo(finished.Version));

        _manager.Disconnect("East");
        var before = _manager.SyncRoom("North");
        var lobby = _manager.ReturnToLobby("North");
        Assert.That(lobby.Code, Is.EqualTo(finished.Room.Code));
        Assert.That(lobby.Players, Is.EqualTo(before.Room.Players));
        Assert.That(lobby.CanStart, Is.False);

        foreach (var seat in new[] { "North", "West", "South" })
        {
            var returned = _manager.SyncRoom(seat);
            Assert.Multiple(() =>
            {
                Assert.That(returned.Version, Is.EqualTo(before.Version + 1));
                Assert.That(returned.YourSeat, Is.EqualTo(seat));
                Assert.That(returned.Game, Is.Null);
                Assert.That(returned.MatchScore, Is.Null);
                Assert.That(returned.LastDealScore, Is.Null);
                Assert.That(returned.DropReveal, Is.Null);
                Assert.That(returned.CompletedTricks, Is.Empty);
            });
        }

        _manager.Reconnect("East-reconnected", lobby.Code, eastToken);
        Assert.That(_manager.SyncRoom("East-reconnected").YourSeat, Is.EqualTo("East"));
        _manager.ChooseSeat("West", "South");
        _manager.StartGame("North");

        var fresh = _manager.SyncRoom("West");
        Assert.Multiple(() =>
        {
            Assert.That(fresh.Room.Code, Is.EqualTo(lobby.Code));
            Assert.That(fresh.Game!.Phase, Is.EqualTo("Cutting"));
            Assert.That(fresh.YourSeat, Is.EqualTo("South"));
            Assert.That(fresh.MatchScore!.NorthSouthScore, Is.Zero);
            Assert.That(fresh.MatchScore.WestEastScore, Is.Zero);
            Assert.That(fresh.MatchScore.PendingHangingPoints, Is.Zero);
            Assert.That(fresh.MatchScore.MatchWinner, Is.Null);
            Assert.That(fresh.CompletedTricks, Is.Empty);
        });
    }

    private sealed class RevealClock : TimeProvider
    {
        private DateTimeOffset _now = DateTimeOffset.UnixEpoch;
        public override DateTimeOffset GetUtcNow() => _now;
        public void Advance(int seconds) => _now = _now.AddSeconds(seconds);
    }

    [Test]
    public void OffTurnDropIsRejectedWithoutPlayingAnyCards()
    {
        PlayFirstTrick();
        var before = _manager.SyncRoom("North");
        Assert.Throws<InvalidOperationException>(() => _manager.DropRemaining("North"));
        Assert.That(_manager.SyncRoom("North").Version, Is.EqualTo(before.Version));
        Assert.That(_state.CompletedTricks, Has.Count.EqualTo(1));
    }

    [TestCase(ContractType.Hearts, 152, 10, 90)]
    [TestCase(ContractType.NoTrump, 240, 20, 180)]
    [TestCase(ContractType.AllTrump, 248, 10, 90)]
    public void ResultsBreakdownReconcilesWithRawScore(
        ContractType contract, int cards, int lastTrick, int capot)
    {
        var state = _simulation.Clone(_state);
        state.Contract = contract;
        while (state.Phase == GamePhase.Playing)
        {
            var seat = state.CurrentPlayerSeat;
            _simulation.PlayCard(state, seat, _simulation.GetLegalCards(state, seat)[0]);
        }
        var score = new ScoringService(new RuseScoringRules()).Score(state);
        var breakdown = score.WestEastBreakdown!;
        Assert.Multiple(() =>
        {
            Assert.That(breakdown.CardPoints, Is.EqualTo(cards));
            Assert.That(breakdown.LastTrickPoints, Is.EqualTo(lastTrick));
            Assert.That(breakdown.CapotPoints, Is.EqualTo(capot));
            Assert.That(breakdown.BelotePoints, Is.Zero);
            Assert.That(breakdown.FourAcesPoints, Is.Zero);
            Assert.That(score.WestEastRawPoints, Is.EqualTo(cards + lastTrick + capot));
            Assert.That(score.NorthSouthRawPoints, Is.Zero);
        });
    }

    [Test]
    public void ResultsIncludePreviouslyHangingPointsAwardedToWinner()
    {
        var scoreboards = (Dictionary<string, MatchScoreboard>)typeof(RoomManager)
            .GetField("_scoreboards", BindingFlags.Instance | BindingFlags.NonPublic)!
            .GetValue(_manager)!;
        var board = scoreboards.Values.Single();
        board.Apply(new RuseScoringRules().AllocatePoints(
            ContractType.Hearts, PlayerSeat.North, 1, 81, 81, null));
        var hanging = board.PendingHangingPoints;
        var before = board.WestEastScore;
        Assert.That(hanging, Is.GreaterThan(0));
        PlayFirstTrick();
        _manager.DropRemaining("West");
        var result = _manager.SyncRoom("West").LastDealScore!;
        Assert.Multiple(() =>
        {
            Assert.That(result.HangingPointsAwarded, Is.EqualTo(hanging));
            Assert.That(board.PendingHangingPoints, Is.Zero);
            Assert.That(board.WestEastScore - before, Is.EqualTo(result.WestEastDelta + hanging));
        });
    }

    [Test]
    public void FourAcesAppearSeparatelyInNoTrumpResults()
    {
        var state = _simulation.Clone(_state);
        state.Contract = ContractType.NoTrump;
        Rank[][] ranks = [[Rank.Seven, Rank.Eight], [Rank.King, Rank.Ace],
            [Rank.Nine, Rank.Ten], [Rank.Jack, Rank.Queen]];
        foreach (var player in state.Players)
        {
            player.ClearHand();
            foreach (var suit in Enum.GetValues<Suit>())
                foreach (var rank in ranks[(int)player.Seat])
                    player.AddCard(new Card(suit, rank));
        }
        while (state.Phase == GamePhase.Playing)
        {
            var seat = state.CurrentPlayerSeat;
            _simulation.PlayCard(state, seat, _simulation.GetLegalCards(state, seat)[0]);
        }
        var score = new ScoringService(new RuseScoringRules()).Score(state);
        var breakdown = score.WestEastBreakdown!;
        Assert.That(breakdown.FourAcesPoints, Is.EqualTo(400));
        Assert.That(score.WestEastRawPoints, Is.EqualTo(breakdown.CardPoints +
            breakdown.LastTrickPoints + breakdown.CapotPoints + breakdown.FourAcesPoints));
    }

    private void PlayFirstTrick()
    {
        _manager.SubmitCard("West", new CardPlayRequest("Hearts", "Queen", true));
        foreach (var seat in new[] { "South", "East", "North" })
        {
            var card = _manager.SyncRoom(seat).LegalActions!.PlayableCards[0];
            _manager.SubmitCard(seat, new CardPlayRequest(card.Suit, card.Rank));
        }
    }
}
