namespace BelotRoom.Api.Rooms;

public sealed record BidSubmissionResult(
    BiddingSnapshot PublicState,
    IReadOnlyDictionary<string, GameSnapshot>? PrivateSnapshots);