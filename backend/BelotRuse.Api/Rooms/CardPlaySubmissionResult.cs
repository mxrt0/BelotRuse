namespace BelotRoom.Api.Rooms;

public sealed record CardPlaySubmissionResult(
    TrickUpdate PublicState,
    GameSnapshot PrivateSnapshot);