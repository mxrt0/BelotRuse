using BelotRuse.Game.Cards;
using System;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Text;

namespace BelotRuse.Game.Cards;

public static class DeckFactory
{
    public static List<Card> CreateDeck()
    {
        var deck = new List<Card>();

        foreach (Suit suit in Enum.GetValues<Suit>())
        {
            foreach (Rank rank in Enum.GetValues<Rank>())
            {
                deck.Add(new Card(suit, rank));
            }
        }

        return deck;
    }

    public static List<Card> CreateShuffledDeck()
    {
        var deck = CreateDeck();

        for (int i = deck.Count - 1; i > 0; i--)
        {
            int j = RandomNumberGenerator.GetInt32(i + 1);

            (deck[i], deck[j]) = (deck[j], deck[i]);
        }

        return deck;
    }
}
