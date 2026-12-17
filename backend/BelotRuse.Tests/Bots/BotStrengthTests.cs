using System.Diagnostics;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Bots;
using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;

namespace BelotRuse.Tests.Bots;

// Duplicate matches: every deck is played twice with the teams' levels swapped, so the cards cancel out
// and only the bots' decisions decide the difference.
public sealed class BotStrengthTests
{
    // No time limit: Hard always samples its full set of layouts, so the result depends only on the seed and not on
    // how busy the machine is. The slowest decision is still printed, to watch the real cost.
    private readonly BeloteBot _bot = new() { HardTimeLimitMilliseconds = null };
    private readonly DealService _deals = new();
    private readonly AnnouncementService _announcements = new();
    private readonly PlayRules _rules = new();

    internal sealed record Result(int NorthSouth, int WestEast, double SlowestMilliseconds);

    [Test]
    public void HardBotsOutscoreNormalBotsOverDuplicateDeals()
    {
        var (hard, normal, slowest) = Duplicate(BotLevel.Hard, BotLevel.Normal, deals: 100, seed: 7);
        TestContext.Out.WriteLine($"Hard {hard} : Normal {normal}, slowest Hard decision {slowest:F1} ms");
        Assert.That(hard, Is.GreaterThan(normal));
    }

    [Test, Explicit("Long measurement; run by hand when tuning the bots.")]
    public void MeasureLevels([Values(200)] int deals)
    {
        foreach (var (strong, weak) in new[] { (BotLevel.Hard, BotLevel.Normal), (BotLevel.Normal, BotLevel.Easy), (BotLevel.Normal, BotLevel.Normal) })
        {
            var watch = Stopwatch.StartNew();
            var (a, b, slowest) = Duplicate(strong, weak, deals, seed: 11);
            TestContext.Out.WriteLine($"{strong} {a} : {weak} {b} over {deals} decks ({(a - b) / (double)deals:F2} a deck), slowest {slowest:F1} ms, {watch.Elapsed.TotalSeconds:F0} s");
        }
    }

    internal (int Strong, int Weak, double SlowestMilliseconds) Duplicate(BotLevel strong, BotLevel weak, int deals, int seed)
    {
        var random = new Random(seed);
        int strongTotal = 0, weakTotal = 0;
        double slowest = 0;
        for (var deal = 0; deal < deals; deal++)
        {
            var deck = Enum.GetValues<Suit>().SelectMany(suit => Enum.GetValues<Rank>().Select(rank => new Card(suit, rank)))
                .OrderBy(_ => random.Next()).ToArray();
            var dealer = (PlayerSeat)(deal % 4);
            var first = PlayDeal(deck, dealer, strong, weak, seed + deal);
            var second = PlayDeal(deck, dealer, weak, strong, seed + deal);
            strongTotal += first.NorthSouth + second.WestEast;
            weakTotal += first.WestEast + second.NorthSouth;
            slowest = Math.Max(slowest, Math.Max(first.SlowestMilliseconds, second.SlowestMilliseconds));
        }
        return (strongTotal, weakTotal, slowest);
    }

    internal Result PlayDeal(Card[] deck, PlayerSeat dealer, BotLevel northSouth, BotLevel westEast, int seed)
    {
        var scoring = new ScoringService(new RuseScoringRules(), _announcements);
        var bidding = new BiddingService(_deals);
        var tricks = new TrickService(_rules, _announcements);
        var players = Enum.GetValues<PlayerSeat>().Select(seat => new GamePlayer(Guid.NewGuid(), seat.ToString(), seat)).ToArray();
        var state = _deals.CreateInitialDeal(players, dealer, deck);
        BotLevel Level(PlayerSeat seat) => seat.GetTeam() == TeamId.NorthSouth ? northSouth : westEast;
        double slowest = 0;
        var step = 0;
        T Timed<T>(PlayerSeat seat, Func<T> decide)
        {
            var watch = Stopwatch.StartNew();
            var value = decide();
            if (Level(seat) == BotLevel.Hard) slowest = Math.Max(slowest, watch.Elapsed.TotalMilliseconds);
            return value;
        }

        while (state.Phase == GamePhase.Bidding)
        {
            var seat = state.CurrentPlayerSeat;
            var available = bidding.GetAvailableBids(state, seat);
            var bid = Timed(seat, () => _bot.ChooseBid(state.GetPlayer(seat).Hand, seat, state.HighestBid, state.HighestBidderSeat,
                available.Actions, available.Contracts, Level(seat)));
            if (bidding.SubmitAction(state, seat, bid).Outcome == BiddingOutcome.RedealRequired) return new Result(0, 0, slowest);
        }
        while (state.Phase == GamePhase.Playing)
        {
            var seat = state.CurrentPlayerSeat;
            var legal = _rules.GetLegalCards(state, seat);
            var view = new BotObservation(seat, state.GetPlayer(seat).Hand.ToArray(),
                state.Players.ToDictionary(player => player.Seat, player => player.Hand.Count),
                state.Contract!.Value, state.ContractOwnerSeat!.Value, state.CurrentTrick, state.CompletedTricks, state.AnnouncementClaims);
            var card = Timed(seat, () => _bot.ChooseCard(view, legal, seed + step++, Level(seat)));
            Assert.That(legal, Does.Contain(card));
            var claims = _bot.ChooseAnnouncements(_announcements.GetAvailableAnnouncements(state, seat));
            tricks.PlayCard(state, seat, card, _announcements.CanDeclareBelote(state, seat, card), claims);
        }
        var score = scoring.Score(state);
        return new Result(score.NorthSouthDelta, score.WestEastDelta, slowest);
    }
}
