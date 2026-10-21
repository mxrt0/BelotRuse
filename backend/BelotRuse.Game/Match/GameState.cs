using BelotRoom.Game.Cards;
using BelotRoom.Game.Tricks;
using BelotRuse.Game.Cards;
using BelotRoom.Game.Announcements;

namespace BelotRoom.Game.Match;

public sealed class GameState
{
    private readonly List<GamePlayer> _players;
    private readonly IReadOnlyList<GamePlayer> _playersView;
    private readonly Queue<Card> _undealtCards;
    private readonly List<Trick> _completedTricks = new();
    private readonly IReadOnlyList<Trick> _completedTricksView;
    private readonly List<AnnouncementClaim> _announcementClaims = [];
    private readonly List<BeloteDeclaration> _beloteDeclarations = [];

    internal IReadOnlyList<AnnouncementClaim> AnnouncementClaims =>
        _announcementClaims.AsReadOnly();

    internal IReadOnlyList<BeloteDeclaration> BeloteDeclarations =>
        _beloteDeclarations.AsReadOnly();

    public Guid Id { get; } = Guid.NewGuid();

    public IReadOnlyList<GamePlayer> Players => _playersView;

    public PlayerSeat DealerSeat { get; }

    public PlayerSeat CurrentPlayerSeat { get; internal set; }

    public GamePhase Phase { get; internal set; }

    public ContractType? HighestBid { get; internal set; }

    public PlayerSeat? HighestBidderSeat { get; internal set; }

    public ContractType? Contract { get; internal set; }

    public PlayerSeat? ContractOwnerSeat { get; internal set; }

    public Trick? CurrentTrick { get; internal set; }

    public IReadOnlyList<Trick> CompletedTricks => _completedTricksView;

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
        _completedTricksView = _completedTricks.AsReadOnly();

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
        _announcementClaims.Clear();
        _beloteDeclarations.Clear();
    }

    internal void ArchiveCurrentTrick(Trick trick)
    {
        if (!ReferenceEquals(CurrentTrick, trick))
        {
            throw new InvalidOperationException(
                "The trick is not the current trick.");
        }

        if (!trick.IsComplete)
        {
            throw new InvalidOperationException(
                "An incomplete trick cannot be archived.");
        }

        _completedTricks.Add(trick);
        CurrentTrick = null;
    }

    internal void RecordAnnouncement(AnnouncementClaim claim)
    {
        _announcementClaims.Add(claim);
    }

    internal void RecordBeloteDeclaration(BeloteDeclaration declaration)
    {
        _beloteDeclarations.Add(declaration);
    }
}