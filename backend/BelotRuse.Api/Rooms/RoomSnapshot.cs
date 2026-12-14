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
    /// <summary>"ruse" or "classic"; chosen by the host in the lobby.</summary>
    public string RuleSet { get; init; } = "ruse";
}

/// <summary>A signed-in player's seat, as their friends may see it: the game, the room code to join or watch, and the seat's public name and photo.</summary>
public sealed record TableSeat(string Game, string RoomCode, string Name, string? Photo, bool Started, bool Quick = false)
{
    public const string Belote = "belote";
    public const string Poker = "poker";
}

internal sealed record RoomListing(bool IsPublic, string? Name, DateTimeOffset CreatedAt);
