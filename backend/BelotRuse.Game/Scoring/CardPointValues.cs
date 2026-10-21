using BelotRoom.Game.Cards;
using BelotRoom.Game.Match;
using BelotRoom.Game.Rules;
using BelotRuse.Game.Cards;

namespace BelotRoom.Game.Scoring;

public static class CardPointValues
{
    public static int GetPoints(Card card, ContractType contract)
    {
        var isTrump =
            contract == ContractType.AllTrump ||
            (
                contract != ContractType.NoTrump &&
                CardRules.GetTrumpSuit(contract) == card.Suit
            );

        if (isTrump)
        {
            return card.Rank switch
            {
                Rank.Jack => 20,
                Rank.Nine => 14,
                Rank.Ace => 11,
                Rank.Ten => 10,
                Rank.King => 4,
                Rank.Queen => 3,
                _ => 0
            };
        }

        return card.Rank switch
        {
            Rank.Ace => 11,
            Rank.Ten => 10,
            Rank.King => 4,
            Rank.Queen => 3,
            Rank.Jack => 2,
            _ => 0
        };
    }
}