using BelotRuse.Game.Bots;
using BelotRuse.Game.Cards;

namespace BelotRuse.Game.Santase;

/// <summary>
/// Santase bots. They decide from a <see cref="SantaseObservation"/> only, so they never see the opponent's hand or the talon.
/// Easy plays at random; Normal plays by rules of thumb; Hard samples the hidden cards and plays each choice forward,
/// searching exactly once play is strict.
/// </summary>
public static class SantaseBot
{
    private const int HardSamples = 28;
    private const int HardSearchNodes = 400_000;

    public static SantaseAction Decide(SantaseObservation view, BotLevel level, int? seed = null)
    {
        ArgumentNullException.ThrowIfNull(view);
        if (view.LegalActions.Count == 0) throw new InvalidOperationException("It is not this player's turn.");
        if (view.LegalActions.Count == 1) return view.LegalActions[0];
        var random = new Random(seed ?? Random.Shared.Next());
        return level switch
        {
            BotLevel.Easy => Easy(view, random),
            BotLevel.Hard => Hard(view, random),
            _ => Normal(view)
        };
    }

    private static bool Has(SantaseObservation view, SantaseAction action) => view.LegalActions.Contains(action);

    private static List<Card> Plays(SantaseObservation view) =>
        [.. view.LegalActions.Where(action => action.Kind == SantaseActionKind.Play).Select(action => action.Card!)];

    private static bool IsMarriageCard(IReadOnlyList<Card> hand, Card card) =>
        card.Rank is Rank.King or Rank.Queen &&
        hand.Contains(new Card(card.Suit, card.Rank == Rank.King ? Rank.Queen : Rank.King));

    // ---------- Easy ----------

    private static SantaseAction Easy(SantaseObservation view, Random random)
    {
        if (Has(view, SantaseAction.Declare) && view.Points(view.Seat) >= SantaseDeal.Target) return SantaseAction.Declare;
        var marriage = view.LegalActions.FirstOrDefault(action => action.Kind == SantaseActionKind.Marriage);
        if (marriage is not null && random.Next(2) == 0) return marriage;
        var plays = Plays(view);
        return SantaseAction.Play(plays[random.Next(plays.Count)]);
    }

    // ---------- Normal ----------

    internal static SantaseAction Normal(SantaseObservation view)
    {
        var legal = view.LegalActions;
        if (legal.Count == 1) return legal[0];
        if (Has(view, SantaseAction.Declare) && view.Points(view.Seat) >= SantaseDeal.Target) return SantaseAction.Declare;
        if (view.LedCard is not null) return SantaseAction.Play(ChooseFollow(view));

        if (view.AnnouncedMarriage is not null)
        {
            var pair = Plays(view);
            return SantaseAction.Play(pair.FirstOrDefault(card => card.Rank == (view.IsStrict ? Rank.King : Rank.Queen)) ?? pair[0]);
        }
        if (Has(view, SantaseAction.SwapNine)) return SantaseAction.SwapNine;
        var marriages = legal.Where(action => action.Kind == SantaseActionKind.Marriage).ToList();
        if (marriages.Count > 0) return marriages.FirstOrDefault(action => action.Suit == view.Trump) ?? marriages[0];
        if (Has(view, SantaseAction.Close) && ShouldClose(view)) return SantaseAction.Close;
        return SantaseAction.Play(ChooseLead(view));
    }

    /// <summary>Whether no unseen card of the same suit can beat this one.</summary>
    private static bool IsBoss(Card card, List<Card> unseen) =>
        !unseen.Any(other => other.Suit == card.Suit && SantaseCards.Strength(other.Rank) > SantaseCards.Strength(card.Rank));

    // Close when the points in hand plus the tricks the bot is sure to take would reach 66.
    private static bool ShouldClose(SantaseObservation view)
    {
        var unseen = view.UnseenCards();
        double sure = 0;
        var bossTrumps = 0;
        foreach (var card in view.Hand.Where(card => card.Suit == view.Trump).OrderByDescending(card => SantaseCards.Strength(card.Rank)))
        {
            var higherUnseen = unseen.Count(other => other.Suit == view.Trump && SantaseCards.Strength(other.Rank) > SantaseCards.Strength(card.Rank));
            if (higherUnseen > bossTrumps) break;
            bossTrumps++;
            sure += SantaseCards.Points(card) + 4;
        }
        if (bossTrumps == 0) return false;
        foreach (var card in view.Hand.Where(card => card.Suit != view.Trump && IsBoss(card, unseen)))
            sure += (SantaseCards.Points(card) + 3) * .6;
        var points = view.TrickPoints[view.Seat] + view.MarriagePoints[view.Seat];
        return points + sure >= SantaseDeal.Target;
    }

    private static Card ChooseLead(SantaseObservation view)
    {
        var hand = Plays(view);
        if (view.IsStrict)
        {
            var unseen = view.UnseenCards();
            var unseenTrumps = unseen.Count(card => card.Suit == view.Trump);
            var topTrump = hand.Where(card => card.Suit == view.Trump).MaxBy(card => SantaseCards.Strength(card.Rank));
            if (unseenTrumps > 0 && topTrump is not null && IsBoss(topTrump, unseen)) return topTrump;
            var boss = hand.Where(card => card.Suit != view.Trump && IsBoss(card, unseen)
                    && (unseenTrumps == 0 || unseen.Any(other => other.Suit == card.Suit)))
                .MaxBy(card => SantaseCards.Points(card));
            if (boss is not null) return boss;
        }
        return hand.MinBy(card => LeadCost(view, card))!;
    }

    private static double LeadCost(SantaseObservation view, Card card) =>
        SantaseCards.Points(card)
        + (card.Suit == view.Trump ? 30 : 0)
        + (IsMarriageCard(view.Hand, card) ? 25 : 0)
        - view.Hand.Count(other => other.Suit == card.Suit) * .5;

    private static double DiscardCost(SantaseObservation view, Card card) =>
        SantaseCards.Points(card)
        + (card.Suit == view.Trump ? 20 + SantaseCards.Strength(card.Rank) : 0)
        + (IsMarriageCard(view.Hand, card) ? 15 : 0);

    private static Card ChooseFollow(SantaseObservation view)
    {
        var led = view.LedCard!;
        var plays = Plays(view);
        var winners = plays.Where(card => SantaseCards.Beats(card, led, view.Trump)).ToList();
        var me = view.Seat;
        var banked = view.TrickPoints[me] + view.MarriagePoints[me];

        // Take the trick if that reaches 66.
        var reaching = winners.Where(card => banked + SantaseCards.Points(led) + SantaseCards.Points(card) >= SantaseDeal.Target).ToList();
        if (reaching.Count > 0) return reaching.MinBy(card => DiscardCost(view, card))!;

        if (view.IsStrict)
        {
            if (winners.Count > 0) return winners.MinBy(card => DiscardCost(view, card))!;
            return plays.MinBy(card => DiscardCost(view, card))!;
        }

        var sameSuit = winners.Where(card => card.Suit == led.Suit && !IsMarriageCard(view.Hand, card)).ToList();
        if (led.Suit != view.Trump && sameSuit.Count > 0) return sameSuit.MinBy(card => SantaseCards.Strength(card.Rank))!;
        if (SantaseCards.Points(led) >= 10 && winners.Count > 0)
        {
            var cheap = winners.Where(card => !IsMarriageCard(view.Hand, card)).ToList();
            return (cheap.Count > 0 ? cheap : winners).MinBy(card => SantaseCards.Strength(card.Rank))!;
        }
        return plays.MinBy(card => DiscardCost(view, card))!;
    }

    // ---------- Hard ----------

    private static SantaseAction Hard(SantaseObservation view, Random random)
    {
        var me = view.Seat;
        if (Has(view, SantaseAction.Declare) && view.Points(me) >= SantaseDeal.Target) return SantaseAction.Declare;
        if (Has(view, SantaseAction.SwapNine)) return SantaseAction.SwapNine;

        // Announcing a marriage is always worth it, so its king and queen are only played after announcing.
        var leadingFree = view.LedCard is null && view.AnnouncedMarriage is null;
        var candidates = view.LegalActions.Where(action => action.Kind switch
        {
            SantaseActionKind.Declare => false,
            SantaseActionKind.Play => !(leadingFree && IsMarriageCard(view.Hand, action.Card!)),
            _ => true
        }).ToList();
        if (candidates.Count == 0) return Normal(view);
        if (candidates.Count == 1) return candidates[0];

        var preferred = Normal(view);
        var totals = new double[candidates.Count];
        var budget = HardSearchNodes;
        var known = view.KnownOpponentCards;
        var pool = view.UnseenCards().Where(card => !known.Contains(card)).ToList();
        var fromPool = view.OpponentCardCount - known.Count;
        // With the talon gone the opponent holds exactly the unseen cards: one exact search settles it.
        var samples = view.TalonCount == 0 ? 1 : HardSamples;

        for (var sample = 0; sample < samples; sample++)
        {
            Shuffle(pool, random);
            var opponentHand = known.Concat(pool.Take(fromPool)).ToList();
            var hiddenTalon = pool.Skip(fromPool).ToList();
            for (var index = 0; index < candidates.Count; index++)
            {
                var deal = SantaseDeal.Sample(view, opponentHand, hiddenTalon);
                deal.ApplyLegal(candidates[index]);
                totals[index] += Value(deal, me, ref budget);
            }
        }

        var best = 0;
        for (var index = 1; index < candidates.Count; index++)
        {
            var score = totals[index] + (candidates[index] == preferred ? 1e-6 : 0);
            var bestScore = totals[best] + (candidates[best] == preferred ? 1e-6 : 0);
            if (score > bestScore) best = index;
        }
        return candidates[best];
    }

    private static void Shuffle(List<Card> cards, Random random)
    {
        for (var index = cards.Count - 1; index > 0; index--)
        {
            var swap = random.Next(index + 1);
            (cards[index], cards[swap]) = (cards[swap], cards[index]);
        }
    }

    // A deal played forward: an exact search once play is strict, otherwise both sides play as Normal.
    private static double Value(SantaseDeal deal, int me, ref int budget)
    {
        while (!deal.IsOver)
        {
            if (deal.IsStrict && budget > 0)
            {
                var searched = SantaseSearch.Evaluate(deal, me, ref budget);
                if (searched is { } exact) return exact;
            }
            deal.ApplyLegal(Normal(deal.Observe(deal.ToAct)));
        }
        return SantaseSearch.Outcome(deal.Result!, me);
    }
}
