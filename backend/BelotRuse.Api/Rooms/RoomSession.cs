namespace BelotRoom.Api.Rooms;

public sealed record RoomSession(
    RoomSnapshot Room,
    string ReconnectToken);