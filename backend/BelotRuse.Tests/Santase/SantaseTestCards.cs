using BelotRuse.Game.Cards;
using BelotRuse.Game.Santase;

namespace BelotRuse.Tests.Santase;

/// <summary>Short card names for tests: rank 9 J Q K T A, then suit C D H S ("TH" is the ten of hearts).</summary>
internal static class SantaseTestCards
{
    public static Card C(string name)
    {
        var rank = name[0] switch
        {
            '9' => Rank.Nine, 'J' => Rank.Jack, 'Q' => Rank.Queen, 'K' => Rank.King, 'T' => Rank.Ten, 'A' => Rank.Ace,
            _ => throw new ArgumentException(name)
        };
        var suit = name[1] switch
        {
            'C' => Suit.Clubs, 'D' => Suit.Diamonds, 'H' => Suit.Hearts, 'S' => Suit.Spades,
            _ => throw new ArgumentException(name)
        };
        return new Card(suit, rank);
    }

    public static List<Card> CardList(string names) =>
        [.. names.Split(' ', StringSplitOptions.RemoveEmptyEntries).Select(C)];

    /// <summary>
    /// A deck that deals <paramref name="first"/> to the non-dealer and <paramref name="second"/> to the dealer,
    /// turns up <paramref name="trump"/>, and leaves the rest in the talon (in <paramref name="talon"/>'s order if given).
    /// </summary>
    public static List<Card> Deck(string first, string second, string trump, string? talon = null)
    {
        var a = CardList(first);
        var b = CardList(second);
        var up = C(trump);
        var rest = talon is null
            ? SantaseCards.Deck.Except(a).Except(b).Where(card => card != up).ToList()
            : CardList(talon);
        return [.. a.Take(3), .. b.Take(3), up, .. a.Skip(3), .. b.Skip(3), .. rest];
    }

    /// <summary>
    /// A deal in any position: seat 0 holds <paramref name="mine"/>, seat 1 <paramref name="theirs"/>.
    /// Built through the bots' sampling path, so points and tricks can be set directly.
    /// </summary>
    public static SantaseDeal Position(string mine, string theirs, Suit trump, int leader,
        int[] trickPoints, int[] tricksWon, int[]? marriagePoints = null, int? closedBy = null,
        string? trumpCard = null, string hiddenTalon = "", Card? led = null)
    {
        var view = new SantaseObservation(0, CardList(mine), trump, trumpCard is null ? null : C(trumpCard),
            CardList(hiddenTalon).Count + (trumpCard is null ? 0 : 1), closedBy, leader, led, null, [], [], CardList(theirs).Count,
            trickPoints, tricksWon, marriagePoints ?? [0, 0], []);
        return SantaseDeal.Sample(view, CardList(theirs), CardList(hiddenTalon));
    }
}
