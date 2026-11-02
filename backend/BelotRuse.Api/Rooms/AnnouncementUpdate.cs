namespace BelotRuse.Api.Rooms;

public sealed record AnnouncementUpdate(
    string RoomCode,
    string Seat,
    string Kind,
    IReadOnlyList<CardDto> Cards,
    int Points);