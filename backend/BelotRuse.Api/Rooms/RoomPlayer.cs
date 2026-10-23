using BelotRoom.Game.Match;

namespace BelotRoom.Api.Rooms;

public sealed record RoomPlayer(
    string ConnectionId,
    string DisplayName,
    PlayerSeat Seat,
    bool IsHost,
    string ReconnectToken,
    bool IsConnected = true);