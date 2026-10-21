using System.Security.Cryptography;
using BelotRoom.Game.Match;
using BelotRoom.Game.Cards;
using BelotRoom.Game.Services;
namespace BelotRoom.Api.Rooms;

public sealed class RoomManager
{
    private const int MaxPlayers = 4;
    private const string CodeCharacters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    private readonly Lock _lock = new();

    private readonly Dictionary<string, List<RoomPlayer>> _rooms = [];
    private readonly Dictionary<string, string> _connectionRooms = [];
    
    private readonly DealService _dealService;

    private readonly Dictionary<string, GameState> _games = [];

    public RoomManager(DealService dealService)
    {
        _dealService = dealService;
    }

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
            if (_games.ContainsKey(code))
            {
                throw new InvalidOperationException(
                    "This game has already started.");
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
    public IReadOnlyDictionary<string, GameSnapshot> StartGame(
    string connectionId)
    {
        lock (_lock)
        {
            if (!_connectionRooms.TryGetValue(connectionId, out var code))
            {
                throw new InvalidOperationException(
                    "You are not in a room.");
            }

            var roomPlayers = _rooms[code];

            var requester = roomPlayers.Single(
                player => player.ConnectionId == connectionId);

            if (!requester.IsHost)
            {
                throw new InvalidOperationException(
                    "Only the room host can start the game.");
            }

            if (roomPlayers.Count != 4)
            {
                throw new InvalidOperationException(
                    "Four players are required to start.");
            }

            if (_games.ContainsKey(code))
            {
                throw new InvalidOperationException(
                    "This room already has a game in progress.");
            }

            var gamePlayers = roomPlayers
                .Select(player => new GamePlayer(
                    Guid.NewGuid(),
                    player.DisplayName,
                    player.Seat))
                .ToArray();

            var dealerSeat = requester.Seat;

            var state = _dealService.CreateInitialDeal(
                gamePlayers,
                dealerSeat);

            _games.Add(code, state);

            return roomPlayers.ToDictionary(
                player => player.ConnectionId,
                player => CreateGameSnapshot(
                    code,
                    state,
                    player.Seat));
        }
    }

    private static GameSnapshot CreateGameSnapshot(
    string code,
    GameState state,
    PlayerSeat viewingSeat)
    {
        var viewer = state.Players.Single(
            player => player.Seat == viewingSeat);

        var publicPlayers = state.Players
            .Select(player => new GamePlayerInfo(
                DisplayName: player.DisplayName,
                Seat: player.Seat.ToString(),
                CardCount: player.Hand.Count))
            .ToArray();

        var privateHand = viewer.Hand
            .Select(card => new CardDto(
                card.Suit.ToString(),
                card.Rank.ToString()))
            .ToArray();

        return new GameSnapshot(
            RoomCode: code,
            YourSeat: viewingSeat.ToString(),
            Phase: state.Phase.ToString(),
            DealerSeat: state.DealerSeat.ToString(),
            CurrentPlayerSeat: state.CurrentPlayerSeat.ToString(),
            Players: publicPlayers,
            YourHand: privateHand);
    }
    public GameSnapshot GetMyGame(string connectionId)
    {
        lock (_lock)
        {
            if (!_connectionRooms.TryGetValue(connectionId, out var code))
            {
                throw new InvalidOperationException(
                    "You are not in a room.");
            }

            if (!_games.TryGetValue(code, out var state))
            {
                throw new InvalidOperationException(
                    "There is no active game in this room.");
            }

            var player = _rooms[code].Single(
                player => player.ConnectionId == connectionId);

            return CreateGameSnapshot(code, state, player.Seat);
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

            if (_games.Remove(code))
            {
                // Temporary policy: closing any seat closes an active game.
                foreach (var player in players)
                {
                    _connectionRooms.Remove(player.ConnectionId);
                }

                _rooms.Remove(code);
                return (code, null);
            }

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
            CanStart: players.Count == MaxPlayers &&
              !_games.ContainsKey(code));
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