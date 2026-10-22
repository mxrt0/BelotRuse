namespace BelotRoom.Api.Rooms;

public sealed record NextDealResult(
    BiddingSnapshot PublicState,
    IReadOnlyDictionary<string, GameSnapshot> PrivateSnapshots);