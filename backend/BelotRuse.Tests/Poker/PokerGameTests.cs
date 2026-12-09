using BelotRuse.Game.Poker;

namespace BelotRuse.Tests.Poker;

public sealed class PokerGameTests
{
    private static PokerCard C(int rank, int suit = 0) => new(rank, suit);
    private static PokerCard[] Deck(params PokerCard[] prefix) => prefix.Concat(
        Enumerable.Range(0, 4).SelectMany(suit => Enumerable.Range(2, 13).Select(rank => C(rank, suit)))
            .Except(prefix)).ToArray();

    [Test]
    public void EvaluatorUsesBestFiveAndHandlesAceLowStraight()
    {
        var wheel = PokerHandEvaluator.Evaluate([C(14), C(2, 1), C(3, 2), C(4, 3), C(5), C(11), C(12)]);
        var sixHigh = PokerHandEvaluator.Evaluate([C(2), C(3, 1), C(4, 2), C(5, 3), C(6)]);
        var flush = PokerHandEvaluator.Evaluate([C(14), C(11), C(9), C(7), C(2), C(14, 1), C(14, 2)]);
        var fullHouse = PokerHandEvaluator.Evaluate([C(14), C(14, 1), C(14, 2), C(13), C(13, 1), C(12), C(12, 1)]);
        Assert.Multiple(() =>
        {
            Assert.That(wheel.Name, Is.EqualTo("Straight"));
            Assert.That(sixHigh.Score, Is.GreaterThan(wheel.Score));
            Assert.That(flush.Name, Is.EqualTo("Flush"));
            Assert.That(fullHouse.Score, Is.GreaterThan(flush.Score));
            Assert.That(wheel.Cards, Has.Count.EqualTo(5));
            Assert.That(wheel.Cards.Select(card => card.Rank), Is.EquivalentTo(new[] { 14, 2, 3, 4, 5 }));
            Assert.That(flush.Cards.All(card => card.Suit == 0), Is.True);
        });
    }

    [Test]
    public void AceHighStraightFlushIsNamedRoyalFlushInEverySuit()
    {
        for (var suit = 0; suit < 4; suit++)
        {
            var royal = PokerHandEvaluator.Evaluate([C(10, suit), C(11, suit), C(12, suit), C(13, suit), C(14, suit),
                C(2, (suit + 1) % 4), C(9, suit)]);
            Assert.That(royal.Name, Is.EqualTo("Royal flush"));
            Assert.That(royal.Cards.Select(card => card.Rank), Is.EquivalentTo(new[] { 10, 11, 12, 13, 14 }));
        }
        var kingHigh = PokerHandEvaluator.Evaluate([C(9), C(10), C(11), C(12), C(13)]);
        var wheel = PokerHandEvaluator.Evaluate([C(14), C(2), C(3), C(4), C(5)]);
        var royalClubs = PokerHandEvaluator.Evaluate([C(10), C(11), C(12), C(13), C(14)]);
        Assert.Multiple(() =>
        {
            Assert.That(kingHigh.Name, Is.EqualTo("Straight flush"));
            Assert.That(wheel.Name, Is.EqualTo("Straight flush"));
            Assert.That(royalClubs.Score, Is.GreaterThan(kingHigh.Score));
        });
    }

    [Test]
    public void FirstWagerOfAStreetIsABetAndLaterOnesAreRaises()
    {
        var game = new PokerGame([0, 1], 1000, 10);
        game.StartHand();
        game.Act(game.ActorSeat!.Value, "Call");
        game.Act(game.ActorSeat!.Value, "Check");
        Assert.That(game.Phase, Is.EqualTo("Flop"));
        var opener = game.ActorSeat!.Value;
        game.Act(opener, "Raise", 20);
        var raiser = game.ActorSeat!.Value;
        game.Act(raiser, "Raise", 60);
        Assert.Multiple(() =>
        {
            Assert.That(game.Player(opener).LastAction, Is.EqualTo("Bet"));
            Assert.That(game.Player(raiser).LastAction, Is.EqualTo("Raise"));
        });
    }

    [Test]
    public void CombinationCardsDistinguishTheMadeHandFromKickers()
    {
        var pair = PokerHandEvaluator.Evaluate([C(14), C(14, 1), C(13, 2), C(12, 3), C(9), C(7, 1), C(2, 2)]);
        var trips = PokerHandEvaluator.Evaluate([C(14), C(14, 1), C(14, 2), C(13, 3), C(9), C(7, 1), C(2, 2)]);
        var twoPair = PokerHandEvaluator.Evaluate([C(14), C(14, 1), C(13, 2), C(13, 1), C(9), C(7, 3), C(2, 2)]);
        Assert.Multiple(() =>
        {
            Assert.That(pair.CombinationCards.Select(card => card.Rank), Is.EqualTo(new[] { 14, 14 }));
            Assert.That(trips.CombinationCards.Select(card => card.Rank), Is.EqualTo(new[] { 14, 14, 14 }));
            Assert.That(twoPair.CombinationCards, Has.Count.EqualTo(4));
            Assert.That(pair.Cards, Has.Count.EqualTo(5));
        });
    }

    [Test]
    public void EveryHandCategoryAndKickersAreOrderedCorrectly()
    {
        PokerCard[][] hands =
        [
            [C(14), C(11, 1), C(9, 2), C(7), C(2)],
            [C(14), C(14, 1), C(9, 2), C(7), C(2)],
            [C(14), C(14, 1), C(9, 2), C(9), C(2)],
            [C(14), C(14, 1), C(14, 2), C(7), C(2)],
            [C(10), C(11, 1), C(12, 2), C(13), C(14)],
            [C(14), C(11), C(9), C(7), C(2)],
            [C(14), C(14, 1), C(14, 2), C(7), C(7, 1)],
            [C(14), C(14, 1), C(14, 2), C(14, 3), C(2)],
            [C(10), C(11), C(12), C(13), C(14)]
        ];
        var scores = hands.Select(hand => PokerHandEvaluator.Evaluate(hand).Score).ToArray();
        Assert.That(scores, Is.Ordered.Ascending);
        Assert.That(scores.Distinct().Count(), Is.EqualTo(9));
        Assert.That(PokerHandEvaluator.Evaluate([C(14, 1), C(11, 2), C(9, 3), C(7, 1), C(2, 1)]).Score,
            Is.EqualTo(scores[0]));
        Assert.That(PokerHandEvaluator.Evaluate([C(14), C(14, 1), C(10, 2), C(7), C(2)]).Score,
            Is.GreaterThan(scores[1]));
    }

    [Test]
    public void HeadsUpDealerActsFirstPreflopAndLastPostflop()
    {
        var game = new PokerGame([0, 1], 1000, 5);
        game.StartHand();
        Assert.That(game.DealerSeat, Is.EqualTo(0));
        Assert.That(game.ActorSeat, Is.EqualTo(0));
        game.Act(0, "Call");
        game.Act(1, "Check");
        Assert.That(game.Phase, Is.EqualTo("Flop"));
        Assert.That(game.ActorSeat, Is.EqualTo(1));
        Assert.That(game.Board, Has.Count.EqualTo(3));
    }

    [Test]
    public void InvalidRaiseDoesNotMutateTheHand()
    {
        var game = new PokerGame([0, 1, 2], 1000, 5);
        game.StartHand();
        var chips = game.Players.Select(player => player.Chips).ToArray();
        Assert.Throws<InvalidOperationException>(() => game.Act(0, "Raise", 11));
        Assert.Throws<InvalidOperationException>(() => game.Act(1, "Fold"));
        Assert.That(game.Players.Select(player => player.Chips), Is.EqualTo(chips));
        Assert.That(game.ActorSeat, Is.EqualTo(0));
    }

    [Test]
    public void ShortAllInDoesNotReopenRaisingForPlayersWhoAlreadyCalled()
    {
        var game = new PokerGame([0, 1, 2], 1000, 5);
        game.Player(2).Chips = 35;
        game.StartHand();
        game.Act(0, "Raise", 30);
        game.Act(1, "Call");
        game.Act(2, "Raise", 35);
        Assert.That(game.CanRaise(0), Is.False);
        Assert.Throws<InvalidOperationException>(() => game.Act(0, "Raise", 55));
        game.Act(0, "Call");
        Assert.That(game.CanRaise(1), Is.False);
        game.Act(1, "Call");
        Assert.That(game.Phase, Is.EqualTo("Flop"));
    }

    [Test]
    public void AllInsPayMainAndSidePotsToEligiblePlayers()
    {
        var game = new PokerGame([0, 1, 2], 300, 5);
        game.Player(0).Chips = 50;
        game.Player(1).Chips = 100;
        game.StartHand(Deck(C(13), C(12), C(14), C(13, 1), C(12, 1), C(14, 1),
            C(6), C(2), C(3, 1), C(7, 2), C(6, 1), C(8, 3), C(6, 2), C(9)));
        game.Act(0, "Raise", 50);
        game.Act(1, "Raise", 100);
        game.Act(2, "Call");
        Assert.Multiple(() =>
        {
            Assert.That(game.Phase, Is.EqualTo("Results"));
            Assert.That(game.Board, Has.Count.EqualTo(5));
            Assert.That(game.Player(0).Chips, Is.EqualTo(150));
            Assert.That(game.Player(1).Chips, Is.EqualTo(100));
            Assert.That(game.Player(2).Chips, Is.EqualTo(200));
            Assert.That(game.AwardedPot, Is.EqualTo(250));
            Assert.That(game.PotResults.Select(pot => pot.Amount), Is.EqualTo(new[] { 150, 100 }));
        });
    }

    [Test]
    public void BoardCanSplitPotWithoutUsingHoleCards()
    {
        var game = new PokerGame([0, 1], 100, 5);
        game.StartHand(Deck(C(2), C(3), C(4), C(5), C(6),
            C(10, 1), C(11, 1), C(12, 1), C(7), C(13, 1), C(8), C(14, 1)));
        while (game.IsBetting)
        {
            var seat = game.ActorSeat!.Value;
            game.Act(seat, game.ToCall(seat) > 0 ? "Call" : "Check");
        }
        Assert.That(game.Players.Select(player => player.Chips), Is.EqualTo(new[] { 100, 100 }));
        Assert.That(game.Players.All(player => player.HandName == "Royal flush"), Is.True);
        Assert.That(game.Players.All(player => player.BestHand.All(game.Board.Contains)), Is.True);
    }

    [Test]
    public void SplitPotAwardsTheOddChipClockwiseAfterTheDealer()
    {
        var game = new PokerGame([0, 1, 2], 100, 5);
        game.StartHand(Deck(C(2), C(3), C(4), C(5), C(6), C(7), C(8),
            C(10, 1), C(11, 1), C(12, 1), C(9), C(13, 1), C(10), C(14, 1)));
        game.Act(0, "Call");
        game.Act(1, "Fold");
        while (game.IsBetting)
        {
            var seat = game.ActorSeat!.Value;
            game.Act(seat, game.ToCall(seat) > 0 ? "Call" : "Check");
        }
        Assert.That(game.Player(0).Won, Is.EqualTo(12));
        Assert.That(game.Player(2).Won, Is.EqualTo(13));
        Assert.That(game.Players.Sum(player => player.Chips), Is.EqualTo(300));
    }

    [Test]
    public void FoldingReturnsUncalledBetAndRotatesTheDealer()
    {
        var game = new PokerGame([0, 1, 2], 1000, 5);
        game.StartHand();
        game.Act(0, "Raise", 100);
        game.Act(1, "Fold");
        game.Act(2, "Fold");
        Assert.That(game.Player(0).Chips, Is.EqualTo(1015));
        Assert.That(game.AwardedPot, Is.EqualTo(25));
        Assert.That(game.Showdown, Is.False);
        Assert.That(game.Players.All(player => player.BestHand.Count == 0), Is.True);
        game.StartHand();
        Assert.That(game.DealerSeat, Is.EqualTo(1));
        Assert.That(game.ActorSeat, Is.EqualTo(1));
    }

    [TestCase(0, 1)]
    [TestCase(1, 0)]
    [TestCase(2, 0)]
    public void MovingFromThreePlayersToTwoNeverRepeatsTheBigBlind(
        int eliminatedSeat, int expectedBigBlindSeat)
    {
        var game = new PokerGame([0, 1, 2], 100, 5);
        game.StartHand();
        Assert.That(game.BigBlindSeat, Is.EqualTo(2));
        game.Act(0, "Fold");
        game.Act(1, "Fold");
        game.Player(eliminatedSeat).Chips = 0;
        game.StartHand();
        Assert.That(game.BigBlindSeat, Is.EqualTo(expectedBigBlindSeat));
        Assert.That(game.Player(game.DealerSeat).RoundBet, Is.EqualTo(5));
    }

    [Test]
    public void EliminatingOneOfFourPlayersDoesNotSkipTheNextBigBlind(
        [Values(0, 1, 2, 3)] int eliminatedSeat)
    {
        var game = new PokerGame([0, 1, 2, 3], 100, 5);
        game.StartHand();
        while (game.IsBetting) game.Act(game.ActorSeat!.Value, "Fold");
        game.Player(eliminatedSeat).Chips = 0;
        game.StartHand();
        Assert.That(game.BigBlindSeat, Is.EqualTo(eliminatedSeat == 3 ? 0 : 3));
        Assert.That(game.Player(game.BigBlindSeat).RoundBet, Is.EqualTo(10));
    }

    [Test]
    public void FoldedContributionsDoNotCreateExtraOddChipAwardsForTheSameWinners()
    {
        var game = new PokerGame([0, 1, 2, 3, 4, 5], 100, 1);
        game.StartHand(Deck(C(2), C(3), C(4), C(5), C(6), C(7), C(8), C(9), C(10), C(11), C(12), C(13),
            C(14), C(10, 1), C(11, 1), C(12, 1), C(2, 2), C(13, 1), C(3, 2), C(14, 1)));
        foreach (var seat in new[] { 2, 3, 4, 5 }) game.FoldLeavingPlayer(seat);
        int[] contributions = [5, 5, 1, 2, 3, 4];
        foreach (var player in game.Players)
        {
            player.Contribution = player.RoundBet = contributions[player.Seat];
            player.Chips = 100 - player.Contribution;
        }
        while (game.IsBetting) game.Act(game.ActorSeat!.Value, "Check");
        Assert.Multiple(() =>
        {
            Assert.That(game.PotResults, Has.Count.EqualTo(1));
            Assert.That(game.PotResults.Single().Amount, Is.EqualTo(20));
            Assert.That(game.Player(0).Won, Is.EqualTo(10));
            Assert.That(game.Player(1).Won, Is.EqualTo(10));
            Assert.That(game.Players.Sum(player => player.Chips), Is.EqualTo(600));
        });
    }

    [Test]
    public void RepeatedHandsConserveChipsAcrossRaisesFoldsAndShowdowns()
    {
        var game = new PokerGame([0, 1, 2, 3, 4, 5], 1000, 5);
        var random = new Random(42);
        for (var hand = 0; hand < 30 && game.Phase != "Complete"; hand++)
        {
            game.StartHand();
            var actions = 0;
            while (game.IsBetting)
            {
                Assert.That(++actions, Is.LessThan(250));
                var seat = game.ActorSeat!.Value;
                if (game.CanRaise(seat) && random.Next(5) == 0)
                    game.Act(seat, "Raise", game.Player(seat).RoundBet + game.Player(seat).Chips);
                else game.Act(seat, random.Next(8) == 0 ? "Fold" : game.ToCall(seat) > 0 ? "Call" : "Check");
                Assert.That(game.Players.Sum(player => player.Chips) + game.Pot, Is.EqualTo(6000));
            }
        }
    }

    [Test]
    public void AnteHandsChargeEveryoneTheSameAndOpenUnbet()
    {
        var game = new PokerGame([0, 2, 4], 200, 5, PokerVariant.Ante);
        game.StartHand();
        Assert.Multiple(() =>
        {
            Assert.That(game.Players.Select(player => player.Chips), Is.All.EqualTo(195));
            Assert.That(game.Players.Select(player => player.LastAction), Is.All.EqualTo("Ante"));
            Assert.That(game.Pot, Is.EqualTo(15));
            Assert.That(game.CurrentBet, Is.Zero);
            Assert.That(game.BigBlindSeat, Is.EqualTo(-1));
            Assert.That(game.DealerSeat, Is.EqualTo(0));
            Assert.That(game.ActorSeat, Is.EqualTo(2));
            Assert.That(game.ToCall(2), Is.Zero);
            Assert.That(game.MinimumRaiseTo, Is.EqualTo(10));
        });

        // Everyone can check the ante through to the flop.
        game.Act(2, "Check");
        game.Act(4, "Check");
        game.Act(0, "Check");
        Assert.That(game.Phase, Is.EqualTo("Flop"));
        Assert.That(game.ActorSeat, Is.EqualTo(2));
        Assert.That(game.Pot, Is.EqualTo(15));
    }

    [Test]
    public void AnteBetsAreNormalHoldemBetting()
    {
        var game = new PokerGame([0, 1, 2], 200, 5, PokerVariant.Ante);
        game.StartHand();
        Assert.Throws<InvalidOperationException>(() => game.Act(1, "Raise", 9));
        game.Act(1, "Raise", 10);
        Assert.That(game.Player(1).LastAction, Is.EqualTo("Bet"));
        Assert.That(game.ToCall(2), Is.EqualTo(10));
        game.Act(2, "Fold");
        game.Act(0, "Call");
        Assert.That(game.Phase, Is.EqualTo("Flop"));
        Assert.That(game.Pot, Is.EqualTo(35));
    }

    [Test]
    public void AShortStackAntesWhatItHasAndTheButtonMovesEachHand()
    {
        var game = new PokerGame([0, 1, 2], 200, 5, PokerVariant.Ante);
        game.Player(2).Chips = 3;
        game.StartHand();
        Assert.That(game.Player(2).Chips, Is.Zero);
        Assert.That(game.Pot, Is.EqualTo(13));
        Assert.That(game.ActorSeat, Is.EqualTo(1));
        game.Act(1, "Check");
        game.Act(0, "Check");
        Assert.That(game.Phase, Is.EqualTo("Flop"));
        Assert.That(game.ActorSeat, Is.EqualTo(1));

        while (game.IsBetting) game.Act(game.ActorSeat!.Value, "Check");
        Assert.That(game.Phase, Is.EqualTo("Results"));
        Assert.That(game.Players.Sum(player => player.Chips), Is.EqualTo(403));
        game.StartHand();
        Assert.That(game.DealerSeat, Is.EqualTo(1));
    }

    [Test]
    public void HeadsUpAnteTheOtherPlayerActsFirst()
    {
        var game = new PokerGame([1, 4], 200, 5, PokerVariant.Ante);
        game.StartHand();
        Assert.That(game.DealerSeat, Is.EqualTo(1));
        Assert.That(game.ActorSeat, Is.EqualTo(4));
        while (game.IsBetting) game.Act(game.ActorSeat!.Value, "Check");
        game.StartHand();
        Assert.That(game.DealerSeat, Is.EqualTo(4));
        Assert.That(game.ActorSeat, Is.EqualTo(1));
    }
}
