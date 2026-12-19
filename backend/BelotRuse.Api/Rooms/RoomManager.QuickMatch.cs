using BelotRuse.Api.Cups;
using BelotRuse.Game.Match;
using System.Security.Cryptography;

namespace BelotRuse.Api.Rooms;

/// <summary>What a player waiting for a quick match sees: how many are waiting and when bots fill the table.</summary>
public sealed record QuickQueueStatus(int Waiting, DateTimeOffset BotsAtUtc, DateTimeOffset ServerTimeUtc);

/// <summary>A quick match that has just been seated: each connection with its own seat credentials.</summary>
public sealed record QuickMatchFound(string RoomCode, IReadOnlyDictionary<string, RoomSession> Sessions);

public sealed partial class RoomManager
{
    // Cup is set for players queuing for the weekly cup: they are only seated with each other (and bots).
    private sealed record QuickEntry(string ConnectionId, string Name, DateTimeOffset JoinedAt, Guid? UserId, CupWindow? Cup = null);

    public const int MaxQueue = 200;
    // People waiting for a quick match, oldest first. Four seat a table at once; fewer get bots after a short wait.
    private readonly List<QuickEntry> _quickQueue = [];
    // Rooms made by quick match: never listed, started at once, and offering another quick match at the end.
    private readonly HashSet<string> _quickRooms = [];
    // Quick rooms seated for a cup, with the cup their result counts for (even if it ends after the cup closes).
    private readonly Dictionary<string, CupWindow> _cupRooms = [];

    /// <summary>Queues a player. A signed-in player's account (blocks already loaded) keeps them apart from people either side blocked.</summary>
    public QuickQueueStatus FindMatch(string connectionId, string displayName, Guid? userId = null) =>
        Enqueue(connectionId, displayName, userId, null);

    /// <summary>Queues a signed-in player for the open cup; they are seated only with other cup players and bots.</summary>
    public QuickQueueStatus FindCupMatch(string connectionId, string displayName, Guid userId, CupWindow cup)
    {
        if (cup.Game != "belote" || !cup.IsOpen(_time.GetUtcNow())) throw new InvalidOperationException("The cup is not open.");
        return Enqueue(connectionId, displayName, userId, cup);
    }

    private QuickQueueStatus Enqueue(string connectionId, string displayName, Guid? userId, CupWindow? cup)
    {
        displayName = ValidateName(displayName);
        lock (_lock)
        {
            if (_quickQueue.Any(entry => entry.ConnectionId == connectionId))
                throw new InvalidOperationException("You are already looking for a game.");
            EnsureNotInRoom(connectionId);
            if (_quickQueue.Count >= MaxQueue)
                throw new InvalidOperationException("The server has reached its room limit. Try again later.");
            _quickQueue.Add(new QuickEntry(connectionId, displayName, _time.GetUtcNow(), userId, cup));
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
                var now = _time.GetUtcNow();
                var picked = QuickGroups.Pick(_quickQueue, MaxPlayers,
                    (a, b) => a.Cup?.Id != b.Cup?.Id || _blocks?.Apart(a.UserId, b.UserId) == true,
                    (first, people) => now >= first.JoinedAt.AddSeconds(_timing.QuickMatchSeconds) && people >= (first.Cup?.MinPeople ?? 1));
                if (picked.Count == 0 || _rooms.Count >= _maxRooms) break;
                var group = QuickGroups.Take(_quickQueue, picked);
                found.Add(SeatQuickMatch(group));
            }
            return found;
        }
    }

    private QuickMatchFound SeatQuickMatch(IReadOnlyList<QuickEntry> group)
    {
        var seats = Enum.GetValues<PlayerSeat>().ToArray();
        RandomNumberGenerator.Shuffle(seats.AsSpan());
        // League tables alternate teams (North, West, South, East from a random start), so two members are always
        // opponents rather than partners farming points off two bots.
        if (group[0].Cup?.MinPeople > 1)
        {
            PlayerSeat[] order = [PlayerSeat.North, PlayerSeat.West, PlayerSeat.South, PlayerSeat.East];
            var start = RandomNumberGenerator.GetInt32(order.Length);
            seats = [.. order.Skip(start), .. order.Take(start)];
        }
        // The account is known from FindMatch, so results count even before the client shows its photo.
        var players = group.Select((entry, index) => new RoomPlayer(entry.ConnectionId, entry.Name, seats[index],
            IsHost: index == 0, ReconnectToken: GenerateReconnectToken()) { UserId = entry.UserId }).ToList();
        foreach (var seat in seats.Skip(group.Count)) players.Add(CreateBot(seat));

        var code = NewRoomCodeLocked();
        _rooms[code] = players;
        _roomVersions.Add(code, 1);
        _turnSeconds.Remove(code);
        _ruleSets.Remove(code);
        _houseRules.Remove(code);
        _listings[code] = new RoomListing(false, null, _time.GetUtcNow());
        _quickRooms.Add(code);
        if (group[0].Cup is { } cup) _cupRooms[code] = cup;
        foreach (var entry in group) _connectionRooms.Add(entry.ConnectionId, code);

        StartGameLocked(code, players[0].Seat);
        var room = GetSnapshotInternal(code);
        return new QuickMatchFound(code, players.Where(player => !player.IsBot)
            .ToDictionary(player => player.ConnectionId, player => new RoomSession(room, player.ReconnectToken)));
    }
}
