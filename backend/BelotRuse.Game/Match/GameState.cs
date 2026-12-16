using BelotRuse.Game.Cards;
using BelotRuse.Game.Tricks;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Scoring;

namespace BelotRuse.Game.Match;

public sealed class GameState
{
    private readonly List<GamePlayer> _players;
    private readonly IReadOnlyList<GamePlayer> _playersView;
    private readonly Queue<Card> _undealtCards;
    private readonly List<Trick> _completedTricks = new();
    private readonly IReadOnlyList<Trick> _completedTricksView;
    private readonly List<AnnouncementClaim> _announcementClaims = [];
    private readonly List<BeloteDeclaration> _beloteDeclarations = [];
    private readonly Dictionary<PlayerSeat, BidAction> _lastBidActions = [];

    public IReadOnlyDictionary<PlayerSeat, BidAction> LastBidActions =>
        new System.Collections.ObjectModel.ReadOnlyDictionary<PlayerSeat, BidAction>(_lastBidActions);

    internal void RecordBidAction(PlayerSeat seat, BidAction action) =>
        _lastBidActions[seat] = action;

    public IReadOnlyList<AnnouncementClaim> AnnouncementClaims =>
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
    public PlayerSeat? ContraSeat { get; internal set; }
    public PlayerSeat? RecontraSeat { get; internal set; }

    public int ConsecutivePasses { get; internal set; }

    public int UndealtCardCount => _undealtCards.Count;

    /// <summary>The table's rule set; decides whether four aces count in No Trump.</summary>
    public BeloteRuleSet RuleSet { get; internal set; }

    /// <summary>The table's house rules; announcements read whether four aces count in No Trump from here.</summary>
    /// <remarks>Unless set, the rule set's own defaults.</remarks>
    public HouseRules HouseRules
    {
        get => _houseRules ?? RuleSets.Defaults(RuleSet);
        internal set => _houseRules = value;
    }

    private HouseRules? _houseRules;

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

    internal GameState CloneForSimulation()
    {
        var players = _players.Select(player =>
        {
            var copy = new GamePlayer(player.Id, player.DisplayName, player.Seat);
            foreach (var card in player.Hand) copy.AddCard(card);
            return copy;
        }).ToArray();

        var clone = new GameState(players, DealerSeat, _undealtCards)
        {
            CurrentPlayerSeat = CurrentPlayerSeat,
            Phase = Phase,
            HighestBid = HighestBid,
            HighestBidderSeat = HighestBidderSeat,
            Contract = Contract,
            ContractOwnerSeat = ContractOwnerSeat,
            ContractMultiplier = ContractMultiplier,
            ContraSeat = ContraSeat,
            RecontraSeat = RecontraSeat,
            ConsecutivePasses = ConsecutivePasses,
            RuleSet = RuleSet,
            HouseRules = HouseRules
        };

        // Archived tricks and announcement records are never mutated by play.
        clone._completedTricks.AddRange(_completedTricks);
        clone._announcementClaims.AddRange(_announcementClaims);
        clone._beloteDeclarations.AddRange(_beloteDeclarations);
        foreach (var (seat, action) in _lastBidActions)
            clone._lastBidActions.Add(seat, action);

        if (CurrentTrick is { } trick)
        {
            clone.CurrentTrick = new Trick(trick.LeaderSeat);
            foreach (var play in trick.Plays) clone.CurrentTrick.AddPlay(play);
        }

        return clone;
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

    internal void CutUndealtDeck(int position)
    {
        if (position < 1 || position >= _undealtCards.Count)
            throw new ArgumentOutOfRangeException(nameof(position), "Choose a cut inside the deck.");
        for (var i = 0; i < position; i++) _undealtCards.Enqueue(_undealtCards.Dequeue());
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
