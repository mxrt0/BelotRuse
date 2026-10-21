using System.Security.Cryptography;
using BelotRoom.Game.Match;

namespace BelotRoom.Api.Rooms;

public sealed class RoomManager
{
    private const int MaxPlayers = 4;
    private const string CodeCharacters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    private readonly Lock _lock = new();

    private readonly Dictionary<string, List<RoomPlayer>> _rooms = [];
    private readonly Dictionary<string, string> _connectionRooms = [];

    public RoomSnapshot CreateRoom(
        string connectionId,
        string displayName)
    {
        displayName = ValidateName(displayName);

        lock (_lock)
        {
            EnsureNotInRoom(connectionId);

            string code;

            do
            {
                code = GenerateRoomCode();
            }
            while (_rooms.ContainsKey(code));

            _rooms[code] =
            [
                new RoomPlayer(
                    connectionId,
                    displayName,
                    PlayerSeat.North,
                    IsHost: true)
            ];

            _connectionRooms.Add(connectionId, code);

            return GetSnapshotInternal(code);
        }
    }

    public RoomSnapshot JoinRoom(
        string connectionId,
        string code,
        string displayName)
    {
        displayName = ValidateName(displayName);
        code = NormalizeCode(code);

        lock (_lock)
        {
            EnsureNotInRoom(connectionId);

            if (!_rooms.TryGetValue(code, out var players))
            {
                throw new InvalidOperationException(
                    "Room not found.");
            }

            if (players.Count >= MaxPlayers)
            {
                throw new InvalidOperationException(
                    "This room is full.");
            }

            var seats = new[]
            {
                PlayerSeat.North,
                PlayerSeat.West,
                PlayerSeat.South,
                PlayerSeat.East
            };

            var freeSeat = seats.First(seat =>
                players.All(player => player.Seat != seat));

            players.Add(new RoomPlayer(
                connectionId,
                displayName,
                freeSeat,
                IsHost: false));

            _connectionRooms.Add(connectionId, code);

            return GetSnapshotInternal(code);
        }
    }

    public RoomSnapshot GetSnapshot(string code)
    {
        code = NormalizeCode(code);

        lock (_lock)
        {
            return GetSnapshotInternal(code);
        }
    }

    public (string Code, RoomSnapshot? Snapshot)? LeaveRoom(
        string connectionId)
    {
        lock (_lock)
        {
            if (!_connectionRooms.Remove(connectionId, out var code))
            {
                return null;
            }

            var players = _rooms[code];

            players.RemoveAll(player =>
                player.ConnectionId == connectionId);

            if (players.Count == 0)
            {
                _rooms.Remove(code);
                return (code, null);
            }

            if (!players.Any(player => player.IsHost))
            {
                players[0] = players[0] with { IsHost = true };
            }

            return (code, GetSnapshotInternal(code));
        }
    }

    private RoomSnapshot GetSnapshotInternal(string code)
    {
        if (!_rooms.TryGetValue(code, out var players))
        {
            throw new InvalidOperationException(
                "Room not found.");
        }

        var publicPlayers = players
            .Select(player => new RoomPlayerInfo(
                player.DisplayName,
                player.Seat.ToString(),
                player.IsHost))
            .ToArray();

        return new RoomSnapshot(
            code,
            publicPlayers,
            CanStart: players.Count == MaxPlayers);
    }

    private void EnsureNotInRoom(string connectionId)
    {
        if (_connectionRooms.ContainsKey(connectionId))
        {
            throw new InvalidOperationException(
                "You are already in a room.");
        }
    }

    private static string ValidateName(string? displayName)
    {
        displayName = displayName?.Trim();

        if (string.IsNullOrWhiteSpace(displayName) ||
            displayName.Length > 24)
        {
            throw new ArgumentException(
                "Display name must contain between 1 and 24 characters.");
        }

        return displayName;
    }

    private static string NormalizeCode(string? code)
    {
        if (string.IsNullOrWhiteSpace(code))
        {
            throw new ArgumentException("Room code is required.");
        }

        return code.Trim().ToUpperInvariant();
    }

    private static string GenerateRoomCode()
    {
        return new string(
            Enumerable.Range(0, 6)
                .Select(_ => CodeCharacters[
                    RandomNumberGenerator.GetInt32(CodeCharacters.Length)])
                .ToArray());
    }
}