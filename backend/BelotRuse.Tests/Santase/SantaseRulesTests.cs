using BelotRuse.Game.Bots;
using BelotRuse.Game.Cards;
using BelotRuse.Game.Santase;
using static BelotRuse.Tests.Santase.SantaseTestCards;

namespace BelotRuse.Tests.Santase;

// One test (or more) for every rule in docs/rules-santase.md.
[TestFixture]
public sealed class SantaseRulesTests
{
    // Dealer is seat 1, so seat 0 leads. Diamonds are trumps (the ten is turned up).
    // Seat 0 holds the clubs marriage and the trump nine; seat 1 has no clubs and one trump.
    private static SantaseDeal NewDeal() =>
        new(1, Deck("AS 9H JC QC KC 9D", "TS KS 9S AH JD QH", "TD"));

    private static List<Card> PlayableCards(SantaseDeal deal) =>
        [.. deal.LegalActions().Where(action => action.Kind == SantaseActionKind.Play).Select(action => action.Card!)];

    [Test]
    public void TheDeckHasTwentyFourCardsWorthOneHundredTwenty()
    {
        Assert.That(SantaseCards.Deck, Has.Count.EqualTo(24).And.Unique);
        Assert.That(SantaseCards.Deck.Sum(SantaseCards.Points), Is.EqualTo(120));
        Assert.That(SantaseCards.Deck.Select(card => card.Rank).Distinct(),
            Is.EquivalentTo(new[] { Rank.Nine, Rank.Jack, Rank.Queen, Rank.King, Rank.Ten, Rank.Ace }));
    }

    [Test]
    public void DealingGivesThreeAndThreeThenTurnsUpTrumpUnderTheTalon()
    {
        var deal = NewDeal();
        Assert.Multiple(() =>
        {
            Assert.That(deal.Hand(0), Is.EqualTo(CardList("AS 9H JC QC KC 9D")));
            Assert.That(deal.Hand(1), Is.EqualTo(CardList("TS KS 9S AH JD QH")));
            Assert.That(deal.Trump, Is.EqualTo(Suit.Diamonds));
            Assert.That(deal.TrumpCard, Is.EqualTo(C("TD")));
            Assert.That(deal.TalonCount, Is.EqualTo(12));
            Assert.That(deal.Leader, Is.EqualTo(0), "the non-dealer leads");
            Assert.That(deal.ToAct, Is.EqualTo(0));
        });
    }

    [Test]
    public void ADeckMustBeTheTwentyFourSantaseCards()
    {
        var deck = Deck("AS 9H JC QC KC 9D", "TS KS 9S AH JD QH", "TD");
        deck[^1] = new Card(Suit.Spades, Rank.Seven);
        Assert.Throws<ArgumentException>(() => _ = new SantaseDeal(1, deck));
    }

    [Test]
    public void TrickOrderIsAceTenKingQueenJackNineAndTrumpsBeatOtherSuits()
    {
        Assert.Multiple(() =>
        {
            Assert.That(SantaseCards.Beats(C("TS"), C("KS"), Suit.Diamonds), Is.True);
            Assert.That(SantaseCards.Beats(C("KS"), C("TS"), Suit.Diamonds), Is.False);
            Assert.That(SantaseCards.Beats(C("9D"), C("AS"), Suit.Diamonds), Is.True);
            Assert.That(SantaseCards.Beats(C("AH"), C("9S"), Suit.Diamonds), Is.False, "another plain suit never wins");
        });
    }

    [Test]
    public void WhileTheTalonIsOpenAnyCardMayFollow()
    {
        var deal = NewDeal();
        deal.Apply(SantaseAction.Play(C("JC")));
        Assert.That(PlayableCards(deal), Is.EquivalentTo(deal.Hand(1)));

        deal.Apply(SantaseAction.Play(C("QH")));
        Assert.That(deal.Leader, Is.EqualTo(0), "a plain card of another suit does not take the trick");
        Assert.That(deal.TrickPoints(0), Is.EqualTo(5));
    }

    [Test]
    public void TheTrickWinnerDrawsFirst()
    {
        var deal = NewDeal();
        deal.Apply(SantaseAction.Play(C("JC")));
        deal.Apply(SantaseAction.Play(C("JD")));
        Assert.Multiple(() =>
        {
            Assert.That(deal.Leader, Is.EqualTo(1));
            Assert.That(deal.Hand(1), Does.Contain(C("9C")), "the winner takes the top card");
            Assert.That(deal.Hand(0), Does.Contain(C("TC")));
            Assert.That(deal.TalonCount, Is.EqualTo(10));
        });
    }

    [Test]
    public void TheFaceUpTrumpIsTheLastCardDrawnAndGoesToTheTrickLoser()
    {
        var deal = Position("AC", "9C", Suit.Diamonds, leader: 0, [30, 20], [2, 2], trumpCard: "TD", hiddenTalon: "KS");
        deal.Apply(SantaseAction.Play(C("AC")));
        deal.Apply(SantaseAction.Play(C("9C")));
        Assert.Multiple(() =>
        {
            Assert.That(deal.Hand(0), Is.EqualTo(CardList("KS")));
            Assert.That(deal.Hand(1), Is.EqualTo(CardList("TD")));
            Assert.That(deal.TalonCount, Is.Zero);
            Assert.That(deal.IsStrict, Is.True);
            Assert.That(deal.Observe(0).KnownOpponentCards, Is.EqualTo(CardList("TD")), "everyone saw who took the trump");
        });
    }

    [Test]
    public void AfterClosingYouMustFollowSuitAndTakeTheTrickIfYouCan()
    {
        var deal = NewDeal();
        deal.Apply(SantaseAction.Close);
        deal.Apply(SantaseAction.Play(C("9H")));
        Assert.That(PlayableCards(deal), Is.EquivalentTo(CardList("QH AH")));

        deal = NewDeal();
        deal.Apply(SantaseAction.Close);
        deal.Apply(SantaseAction.Play(C("AS")));
        Assert.That(PlayableCards(deal), Is.EquivalentTo(CardList("TS KS 9S")), "no higher spade: any spade");
    }

    [Test]
    public void AfterClosingAPlayerWithoutTheSuitMustTrump()
    {
        var deal = NewDeal();
        deal.Apply(SantaseAction.Close);
        deal.Apply(SantaseAction.Play(C("JC")));
        Assert.That(PlayableCards(deal), Is.EqualTo(CardList("JD")));
    }

    [Test]
    public void WithoutTheSuitOrATrumpAnyCardMayFollow()
    {
        var deal = Position("AC KC", "9H TS", Suit.Diamonds, leader: 0, [30, 30], [3, 3]);
        Assert.That(deal.IsStrict, Is.True, "the talon is gone");
        deal.Apply(SantaseAction.Play(C("AC")));
        Assert.That(PlayableCards(deal), Is.EquivalentTo(CardList("9H TS")));
    }

    [Test]
    public void AfterClosingNothingIsDrawn()
    {
        var deal = NewDeal();
        deal.Apply(SantaseAction.Close);
        deal.Apply(SantaseAction.Play(C("JC")));
        deal.Apply(SantaseAction.Play(C("JD")));
        Assert.Multiple(() =>
        {
            Assert.That(deal.TalonCount, Is.EqualTo(12));
            Assert.That(deal.Hand(0), Has.Count.EqualTo(5));
            Assert.That(deal.ClosedBy, Is.EqualTo(0));
            Assert.That(deal.LegalActions(), Does.Not.Contain(SantaseAction.Close));
        });
    }

    [Test]
    public void OnlyTheLeaderMayCloseAndOnlyWhileTheTalonHoldsThreeOrMore()
    {
        var deal = NewDeal();
        Assert.That(deal.LegalActions(), Does.Contain(SantaseAction.Close));
        deal.Apply(SantaseAction.Play(C("JC")));
        Assert.That(deal.LegalActions(), Does.Not.Contain(SantaseAction.Close), "the follower can't close");

        var late = Position("AC 9D", "9C KH", Suit.Diamonds, leader: 0, [30, 30], [3, 3], trumpCard: "TD", hiddenTalon: "KS");
        Assert.That(late.LegalActions(), Does.Not.Contain(SantaseAction.Close), "two cards left");
    }

    [Test]
    public void AMarriageIsTwentyAndItsKingOrQueenMustBeLedNext()
    {
        var deal = NewDeal();
        Assert.That(deal.LegalActions(), Does.Contain(SantaseAction.Marriage(Suit.Clubs)));
        Assert.That(deal.LegalActions().Count(action => action.Kind == SantaseActionKind.Marriage), Is.EqualTo(1));

        deal.Apply(SantaseAction.Marriage(Suit.Clubs));
        Assert.Multiple(() =>
        {
            Assert.That(deal.LegalActions(), Is.EquivalentTo(new[] { SantaseAction.Play(C("QC")), SantaseAction.Play(C("KC")) }),
                "no declaring before a trick is won");
            Assert.That(deal.MarriagePoints(0), Is.EqualTo(20));
            Assert.That(deal.Points(0), Is.Zero, "a marriage counts only once its owner has won a trick");
            Assert.That(deal.Observe(1).KnownOpponentCards, Is.EquivalentTo(CardList("QC KC")));
        });

        deal.Apply(SantaseAction.Play(C("QC")));
        Assert.That(deal.Observe(1).KnownOpponentCards, Is.EqualTo(CardList("KC")), "the partner is still known");
        deal.Apply(SantaseAction.Play(C("9S")));
        Assert.That(deal.Points(0), Is.EqualTo(20 + 3));
    }

    [Test]
    public void AMarriageInTrumpsIsFortyAndMayBeFollowedBy66()
    {
        var deal = Position("KD QD 9C", "AH JS TS", Suit.Diamonds, leader: 0, [30, 10], [2, 1]);
        deal.Apply(SantaseAction.Marriage(Suit.Diamonds));
        Assert.That(deal.Points(0), Is.EqualTo(70));
        Assert.That(deal.LegalActions(), Does.Contain(SantaseAction.Declare));
        deal.Apply(SantaseAction.Declare);
        Assert.That(deal.Result, Is.EqualTo(deal.Result! with { Winner = 0, GamePoints = 2, Reason = SantaseDealEnd.Declared }));
    }

    [Test]
    public void TheTrumpNineSwapsForTheFaceUpTrumpOnlyAfterATrick()
    {
        var deal = NewDeal();
        Assert.That(deal.LegalActions(), Does.Not.Contain(SantaseAction.SwapNine), "no trick won yet");
        deal.Apply(SantaseAction.Play(C("JC")));
        deal.Apply(SantaseAction.Play(C("9S")));
        Assert.That(deal.LegalActions(), Does.Contain(SantaseAction.SwapNine));

        deal.Apply(SantaseAction.SwapNine);
        Assert.Multiple(() =>
        {
            Assert.That(deal.TrumpCard, Is.EqualTo(C("9D")));
            Assert.That(deal.Hand(0), Does.Contain(C("TD")).And.Not.Contain(C("9D")));
            Assert.That(deal.Observe(1).KnownOpponentCards, Does.Contain(C("TD")));
            Assert.That(deal.ToAct, Is.EqualTo(0), "swapping doesn't use the turn");
        });
    }

    [Test]
    public void TheTrumpNineCannotBeSwappedOnceTheTalonIsClosedOrDownToTwo()
    {
        var closed = Position("9D AC", "9C KH", Suit.Diamonds, leader: 0, [30, 30], [3, 3], closedBy: 1, trumpCard: "TD", hiddenTalon: "KS QS 9S");
        Assert.That(closed.LegalActions(), Does.Not.Contain(SantaseAction.SwapNine));
        var late = Position("9D AC", "9C KH", Suit.Diamonds, leader: 0, [30, 30], [3, 3], trumpCard: "TD", hiddenTalon: "KS");
        Assert.That(late.LegalActions(), Does.Not.Contain(SantaseAction.SwapNine));
    }

    [TestCase(40, 1, 1)]
    [TestCase(33, 1, 1)]
    [TestCase(32, 1, 2)]
    [TestCase(0, 0, 3)]
    public void ACorrect66ScoresByTheOpponentsPoints(int theirPoints, int theirTricks, int expected)
    {
        var deal = Position("AC", "9C", Suit.Diamonds, leader: 0, [70, theirPoints], [4, theirTricks]);
        deal.Apply(SantaseAction.Declare);
        Assert.That(deal.Result!.Winner, Is.Zero);
        Assert.That(deal.Result.GamePoints, Is.EqualTo(expected));
        Assert.That(deal.Result.Reason, Is.EqualTo(SantaseDealEnd.Declared));
    }

    [Test]
    public void TheOpponentsMarriageCountsOnlyIfTheyWonATrick()
    {
        var counted = Position("AC", "9C", Suit.Diamonds, leader: 0, [70, 15], [4, 1], marriagePoints: [0, 20]);
        counted.Apply(SantaseAction.Declare);
        Assert.That(counted.Result!.GamePoints, Is.EqualTo(1), "15 + 20 = 35");

        var waiting = Position("AC", "9C", Suit.Diamonds, leader: 0, [70, 0], [4, 0], marriagePoints: [0, 40]);
        waiting.Apply(SantaseAction.Declare);
        Assert.That(waiting.Result!.GamePoints, Is.EqualTo(3));
    }

    [Test]
    public void AWrong66GivesTheOpponentThree()
    {
        var deal = Position("AC", "9C", Suit.Diamonds, leader: 0, [60, 40], [4, 2]);
        deal.Apply(SantaseAction.Declare);
        Assert.That(deal.Result, Is.EqualTo(new SantaseDealResult(1, 3, SantaseDealEnd.WrongDeclaration, [60, 40])).Using(new ResultComparer()));
    }

    [Test]
    public void DeclaringNeedsAWonTrick()
    {
        var deal = Position("AC", "9C", Suit.Diamonds, leader: 0, [0, 40], [0, 3], marriagePoints: [80, 0]);
        Assert.That(deal.LegalActions(), Does.Not.Contain(SantaseAction.Declare));
        Assert.Throws<InvalidOperationException>(() => deal.Apply(SantaseAction.Declare));
    }

    [Test]
    public void ThePlayerWhoDidNotCloseScoresThreeFor66()
    {
        var deal = Position("AC", "9C", Suit.Diamonds, leader: 0, [66, 50], [4, 3], closedBy: 1, trumpCard: "TD", hiddenTalon: "KS QS 9S");
        deal.Apply(SantaseAction.Declare);
        Assert.That((deal.Result!.Winner, deal.Result.GamePoints), Is.EqualTo((0, 3)));
    }

    [Test]
    public void ACloserShortOf66WhenTheCardsRunOutGivesTheOpponentThree()
    {
        var deal = Position("9C", "AC", Suit.Diamonds, leader: 0, [50, 40], [4, 4], closedBy: 0, trumpCard: "TD", hiddenTalon: "KS QS 9S");
        deal.Apply(SantaseAction.Play(C("9C")));
        deal.Apply(SantaseAction.Play(C("AC")));
        Assert.That((deal.Result!.Winner, deal.Result.GamePoints, deal.Result.Reason), Is.EqualTo((1, 3, SantaseDealEnd.ClosedOut)));
        Assert.That(deal.Points(1), Is.EqualTo(51), "no last-trick bonus after a closing");
    }

    [Test]
    public void ACloserWhoReaches66ScoresEvenWithoutDeclaring()
    {
        var deal = Position("AC", "9C", Suit.Diamonds, leader: 0, [60, 40], [4, 4], closedBy: 0, trumpCard: "TD", hiddenTalon: "KS QS 9S");
        deal.Apply(SantaseAction.Play(C("AC")));
        deal.Apply(SantaseAction.Play(C("9C")));
        Assert.That((deal.Result!.Winner, deal.Result.GamePoints, deal.Result.Reason), Is.EqualTo((0, 1, SantaseDealEnd.ClosedOut)));
    }

    [Test]
    public void WithoutAClosingTheLastTrickIsTenAndTakesTheDeal()
    {
        var deal = Position("9C", "AC", Suit.Diamonds, leader: 0, [60, 20], [5, 5]);
        deal.Apply(SantaseAction.Play(C("9C")));
        deal.Apply(SantaseAction.Play(C("AC")));
        Assert.Multiple(() =>
        {
            Assert.That(deal.Points(1), Is.EqualTo(20 + 11 + 10));
            Assert.That(deal.Result!.Winner, Is.EqualTo(1), "the last trick decides, not the totals");
            Assert.That(deal.Result.GamePoints, Is.EqualTo(1), "the other player has 33 or more");
            Assert.That(deal.Result.Reason, Is.EqualTo(SantaseDealEnd.LastTrick));
        });
    }

    [Test]
    public void IllegalActionsAreRefused()
    {
        var deal = NewDeal();
        Assert.Throws<InvalidOperationException>(() => deal.Apply(SantaseAction.Play(C("TS"))), "not this player's card");
        Assert.Throws<InvalidOperationException>(() => deal.Apply(SantaseAction.Marriage(Suit.Hearts)));
        deal.Apply(SantaseAction.Marriage(Suit.Clubs));
        Assert.Throws<InvalidOperationException>(() => deal.Apply(SantaseAction.Play(C("AS"))), "the marriage must be led");
    }

    [Test]
    public void TheObservationShowsOnlyWhatThePlayerMayKnow()
    {
        var view = NewDeal().Observe(1);
        Assert.Multiple(() =>
        {
            Assert.That(view.Hand, Is.EqualTo(CardList("TS KS 9S AH JD QH")));
            Assert.That(view.KnownOpponentCards, Is.Empty);
            Assert.That(view.OpponentCardCount, Is.EqualTo(6));
            Assert.That(view.LegalActions, Is.Empty, "not this player's turn");
            Assert.That(view.UnseenCards(), Has.Count.EqualTo(24 - 6 - 1));
        });
    }

    [Test]
    public void AMatchGoesTo11AndTheLoserOfEachDealDealsNext()
    {
        var random = new Random(3);
        List<Card> Shuffled() => [.. SantaseCards.Deck.OrderBy(_ => random.Next())];
        var match = new SantaseMatch(0, Shuffled());
        var deals = 0;
        while (match.Winner is null)
        {
            if (match.Deal.IsOver)
            {
                var loser = 1 - match.Deal.Result!.Winner;
                match.StartNextDeal(Shuffled());
                Assert.That(match.Deal.Dealer, Is.EqualTo(loser));
                deals++;
            }
            var deal = match.Deal;
            match.Apply(SantaseBot.Decide(deal.Observe(deal.ToAct), BotLevel.Normal, seed: deals));
        }
        Assert.Multiple(() =>
        {
            Assert.That(match.Score[match.Winner.Value], Is.GreaterThanOrEqualTo(11));
            Assert.That(match.Score[1 - match.Winner.Value], Is.LessThan(11));
            Assert.That(match.Score.Sum(), Is.EqualTo(match.History.Sum(result => result.GamePoints)));
            Assert.That(match.History.All(result => result.GamePoints is >= 1 and <= 3));
        });
        Assert.Throws<InvalidOperationException>(() => match.StartNextDeal());
    }

    private sealed class ResultComparer : IEqualityComparer<SantaseDealResult>
    {
        public bool Equals(SantaseDealResult? x, SantaseDealResult? y) =>
            x is not null && y is not null && x.Winner == y.Winner && x.GamePoints == y.GamePoints &&
            x.Reason == y.Reason && x.Points.SequenceEqual(y.Points);

        public int GetHashCode(SantaseDealResult obj) => obj.Winner;
    }
}
