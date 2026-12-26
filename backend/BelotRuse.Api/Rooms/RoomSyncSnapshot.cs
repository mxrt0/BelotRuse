using BelotRuse.Game.Scoring;

namespace BelotRuse.Api.Rooms;

public sealed record RoomSyncSnapshot(
    long Version,
    string YourSeat,
    RoomSnapshot Room,
    GameSnapshot? Game,
    BiddingSnapshot? Bidding,
    TrickSnapshot? CurrentTrick,
    IReadOnlyList<TrickSnapshot> CompletedTricks,
    IReadOnlyList<AnnouncementUpdate> Announcements,
    MatchScoreSnapshot? MatchScore,
    DealScore? LastDealScore,
    LegalActionsSnapshot? LegalActions)
{
    public DropReveal? DropReveal { get; init; }
    public IReadOnlyList<DealAnnouncement> DealAnnouncements { get; init; } = [];
    public IReadOnlyList<DealRecord> DealHistory { get; init; } = [];
    // Spectators see the table from South's side with no hand and no actions.
    public bool IsSpectator { get; init; }
    /// <summary>Leaving now would be saved as this player's loss, so the table asks first.</summary>
    public bool LeavingIsALoss { get; init; }
    // Seats whose players this viewer blocked; their reactions are hidden. Only ever about the viewer's own blocks.
    public IReadOnlyList<string> MutedSeats { get; init; } = [];
    /// <summary>After a finished match, who wants to play again; null when a rematch isn't offered.</summary>
    public RematchView? Rematch { get; init; }
}

public sealed record DealAnnouncement(int Team, bool IsBelote, int Points, IReadOnlyList<CardDto> Cards, bool IsCanceled);
public sealed record DropReveal(string Seat, IReadOnlyList<RevealedHand> Hands, DateTimeOffset EndsAtUtc);
public sealed record RevealedHand(string Seat, IReadOnlyList<CardDto> Cards);
