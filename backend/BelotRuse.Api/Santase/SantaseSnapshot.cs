using BelotRuse.Api.Rooms;

namespace BelotRuse.Api.Santase;

/// <summary>What the player on turn may do now. Null for everyone else.</summary>
public sealed record SantaseLegalView(IReadOnlyList<CardDto> Plays, IReadOnlyList<string> Marriages,
    bool CanSwapNine, bool CanClose, bool CanDeclare);

public sealed record SantaseTrickView(int Leader, CardDto Lead, CardDto Follow, int Winner);

public sealed record SantaseMarriageView(int Seat, string Suit, int Points);

/// <summary>A finished deal. Reason is Declared, WrongDeclaration, ClosedOut or LastTrick.</summary>
public sealed record SantaseResultView(int Winner, int GamePoints, string Reason, IReadOnlyList<int> Points);

/// <summary>
/// The latest announcement at the table, for the speech bubble: Marriage (with suit and 20/40), Close, SwapNine,
/// Declare or WrongDeclaration. Id grows with every call so a client shows each one once.
/// </summary>
public sealed record SantaseCallView(long Id, int Seat, string Kind, string? Suit = null, int Points = 0);

/// <summary>
/// One seat. Points are the player's own count toward 66: only the player themselves sees it during a deal,
/// as at a real table; everyone sees both once the deal is over.
/// </summary>
public sealed record SantasePlayerView(int Seat, string Name, bool IsHost, bool Connected, bool IsBot, string? BotLevel,
    string? Photo, int? Rating, int CardCount, int TricksWon, int? Points)
{
    /// <summary>Shown as a gold frame on the seat.</summary>
    public bool IsPremium { get; init; }
    /// <summary>The address of a signed-in player's page; null for guests and bots.</summary>
    public Guid? PlayerId { get; init; }
}

/// <summary>The current deal as one player may see it: their own hand, and cards everyone has seen.</summary>
public sealed record SantaseDealView(
    int Dealer,
    string Trump,
    CardDto? TrumpCard,
    int TalonCount,
    int? ClosedBy,
    int Leader,
    int ToAct,
    CardDto? LedCard,
    string? AnnouncedMarriage,
    SantaseTrickView? LastTrick,
    int TrickCount,
    IReadOnlyList<SantaseMarriageView> Marriages,
    IReadOnlyList<CardDto> YourHand,
    IReadOnlyList<CardDto> KnownOpponentCards,
    SantaseLegalView? Legal,
    SantaseResultView? Result);

/// <summary>
/// A player's private view of a room. Phase is Lobby, Playing, DealOver or Complete. Spectators get YourSeat -1,
/// no hand and no running points.
/// </summary>
public sealed record SantaseSnapshot(
    long Version,
    string Code,
    int YourSeat,
    string Phase,
    IReadOnlyList<SantasePlayerView> Players,
    IReadOnlyList<int> Score,
    int WinningScore,
    SantaseDealView? Deal,
    IReadOnlyList<SantaseResultView> History,
    int? Winner,
    DateTimeOffset ServerTimeUtc,
    DateTimeOffset? DeadlineUtc,
    int TurnSeconds)
{
    public IReadOnlyList<int> TurnTimerChoices { get; init; } = SantaseRooms.TurnTimerChoices;
    public bool IsPublic { get; init; }
    public string? RoomName { get; init; }
    public bool IsQuick { get; init; }
    /// <summary>The weekly cup this quick table plays for, if any.</summary>
    public string? CupId { get; init; }
    public bool IsSpectator { get; init; }
    // Seats whose players this viewer blocked; their reactions are hidden. Only ever about the viewer's own blocks.
    public IReadOnlyList<int> MutedSeats { get; init; } = [];
    public int SpectatorCount { get; init; }
    public SantaseCallView? LastCall { get; init; }
    /// <summary>After a deal: whether this player has already asked for the next one.</summary>
    public bool ReadyForNext { get; init; }
    /// <summary>Leaving now loses the match, so the table asks first.</summary>
    public bool LeavingIsALoss { get; init; }
    /// <summary>After a finished match, who wants to play again; null when a rematch isn't offered.</summary>
    public RematchView? Rematch { get; init; }
    /// <summary>Who left, when that ended the match.</summary>
    public string? LeftName { get; init; }
}

public sealed record SantaseSession(string Token, SantaseSnapshot Snapshot);

/// <summary>A table reaction (emoji or quick chat), sent to everyone at the table.</summary>
public sealed record SantaseReaction(int Seat, string Reaction);

/// <summary>A quick match that has just been seated: each connection with its own seat credentials.</summary>
public sealed record SantaseMatchFound(string RoomCode, IReadOnlyDictionary<string, SantaseSession> Sessions);
