using BelotRuse.Game.Match;

namespace BelotRuse.Api.Rooms;

/// <summary>A call in the bidding, in order: Pass, Bid (with its contract), Contra or Recontra.</summary>
public sealed record DealReviewBid(string Seat, string Kind, string? Contract);

/// <summary>
/// The last finished deal, for "Последна ръка": every call, every trick with its winner and the declarations.
/// All of it was public at the table, so every viewer (spectators too) gets the same review.
/// </summary>
public sealed record DealReview(int Number, string DealerSeat, string Contract, string CallerSeat, int Multiplier,
    IReadOnlyList<DealReviewBid> Bids, IReadOnlyList<TrickSnapshot> Tricks, IReadOnlyList<DealAnnouncement> Announcements);

public sealed partial class RoomManager
{
    private sealed class DealLog
    {
        public List<DealReviewBid> Bids { get; } = [];
        public DealReview? Last { get; set; }
    }

    // Per room: the calls of the deal in progress and the review of the last finished one.
    private readonly Dictionary<string, DealLog> _dealLogs = [];

    private DealLog DealLogFor(string code) => _dealLogs.TryGetValue(code, out var log) ? log : _dealLogs[code] = new DealLog();

    private void LogBid(string code, PlayerSeat seat, BidAction action) =>
        DealLogFor(code).Bids.Add(new DealReviewBid(seat.ToString(), action.Type.ToString(), action.Contract?.ToString()));

    /// <summary>A new deal (or a redeal after four passes) starts with no calls.</summary>
    private void ClearBids(string code) => DealLogFor(code).Bids.Clear();

    private void RememberDeal(string code, GameState state, IReadOnlyList<DealAnnouncement> announcements)
    {
        var log = DealLogFor(code);
        var winners = _trickWinners[code];
        log.Last = new DealReview(
            Number: _dealHistory[code].Count,
            DealerSeat: state.DealerSeat.ToString(),
            Contract: state.Contract!.Value.ToString(),
            CallerSeat: state.ContractOwnerSeat!.Value.ToString(),
            Multiplier: state.ContractMultiplier,
            Bids: log.Bids.ToArray(),
            Tricks: state.CompletedTricks.Select((trick, index) => CreateTrickSnapshot(trick.Plays, winners[index])).ToArray(),
            Announcements: announcements);
    }

    /// <summary>The review of the caller's room's last finished deal, or null before the first one ends.</summary>
    public DealReview? LastDeal(string connectionId)
    {
        lock (_lock)
        {
            var code = _spectators.TryGetValue(connectionId, out var watched) ? watched
                : _connectionRooms.TryGetValue(connectionId, out var seated) ? seated
                : throw new InvalidOperationException("You are not in a room.");
            return _dealLogs.TryGetValue(code, out var log) ? log.Last : null;
        }
    }
}
