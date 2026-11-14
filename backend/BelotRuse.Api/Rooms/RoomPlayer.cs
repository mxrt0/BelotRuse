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
    public DateTimeOffset? LastReactionAt { get; init; }
}
