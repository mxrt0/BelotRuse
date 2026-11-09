namespace BelotRuse.Api.Rooms;

public sealed record RoomSession(
    RoomSnapshot Room,
    string ReconnectToken);