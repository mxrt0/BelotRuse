namespace BelotRuse.Game.Poker;

public sealed record PokerCard(int Rank, int Suit);

public sealed record PokerHandValue(long Score, string Name)
{
    public IReadOnlyList<PokerCard> Cards { get; init; } = [];
    public IReadOnlyList<PokerCard> CombinationCards { get; init; } = [];
}

public static class PokerHandEvaluator
{
    private static readonly string[] Names =
        ["High card", "Pair", "Two pair", "Three of a kind", "Straight", "Flush", "Full house", "Four of a kind", "Straight flush"];

    public static PokerHandValue Evaluate(IReadOnlyList<PokerCard> cards)
    {
        if (cards.Count is < 5 or > 7 || cards.Distinct().Count() != cards.Count ||
            cards.Any(card => card.Rank is < 2 or > 14 || card.Suit is < 0 or > 3))
            throw new ArgumentException("Expected five to seven distinct poker cards.", nameof(cards));

        PokerHandValue best = new(-1, "");
        for (var a = 0; a < cards.Count - 4; a++)
        for (var b = a + 1; b < cards.Count - 3; b++)
        for (var c = b + 1; c < cards.Count - 2; c++)
        for (var d = c + 1; d < cards.Count - 1; d++)
        for (var e = d + 1; e < cards.Count; e++)
        {
            var value = EvaluateFive([cards[a], cards[b], cards[c], cards[d], cards[e]]);
            if (value.Score > best.Score) best = value;
        }
        return best;
    }

    private static PokerHandValue EvaluateFive(PokerCard[] cards)
    {
        var ranks = cards.Select(card => card.Rank).OrderDescending().ToArray();
        var groups = ranks.GroupBy(rank => rank).OrderByDescending(group => group.Count())
            .ThenByDescending(group => group.Key).ToArray();
        var flush = cards.All(card => card.Suit == cards[0].Suit);
        var straight = ranks.Distinct().Count() == 5 && ranks[0] - ranks[4] == 4 ? ranks[0]
            : ranks.SequenceEqual([14, 5, 4, 3, 2]) ? 5 : 0;
        var category = 0;
        int[] kickers = ranks;
        if (flush && straight > 0) { category = 8; kickers = [straight]; }
        else if (groups[0].Count() == 4) { category = 7; kickers = groups.Select(group => group.Key).ToArray(); }
        else if (groups[0].Count() == 3 && groups[1].Count() == 2) { category = 6; kickers = groups.Select(group => group.Key).ToArray(); }
        else if (flush) category = 5;
        else if (straight > 0) { category = 4; kickers = [straight]; }
        else if (groups[0].Count() == 3) { category = 3; kickers = groups.Select(group => group.Key).ToArray(); }
        else if (groups[0].Count() == 2)
        {
            category = groups[1].Count() == 2 ? 2 : 1;
            kickers = groups.Select(group => group.Key).ToArray();
        }
        long score = category;
        for (var index = 0; index < 5; index++) score = score * 15 + (index < kickers.Length ? kickers[index] : 0);
        var combination = category switch
        {
            0 => cards.Where(card => card.Rank == ranks[0]),
            1 or 2 => cards.Where(card => groups.Any(group => group.Count() == 2 && group.Key == card.Rank)),
            3 => cards.Where(card => card.Rank == groups[0].Key),
            7 => cards.Where(card => card.Rank == groups[0].Key),
            _ => cards.AsEnumerable()
        };
        // An ace-high straight flush is a royal flush: same rank, its own name.
        var name = category == 8 && straight == 14 ? "Royal flush" : Names[category];
        return new PokerHandValue(score, name) { Cards = cards, CombinationCards = combination.ToArray() };
    }
}
