namespace BelotRuse.Api.Rooms;

public sealed record RoomPlayerInfo(
    string DisplayName,
    string Seat,
    bool IsHost,
    bool IsConnected)
{
    public bool IsBot { get; init; }
    public string? BotLevel { get; init; }
    public string Avatar { get; init; } = "";
    public string Color { get; init; } = "";
}

public sealed record RoomSnapshot(
    string Code,
    IReadOnlyList<RoomPlayerInfo> Players,
    bool CanStart)
{
    public int TurnSeconds { get; init; }
}
