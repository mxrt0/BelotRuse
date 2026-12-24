using BelotRuse.Api.Accounts;
using BelotRuse.Api.Poker;
using BelotRuse.Api.Rooms;
using BelotRuse.Api.Santase;

namespace BelotRuse.Api.Social;

/// <summary>What a friend sees about you: offline, online, or seated at a table they can watch.</summary>
public sealed record FriendPresence(Guid Id, string State, string? Game = null, string? RoomCode = null, bool Started = false)
{
    public const string Offline = "offline";
    public const string Online = "online";
    public const string Playing = "playing";
}

/// <summary>An invite to a friend's table. Everything in it is public: the inviter's seat name and photo, and the room code.</summary>
public sealed record TableInvite(Guid FromId, string FromName, string? Photo, string Game, string RoomCode);

public enum InviteResult { Sent, NotSignedIn, NotFriends, FriendOffline, NotSeated, TableStarted, TooSoon }

/// <summary>
/// Who is connected to the social hub, and each signed-in player's cached friend list. Kept in memory,
/// which is why the site runs as a single instance. Seats come from the game rooms, which already know
/// each signed-in player's account.
/// </summary>
public sealed class Presence(RoomManager rooms, PokerRooms poker, SantaseRooms santase, TimeProvider time)
{
    public static readonly TimeSpan InviteInterval = TimeSpan.FromSeconds(30);
    /// <summary>The same for a friend who is away: that invite is a notification on their phone.</summary>
    public static readonly TimeSpan AwayInviteInterval = TimeSpan.FromMinutes(10);

    private readonly Lock _lock = new();
    private readonly Dictionary<string, Guid> _users = [];
    private readonly Dictionary<Guid, HashSet<string>> _connections = [];
    private readonly Dictionary<Guid, HashSet<Guid>> _friends = [];
    private readonly Dictionary<(Guid From, Guid To), DateTimeOffset> _invites = [];

    /// <summary>Registers a signed-in connection with its friends; returns true if the player just came online.</summary>
    public bool Join(string connectionId, Guid userId, IEnumerable<Guid> friends)
    {
        lock (_lock)
        {
            Leave(connectionId);
            _users[connectionId] = userId;
            var first = !_connections.TryGetValue(userId, out var connections);
            if (first) _connections[userId] = connections = [];
            connections!.Add(connectionId);
            _friends[userId] = [.. friends];
            return first;
        }
    }

    /// <summary>Forgets a connection; returns the player if that was their last one, so friends can see them go offline.</summary>
    public Guid? Leave(string connectionId)
    {
        lock (_lock)
        {
            if (!_users.Remove(connectionId, out var userId)) return null;
            var connections = _connections[userId];
            connections.Remove(connectionId);
            if (connections.Count > 0) return null;
            _connections.Remove(userId);
            _friends.Remove(userId);
            // Recent ones stay, so closing the tab doesn't reset the pause between invites.
            var now = time.GetUtcNow();
            foreach (var old in _invites.Where(item => now - item.Value >= AwayInviteInterval).Select(item => item.Key).ToArray()) _invites.Remove(old);
            return userId;
        }
    }

    public Guid? UserOf(string connectionId)
    {
        lock (_lock) return _users.TryGetValue(connectionId, out var id) ? id : null;
    }

    public bool IsOnline(Guid userId)
    {
        lock (_lock) return _connections.ContainsKey(userId);
    }

    public IReadOnlyList<string> Connections(Guid userId)
    {
        lock (_lock) return _connections.TryGetValue(userId, out var connections) ? [.. connections] : [];
    }

    /// <summary>The cached friend list of an online player, or null when they're offline.</summary>
    public IReadOnlyCollection<Guid>? Friends(Guid userId)
    {
        lock (_lock) return _friends.TryGetValue(userId, out var friends) ? [.. friends] : null;
    }

    /// <summary>Replaces an online player's cached friends after a friendship changed.</summary>
    public void SetFriends(Guid userId, IEnumerable<Guid> friends)
    {
        lock (_lock)
            if (_connections.ContainsKey(userId)) _friends[userId] = [.. friends];
    }

    public FriendPresence Status(Guid userId)
    {
        // A seat counts even without the social hub: a friend can be playing in a tab that has only the game open.
        if (Seat(userId) is { } seat) return new FriendPresence(userId, FriendPresence.Playing, seat.Game, seat.RoomCode, seat.Started);
        return new FriendPresence(userId, IsOnline(userId) ? FriendPresence.Online : FriendPresence.Offline);
    }

    /// <summary>The statuses of an online player's friends; empty when they aren't signed in on the social hub.</summary>
    public IReadOnlyList<FriendPresence> FriendStatuses(Guid userId) =>
        Friends(userId) is { } friends ? friends.Select(Status).ToArray() : [];

    private TableSeat? Seat(Guid userId) => rooms.FindAccount(userId) ?? poker.FindAccount(userId) ?? santase.FindAccount(userId);

    /// <summary>
    /// Checks an invite from <paramref name="from"/> to a friend and records it for the rate limit. A friend who is away
    /// can still be invited when <paramref name="notifiable"/>: they have notifications for invites on.
    /// </summary>
    public (InviteResult Result, TableInvite? Invite) Invite(Guid from, Guid to, bool notifiable = false)
    {
        if (Friends(from) is not { } friends) return (InviteResult.NotSignedIn, null);
        if (!friends.Contains(to)) return (InviteResult.NotFriends, null);
        var online = IsOnline(to);
        if (!online && !notifiable) return (InviteResult.FriendOffline, null);
        if (Seat(from) is not { } seat) return (InviteResult.NotSeated, null);
        if (seat.Started || seat.Quick) return (InviteResult.TableStarted, null);
        lock (_lock)
        {
            var now = time.GetUtcNow();
            if (_invites.TryGetValue((from, to), out var last) && now - last < (online ? InviteInterval : AwayInviteInterval)) return (InviteResult.TooSoon, null);
            _invites[(from, to)] = now;
        }
        return (InviteResult.Sent, new TableInvite(from, seat.Name, seat.Photo, seat.Game, seat.RoomCode));
    }
}
