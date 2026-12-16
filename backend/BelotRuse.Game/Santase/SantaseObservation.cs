using BelotRuse.Game.Cards;

namespace BelotRuse.Game.Santase;

/// <summary>
/// One player's view of a deal: their own hand and everything public. Bots decide from this alone,
/// so they never see the opponent's hand or the talon order.
/// </summary>
public sealed record SantaseObservation(
    int Seat,
    IReadOnlyList<Card> Hand,
    Suit Trump,
    Card? TrumpCard,
    int TalonCount,
    int? ClosedBy,
    int Leader,
    Card? LedCard,
    Suit? AnnouncedMarriage,
    IReadOnlyList<Card> PlayedCards,
    IReadOnlyList<Card> KnownOpponentCards,
    int OpponentCardCount,
    IReadOnlyList<int> TrickPoints,
    IReadOnlyList<int> TricksWon,
    IReadOnlyList<int> MarriagePoints,
    IReadOnlyList<SantaseAction> LegalActions)
{
    public int Opponent => 1 - Seat;
    public bool IsStrict => ClosedBy is not null || TalonCount == 0;

    public int Points(int seat) => TrickPoints[seat] + (TricksWon[seat] > 0 ? MarriagePoints[seat] : 0);

    /// <summary>Cards this player has not seen: in the opponent's hand or face down in the talon.</summary>
    public List<Card> UnseenCards()
    {
        var unseen = new List<Card>(SantaseCards.DeckSize);
        foreach (var card in SantaseCards.Deck)
        {
            if (Hand.Contains(card) || PlayedCards.Contains(card) || card == LedCard || card == TrumpCard) continue;
            unseen.Add(card);
        }
        return unseen;
    }
}
