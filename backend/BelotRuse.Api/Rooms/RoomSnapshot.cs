namespace BelotRoom.Api.Rooms;

public sealed record RoomPlayerInfo(
    string DisplayName,
    string Seat,
    bool IsHost);

public sealed record RoomSnapshot(
    string Code,
    IReadOnlyList<RoomPlayerInfo> Players,
    bool CanStart);