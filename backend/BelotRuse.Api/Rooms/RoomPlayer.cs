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
    public DateTimeOffset? LastReactionAt { get; init; }
}
