using BelotRoom.Game.Cards;
using BelotRoom.Game.Match;
using BelotRoom.Game.Tricks;
using BelotRuse.Game.Cards;

namespace BelotRoom.Game.Rules;

public static class CardRules
{
    public static Suit? GetTrumpSuit(ContractType contract)
    {
        return contract switch
        {
            ContractType.Clubs => Suit.Clubs,
            ContractType.Diamonds => Suit.Diamonds,
            ContractType.Hearts => Suit.Hearts,
            ContractType.Spades => Suit.Spades,
            ContractType.NoTrump => null,
            ContractType.AllTrump => null,
            _ => throw new ArgumentOutOfRangeException(nameof(contract))
        };
    }

    public static int GetStrength(Card card, ContractType contract)
    {
        var trumpSuit = GetTrumpSuit(contract);
        var isTrump = contract == ContractType.AllTrump ||
                      trumpSuit == card.Suit;

        if (isTrump)
        {
            return card.Rank switch
            {
                Rank.Jack => 8,
                Rank.Nine => 7,
                Rank.Ace => 6,
                Rank.Ten => 5,
                Rank.King => 4,
                Rank.Queen => 3,
                Rank.Eight => 2,
                Rank.Seven => 1,
                _ => throw new ArgumentOutOfRangeException(nameof(card))
            };
        }

        return card.Rank switch
        {
            Rank.Ace => 8,
            Rank.Ten => 7,
            Rank.King => 6,
            Rank.Queen => 5,
            Rank.Jack => 4,
            Rank.Nine => 3,
            Rank.Eight => 2,
            Rank.Seven => 1,
            _ => throw new ArgumentOutOfRangeException(nameof(card))
        };
    }

    public static bool Beats(
        Card candidate,
        Card currentWinningCard,
        Suit leadSuit,
        ContractType contract)
    {
        if (contract is ContractType.NoTrump or ContractType.AllTrump)
        {
            return candidate.Suit == leadSuit &&
                   GetStrength(candidate, contract) >
                   GetStrength(currentWinningCard, contract);
        }

        var trumpSuit = GetTrumpSuit(contract)!.Value;
        var candidateIsTrump = candidate.Suit == trumpSuit;
        var currentIsTrump = currentWinningCard.Suit == trumpSuit;

        if (candidateIsTrump && currentIsTrump)
        {
            return GetStrength(candidate, contract) >
                   GetStrength(currentWinningCard, contract);
        }

        if (candidateIsTrump)
        {
            return true;
        }

        if (currentIsTrump)
        {
            return false;
        }

        if (candidate.Suit != leadSuit)
        {
            return false;
        }

        return GetStrength(candidate, contract) >
               GetStrength(currentWinningCard, contract);
    }

    public static PlayedCard GetWinningPlay(
        Trick trick,
        ContractType contract)
    {
        ArgumentNullException.ThrowIfNull(trick);

        if (trick.Plays.Count == 0)
        {
            throw new InvalidOperationException(
                "Cannot determine the winner of an empty trick.");
        }

        var leadSuit = trick.LeadSuit!.Value;
        var winner = trick.Plays[0];

        foreach (var play in trick.Plays.Skip(1))
        {
            if (Beats(play.Card, winner.Card, leadSuit, contract))
            {
                winner = play;
            }
        }

        return winner;
    }
}