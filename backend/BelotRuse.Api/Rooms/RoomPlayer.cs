using BelotRuse.Game.Bots;
using BelotRuse.Game.Match;

namespace BelotRuse.Api.Rooms;

public sealed record RoomPlayer(
    string ConnectionId,
    string DisplayName,
    PlayerSeat Seat,
    bool IsHost,
    string ReconnectToken,
    bool IsConnected = true)
{
    public bool IsBot { get; init; }
    public BotLevel BotLevel { get; init; } = BotLevel.Normal;
    public DateTimeOffset? LastReactionAt { get; init; }
    public string? Avatar { get; init; }
    public string? Color { get; init; }
}
