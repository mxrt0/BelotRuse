using BelotRoom.Game.Cards;
using BelotRuse.Game.Cards;

namespace BelotRoom.Game.Match;

public sealed class GameState
{
    private readonly List<GamePlayer> _players;
    private readonly IReadOnlyList<GamePlayer> _playersView;
    private readonly Queue<Card> _undealtCards;

    public Guid Id { get; } = Guid.NewGuid();

    public IReadOnlyList<GamePlayer> Players => _playersView;

    public PlayerSeat DealerSeat { get; }

    public PlayerSeat CurrentPlayerSeat { get; internal set; }

    public GamePhase Phase { get; internal set; }

    public ContractType? HighestBid { get; internal set; }

    public PlayerSeat? HighestBidderSeat { get; internal set; }

    public ContractType? Contract { get; internal set; }

    public PlayerSeat? ContractOwnerSeat { get; internal set; }

    public int ContractMultiplier { get; internal set; } = 1;

    public int ConsecutivePasses { get; internal set; }

    public int UndealtCardCount => _undealtCards.Count;

    internal GameState(
        IEnumerable<GamePlayer> players,
        PlayerSeat dealerSeat,
        IEnumerable<Card> shuffledDeck)
    {
        _players = players
            .OrderBy(player => player.Seat)
            .ToList();

        _playersView = _players.AsReadOnly();
        _undealtCards = new Queue<Card>(shuffledDeck);

        DealerSeat = dealerSeat;
        CurrentPlayerSeat = dealerSeat.NextCounterClockwise();
        Phase = GamePhase.Dealing;
    }

    public GamePlayer GetPlayer(PlayerSeat seat)
    {
        return _players.Single(player => player.Seat == seat);
    }

    internal Card DrawNextCard()
    {
        if (_undealtCards.Count == 0)
        {
            throw new InvalidOperationException(
                "There are no cards left to deal.");
        }

        return _undealtCards.Dequeue();
    }

    internal void DiscardDeal()
    {
        foreach (var player in _players)
        {
            player.ClearHand();
        }

        _undealtCards.Clear();
    }
}