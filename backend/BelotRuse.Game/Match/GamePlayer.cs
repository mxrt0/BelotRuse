using BelotRoom.Game.Cards;
using BelotRuse.Game.Cards;

namespace BelotRoom.Game.Match;

public sealed class GamePlayer
{
    private readonly List<Card> _hand = new();
    private readonly IReadOnlyList<Card> _handView;

    public Guid Id { get; }
    public string DisplayName { get; }
    public PlayerSeat Seat { get; }
    public IReadOnlyList<Card> Hand => _handView;

    public GamePlayer(Guid id, string displayName, PlayerSeat seat)
    {
        if (id == Guid.Empty)
        {
            throw new ArgumentException(
                "Player ID cannot be empty.", nameof(id));
        }

        if (string.IsNullOrWhiteSpace(displayName))
        {
            throw new ArgumentException(
                "Display name cannot be empty.", nameof(displayName));
        }

        if (!Enum.IsDefined(seat))
        {
            throw new ArgumentOutOfRangeException(nameof(seat));
        }

        Id = id;
        DisplayName = displayName;
        Seat = seat;
        _handView = _hand.AsReadOnly();
    }

    internal void AddCard(Card card)
    {
        _hand.Add(card);
    }

    internal void ClearHand()
    {
        _hand.Clear();
    }

    internal bool RemoveCard(Card card)
    {
        return _hand.Remove(card);
    }
}