using BelotRuse.Game.Cards;

namespace BelotRuse.Game.Santase;

public enum SantaseActionKind
{
    /// <summary>Lead or follow with a card.</summary>
    Play,
    /// <summary>Announce a king and queen of one suit (20, or 40 in trumps); the king or queen is led next.</summary>
    Marriage,
    /// <summary>Swap the 9 of trumps for the face-up trump.</summary>
    SwapNine,
    /// <summary>Close the talon: no more drawing, strict play from now on.</summary>
    Close,
    /// <summary>Declare 66 and end the deal.</summary>
    Declare
}

public sealed record SantaseAction(SantaseActionKind Kind, Card? Card = null, Suit? Suit = null)
{
    public static SantaseAction Play(Card card) => new(SantaseActionKind.Play, card);
    public static SantaseAction Marriage(Suit suit) => new(SantaseActionKind.Marriage, Suit: suit);
    public static readonly SantaseAction SwapNine = new(SantaseActionKind.SwapNine);
    public static readonly SantaseAction Close = new(SantaseActionKind.Close);
    public static readonly SantaseAction Declare = new(SantaseActionKind.Declare);
}

public sealed record SantaseMarriage(int Seat, Suit Suit, int Points);

public sealed record SantaseTrick(int Leader, Card Lead, Card Follow, int Winner);

public enum SantaseDealEnd
{
    /// <summary>A correct declaration of 66.</summary>
    Declared,
    /// <summary>A declaration under 66: the other player scores 3.</summary>
    WrongDeclaration,
    /// <summary>Cards ran out after a closing: the closer scores if they reached 66, otherwise the other player scores 3.</summary>
    ClosedOut,
    /// <summary>Cards ran out without a closing or a declaration: the winner of the last trick takes the deal.</summary>
    LastTrick
}

/// <summary>How a deal ended: who took it, for how many game points (1 to 3), and both players' final points.</summary>
public sealed record SantaseDealResult(int Winner, int GamePoints, SantaseDealEnd Reason, IReadOnlyList<int> Points);
