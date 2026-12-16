using System.Security.Cryptography;
using BelotRuse.Game.Cards;

namespace BelotRuse.Game.Santase;

/// <summary>The 24-card Santase deck (9 to ace) and its card values. Reuses the Belote <see cref="Card"/> type.</summary>
public static class SantaseCards
{
    public static readonly IReadOnlyList<Rank> Ranks = [Rank.Nine, Rank.Jack, Rank.Queen, Rank.King, Rank.Ten, Rank.Ace];

    public const int DeckSize = 24;

    public static IReadOnlyList<Card> Deck { get; } =
        Enum.GetValues<Suit>().SelectMany(suit => Ranks.Select(rank => new Card(suit, rank))).ToArray();

    /// <summary>A 11, 10 10, K 4, Q 3, J 2, 9 0.</summary>
    public static int Points(Card card) => Points(card.Rank);

    public static int Points(Rank rank) => rank switch
    {
        Rank.Ace => 11,
        Rank.Ten => 10,
        Rank.King => 4,
        Rank.Queen => 3,
        Rank.Jack => 2,
        _ => 0
    };

    /// <summary>Trick order within a suit: A > 10 > K > Q > J > 9.</summary>
    public static int Strength(Rank rank) => rank switch
    {
        Rank.Ace => 5,
        Rank.Ten => 4,
        Rank.King => 3,
        Rank.Queen => 2,
        Rank.Jack => 1,
        _ => 0
    };

    public static bool IsSantaseCard(Card card) => card.Rank is not (Rank.Seven or Rank.Eight);

    /// <summary>Whether the second card of a trick takes the lead card.</summary>
    public static bool Beats(Card follow, Card lead, Suit trump) =>
        follow.Suit == lead.Suit ? Strength(follow.Rank) > Strength(lead.Rank) : follow.Suit == trump;

    public static List<Card> Shuffled()
    {
        var deck = Deck.ToArray();
        RandomNumberGenerator.Shuffle(deck.AsSpan());
        return [.. deck];
    }
}
