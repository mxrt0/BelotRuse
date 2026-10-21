using BelotRoom.Game.Cards;
using BelotRoom.Game.Match;
using BelotRoom.Game.Tricks;
using BelotRuse.Game.Cards;

namespace BelotRoom.Game.Rules;

public sealed class PlayRules
{
    public IReadOnlyList<Card> GetLegalCards(
        GameState state,
        PlayerSeat actingSeat)
    {
        ArgumentNullException.ThrowIfNull(state);

        if (state.Phase != GamePhase.Playing)
        {
            throw new InvalidOperationException(
                "The game is not in the playing phase.");
        }

        if (state.CurrentPlayerSeat != actingSeat)
        {
            throw new InvalidOperationException(
                "It is not this player's turn.");
        }

        var contract = state.Contract
            ?? throw new InvalidOperationException(
                "No contract has been selected.");

        var hand = state.GetPlayer(actingSeat).Hand;

        if (hand.Count == 0)
        {
            throw new InvalidOperationException(
                "The player has no cards left.");
        }

        var trick = state.CurrentTrick;

        if (trick is null || trick.Plays.Count == 0)
        {
            return hand.ToArray();
        }

        var leadSuit = trick.LeadSuit!.Value;

        var cardsOfLedSuit = hand
            .Where(card => card.Suit == leadSuit)
            .ToArray();

        if (cardsOfLedSuit.Length > 0)
        {
            return GetLegalFollowingCards(
                cardsOfLedSuit,
                actingSeat,
                trick,
                leadSuit,
                contract);
        }

        return GetLegalDiscardCards(
            hand,
            actingSeat,
            trick,
            leadSuit,
            contract);
    }

    private static IReadOnlyList<Card> GetLegalFollowingCards(
        Card[] cardsOfLedSuit,
        PlayerSeat actingSeat,
        Trick trick,
        Suit leadSuit,
        ContractType contract)
    {
        var mustOvertakeInSuit =
            contract == ContractType.AllTrump;

        var trumpSuit = CardRules.GetTrumpSuit(contract);

        if (contract != ContractType.AllTrump &&
            trumpSuit == leadSuit)
        {
            var currentWinner =
                CardRules.GetWinningPlay(trick, contract);

            mustOvertakeInSuit =
                !AreTeammates(actingSeat, currentWinner.Seat);
        }

        if (!mustOvertakeInSuit)
        {
            return cardsOfLedSuit;
        }

        var winningPlay = CardRules.GetWinningPlay(trick, contract);

        var higherCards = cardsOfLedSuit
            .Where(card => CardRules.Beats(
                card,
                winningPlay.Card,
                leadSuit,
                contract))
            .ToArray();

        return higherCards.Length > 0
            ? higherCards
            : cardsOfLedSuit;
    }

    private static IReadOnlyList<Card> GetLegalDiscardCards(
        IReadOnlyList<Card> hand,
        PlayerSeat actingSeat,
        Trick trick,
        Suit leadSuit,
        ContractType contract)
    {
        var trumpSuit = CardRules.GetTrumpSuit(contract);

        if (trumpSuit is null)
        {
            return hand.ToArray();
        }

        var currentWinner =
            CardRules.GetWinningPlay(trick, contract);

        if (AreTeammates(actingSeat, currentWinner.Seat))
        {
            return hand.ToArray();
        }

        var trumpCards = hand
            .Where(card => card.Suit == trumpSuit.Value)
            .ToArray();

        if (trumpCards.Length == 0)
        {
            return hand.ToArray();
        }

        if (currentWinner.Card.Suit != trumpSuit.Value)
        {
            return trumpCards;
        }

        var higherTrumps = trumpCards
            .Where(card => CardRules.Beats(
                card,
                currentWinner.Card,
                leadSuit,
                contract))
            .ToArray();

        return higherTrumps.Length > 0
            ? higherTrumps
            : hand.ToArray();
    }

    private static bool AreTeammates(
        PlayerSeat first,
        PlayerSeat second)
    {
        return first == second ||
               first.GetPartner() == second;
    }
}