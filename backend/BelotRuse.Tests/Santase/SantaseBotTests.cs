using System.Diagnostics;
using BelotRuse.Game.Bots;
using BelotRuse.Game.Cards;
using BelotRuse.Game.Santase;
using static BelotRuse.Tests.Santase.SantaseTestCards;

namespace BelotRuse.Tests.Santase;

[TestFixture]
public sealed class SantaseBotTests
{
    private static List<Card> ShuffledDeck(Random random) => [.. SantaseCards.Deck.OrderBy(_ => random.Next())];

    [TestCase(BotLevel.Easy, BotLevel.Normal)]
    [TestCase(BotLevel.Normal, BotLevel.Hard)]
    [TestCase(BotLevel.Hard, BotLevel.Easy)]
    public void BotsOnlyMakeLegalMovesAndFinishMatches(BotLevel first, BotLevel second)
    {
        var random = new Random(5);
        var levels = new[] { first, second };
        var match = new SantaseMatch(0, ShuffledDeck(random));
        var moves = 0;
        while (match.Winner is null)
        {
            if (match.Deal.IsOver) match.StartNextDeal(ShuffledDeck(random));
            var seat = match.Deal.ToAct;
            var view = match.Deal.Observe(seat);
            var action = SantaseBot.Decide(view, levels[seat], seed: moves++);
            Assert.That(view.LegalActions, Does.Contain(action));
            match.Apply(action);
        }
        Assert.That(match.Score.Max(), Is.GreaterThanOrEqualTo(SantaseMatch.WinningScore));
    }

    // Two decks that differ only in cards seat 0 can't see: the opponent's hand and the face-down talon.
    [TestCase(BotLevel.Easy)]
    [TestCase(BotLevel.Normal)]
    [TestCase(BotLevel.Hard)]
    public void BotsDecideFromWhatTheyCanSeeOnly(BotLevel level)
    {
        var one = new SantaseDeal(1, Deck("AS 9H JC QC KC 9D", "TS KS 9S AH JD QH", "TD"));
        var other = new SantaseDeal(1, Deck("AS 9H JC QC KC 9D", "AD KH 9S AH JD QH", "TD", "9C TC AC QD KD TS JH KS TH JS QS"));
        Assert.That(one.Hand(1), Is.Not.EqualTo(other.Hand(1)));

        for (var seed = 0; seed < 5; seed++)
            Assert.That(SantaseBot.Decide(one.Observe(0), level, seed), Is.EqualTo(SantaseBot.Decide(other.Observe(0), level, seed)));
    }

    [Test]
    public void BotsDeclare66AsSoonAsTheyCan()
    {
        var deal = Position("AC KS", "9C 9S", Suit.Diamonds, leader: 0, [70, 30], [4, 3]);
        foreach (var level in Enum.GetValues<BotLevel>())
            Assert.That(SantaseBot.Decide(deal.Observe(0), level, seed: 1), Is.EqualTo(SantaseAction.Declare), level.ToString());
    }

    [Test]
    public void NormalAndHardBotsNeverDeclareShortOf66()
    {
        var deal = Position("AC KS", "9C 9S", Suit.Diamonds, leader: 0, [50, 30], [4, 3]);
        foreach (var level in new[] { BotLevel.Normal, BotLevel.Hard })
            Assert.That(SantaseBot.Decide(deal.Observe(0), level, seed: 1), Is.Not.EqualTo(SantaseAction.Declare));
    }

    [Test]
    public void HardFindsTheWinningEndgame()
    {
        // The last trick takes the deal. Leading the trump ace wins this trick but leaves the ten of clubs
        // to lose to the ace; leading the ten gives up this trick and keeps the ace for the last one.
        var deal = Position("AD TC", "KD AC", Suit.Diamonds, leader: 0, [40, 40], [4, 4]);
        Assert.That(SantaseBot.Decide(deal.Observe(0), BotLevel.Hard, seed: 1), Is.EqualTo(SantaseAction.Play(C("TC"))));
    }

    [Test]
    public void DecisionsStayWellInsideTheRoomLock()
    {
        var random = new Random(9);
        var slowest = 0.0;
        for (var game = 0; game < 6; game++)
        {
            var deal = new SantaseDeal(game % 2, ShuffledDeck(random));
            while (!deal.IsOver)
            {
                var watch = Stopwatch.StartNew();
                var action = SantaseBot.Decide(deal.Observe(deal.ToAct), BotLevel.Hard, seed: game);
                slowest = Math.Max(slowest, watch.Elapsed.TotalMilliseconds);
                deal.Apply(action);
            }
        }
        TestContext.Out.WriteLine($"Slowest Hard decision: {slowest:F1} ms");
        Assert.That(slowest, Is.LessThan(250), "a decision runs under the room lock");
    }

    [Test]
    public void HardBeatsNormalAndNormalBeatsEasyOverDuplicateDeals()
    {
        var (hard, normal, _) = Duplicate(BotLevel.Hard, BotLevel.Normal, deals: 60, seed: 21);
        TestContext.Out.WriteLine($"Hard {hard} : Normal {normal}");
        Assert.That(hard, Is.GreaterThan(normal));

        var (normal2, easy, _) = Duplicate(BotLevel.Normal, BotLevel.Easy, deals: 60, seed: 22);
        TestContext.Out.WriteLine($"Normal {normal2} : Easy {easy}");
        Assert.That(normal2, Is.GreaterThan(easy));
    }

    [Test, Explicit("Long measurement; run by hand when tuning the Santase bots.")]
    public void MeasureLevels([Values(400)] int deals)
    {
        foreach (var (strong, weak) in new[] { (BotLevel.Hard, BotLevel.Normal), (BotLevel.Normal, BotLevel.Easy), (BotLevel.Normal, BotLevel.Normal) })
        {
            var watch = Stopwatch.StartNew();
            var (a, b, slowest) = Duplicate(strong, weak, deals, seed: 11);
            TestContext.Out.WriteLine($"{strong} {a} : {weak} {b} game points over {deals} decks ({(a - b) / (double)deals:F2} a deck), slowest {slowest:F1} ms, {watch.Elapsed.TotalSeconds:F0} s");
        }
    }

    // Every deck is played twice with the seats swapped, so the cards cancel out.
    private static (int Strong, int Weak, double SlowestMilliseconds) Duplicate(BotLevel strong, BotLevel weak, int deals, int seed)
    {
        var random = new Random(seed);
        int strongTotal = 0, weakTotal = 0;
        double slowest = 0;
        for (var index = 0; index < deals; index++)
        {
            var deck = ShuffledDeck(random);
            foreach (var strongSeat in new[] { 0, 1 })
            {
                var deal = new SantaseDeal(index % 2, deck);
                var turn = 0;
                while (!deal.IsOver)
                {
                    var seat = deal.ToAct;
                    var watch = Stopwatch.StartNew();
                    var action = SantaseBot.Decide(deal.Observe(seat), seat == strongSeat ? strong : weak, seed: seed * 1000 + index * 50 + turn++);
                    slowest = Math.Max(slowest, watch.Elapsed.TotalMilliseconds);
                    deal.Apply(action);
                }
                var result = deal.Result!;
                if (result.Winner == strongSeat) strongTotal += result.GamePoints;
                else weakTotal += result.GamePoints;
            }
        }
        return (strongTotal, weakTotal, slowest);
    }
}
