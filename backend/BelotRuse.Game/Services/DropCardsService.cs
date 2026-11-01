
using BelotRoom.Game.Cards;
using BelotRoom.Game.Match;
using BelotRuse.Game.Cards;

namespace BelotRoom.Game.Services;

public sealed class DropCardsService
{
    private static readonly Rank[] TrumpStrength =
    [
        Rank.Jack,
        Rank.Nine,
        Rank.Ace,
        Rank.Ten,
        Rank.King,
        Rank.Queen,
        Rank.Eight,
        Rank.Seven
    ];

    public bool CanDrop(GameState state, PlayerSeat seat)
    {
        ArgumentNullException.ThrowIfNull(state);

        if (state.Phase != GamePhase.Playing)
        {
            return false;
        }

        if (state.CurrentPlayerSeat != seat)
        {
            return false;
        }

        if (state.CurrentTrick is not null &&
            state.CurrentTrick.Plays.Count > 0)
        {
            return false;
        }

        if (state.Contract is null ||
            !Enum.TryParse<Suit>(
                state.Contract.Value.ToString(),
                out var trumpSuit))
        {
            return false;
        }

        var player = state.Players.SingleOrDefault(
            player => player.Seat == seat);

        if (player is null || player.Hand.Count == 0)
        {
            return false;
        }

        if (state.Players.Count != 4 ||
            state.Players.Any(
                other => other.Hand.Count != player.Hand.Count))
        {
            return false;
        }

        var otherCards = state.Players
            .Where(other => other.Seat != seat)
            .SelectMany(other => other.Hand)
            .ToArray();

        return CanProveTrumpSweep(
            player.Hand.ToArray(),
            otherCards,
            trumpSuit);
    }

    public bool CanProveTrumpSweep(
        IReadOnlyCollection<Card> hand,
        IReadOnlyCollection<Card> otherCards,
        Suit trumpSuit)
    {
        if (hand.Count == 0)
        {
            return false;
        }

        if (hand.Any(card => card.Suit != trumpSuit))
        {
            return false;
        }

        var weakestOwnTrump = hand
            .Max(card => Array.IndexOf(
                TrumpStrength,
                card.Rank));

        var otherTrumps = otherCards
            .Where(card => card.Suit == trumpSuit)
            .ToArray();

        if (otherTrumps.Length == 0)
        {
            return true;
        }

        var strongestOtherTrump = otherTrumps
            .Min(card => Array.IndexOf(
                TrumpStrength,
                card.Rank));

        return weakestOwnTrump < strongestOtherTrump;
    }
}
