using BelotRuse.Game.Match;
using System.Security.Cryptography;

namespace BelotRuse.Api.Rooms;

/// <summary>What a player waiting for a quick match sees: how many are waiting and when bots fill the table.</summary>
public sealed record QuickQueueStatus(int Waiting, DateTimeOffset BotsAtUtc, DateTimeOffset ServerTimeUtc);

/// <summary>A quick match that has just been seated: each connection with its own seat credentials.</summary>
public sealed record QuickMatchFound(string RoomCode, IReadOnlyDictionary<string, RoomSession> Sessions);

public sealed partial class RoomManager
{
    private sealed record QuickEntry(string ConnectionId, string Name, DateTimeOffset JoinedAt);

    public const int MaxQueue = 200;
    // People waiting for a quick match, oldest first. Four seat a table at once; fewer get bots after a short wait.
    private readonly List<QuickEntry> _quickQueue = [];
    // Rooms made by quick match: never listed, started at once, and offering another quick match at the end.
    private readonly HashSet<string> _quickRooms = [];

    public QuickQueueStatus FindMatch(string connectionId, string displayName)
    {
        displayName = ValidateName(displayName);
        lock (_lock)
        {
            if (_quickQueue.Any(entry => entry.ConnectionId == connectionId))
                throw new InvalidOperationException("You are already looking for a game.");
            EnsureNotInRoom(connectionId);
            if (_quickQueue.Count >= MaxQueue)
                throw new InvalidOperationException("The server has reached its room limit. Try again later.");
            _quickQueue.Add(new QuickEntry(connectionId, displayName, _time.GetUtcNow()));
            return QueueStatusLocked();
        }
    }

    /// <summary>Leaves the queue. Returns false if the connection was not waiting.</summary>
    public bool CancelMatch(string connectionId)
    {
        lock (_lock)
            return _quickQueue.RemoveAll(entry => entry.ConnectionId == connectionId) > 0;
    }

    public QuickQueueStatus QueueStatus()
    {
        lock (_lock) return QueueStatusLocked();
    }

    public IReadOnlyList<string> QueuedConnections()
    {
        lock (_lock) return _quickQueue.Select(entry => entry.ConnectionId).ToArray();
    }

    private QuickQueueStatus QueueStatusLocked()
    {
        var now = _time.GetUtcNow();
        var oldest = _quickQueue.Count > 0 ? _quickQueue[0].JoinedAt : now;
        return new QuickQueueStatus(_quickQueue.Count, oldest.AddSeconds(_timing.QuickMatchSeconds), now);
    }

    /// <summary>
    /// Seats waiting players: four at once, or everyone waiting (with bots in the empty seats)
    /// once the oldest has waited long enough. Each new room starts its game straight away.
    /// </summary>
    public IReadOnlyList<QuickMatchFound> ProcessQuickMatches()
    {
        lock (_lock)
        {
            var found = new List<QuickMatchFound>();
            while (_quickQueue.Count > 0)
            {
                var full = _quickQueue.Count >= MaxPlayers;
                if (!full && _time.GetUtcNow() < _quickQueue[0].JoinedAt.AddSeconds(_timing.QuickMatchSeconds)) break;
                if (_rooms.Count >= _maxRooms) break;
                var group = _quickQueue.Take(MaxPlayers).ToList();
                _quickQueue.RemoveRange(0, group.Count);
                found.Add(SeatQuickMatch(group));
            }
            return found;
        }
    }

    private QuickMatchFound SeatQuickMatch(IReadOnlyList<QuickEntry> group)
    {
        var seats = Enum.GetValues<PlayerSeat>().ToArray();
        RandomNumberGenerator.Shuffle(seats.AsSpan());
        var players = group.Select((entry, index) => new RoomPlayer(entry.ConnectionId, entry.Name, seats[index],
            IsHost: index == 0, ReconnectToken: GenerateReconnectToken())).ToList();
        foreach (var seat in seats.Skip(group.Count)) players.Add(CreateBot(seat));

        var code = NewRoomCodeLocked();
        _rooms[code] = players;
        _roomVersions.Add(code, 1);
        _turnSeconds.Remove(code);
        _ruleSets.Remove(code);
        _houseRules.Remove(code);
        _listings[code] = new RoomListing(false, null, _time.GetUtcNow());
        _quickRooms.Add(code);
        foreach (var entry in group) _connectionRooms.Add(entry.ConnectionId, code);

        StartGameLocked(code, players[0].Seat);
        var room = GetSnapshotInternal(code);
        return new QuickMatchFound(code, players.Where(player => !player.IsBot)
            .ToDictionary(player => player.ConnectionId, player => new RoomSession(room, player.ReconnectToken)));
    }
}
