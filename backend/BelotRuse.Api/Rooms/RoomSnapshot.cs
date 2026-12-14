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
    public string? Photo { get; init; }
    public int? Rating { get; init; }
}

public sealed record RoomSnapshot(
    string Code,
    IReadOnlyList<RoomPlayerInfo> Players,
    bool CanStart)
{
    public int TurnSeconds { get; init; }
    public bool IsPublic { get; init; }
    public string? RoomName { get; init; }
    public int SpectatorCount { get; init; }
    public bool IsQuick { get; init; }
}

internal sealed record RoomListing(bool IsPublic, string? Name, DateTimeOffset CreatedAt);
