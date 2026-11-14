namespace BelotRuse.Api.Rooms;

public sealed record PlayerCallout(
    string RoomCode,
    string Seat,
    string Kind,
    string? Contract = null,
    int? CardCount = null,
    long? Version = null,
    string? Reaction = null);
