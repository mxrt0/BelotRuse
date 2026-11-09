namespace BelotRuse.Api.Rooms;

public sealed record BiddingSnapshot(
    string RoomCode,
    string Phase,
    string DealerSeat,
    string CurrentPlayerSeat,
    string? HighestBid,
    string? HighestBidderSeat,
    int ContractMultiplier,
    int ConsecutivePasses,
    string? Contract,
    string? ContractOwnerSeat)
{
    public string? ContraSeat { get; init; }
    public string? RecontraSeat { get; init; }
    public IReadOnlyDictionary<string, LastBidActionSnapshot> LastActions { get; init; } =
        new Dictionary<string, LastBidActionSnapshot>();
}

public sealed record LastBidActionSnapshot(string Kind, string? Contract);
