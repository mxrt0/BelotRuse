namespace BelotRuse.Api.Rooms;

public sealed record BidSubmissionResult(
    BiddingSnapshot PublicState,
    IReadOnlyDictionary<string, GameSnapshot>? PrivateSnapshots)
{
    public PlayerCallout? Callout { get; init; }
}
