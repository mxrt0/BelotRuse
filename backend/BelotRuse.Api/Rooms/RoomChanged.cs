namespace BelotRoom.Api.Rooms;

public sealed record RoomChanged(
    string RoomCode,
    long Version);