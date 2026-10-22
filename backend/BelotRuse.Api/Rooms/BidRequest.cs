namespace BelotRoom.Api.Rooms;

public sealed record BidRequest(
    string Action,
    string? Contract = null);