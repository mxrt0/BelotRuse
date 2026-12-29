using System.Security.Cryptography;
using BelotRuse.Api.Accounts;
using BelotRuse.Api.Rooms;
using BelotRuse.Game.Bots;
using BelotRuse.Game.Cards;
using BelotRuse.Game.Santase;

namespace BelotRuse.Api.Santase;

internal sealed class SantaseMember(int seat, string name, string connectionId)
{
    public int Seat { get; } = seat;
    public string Name { get; set; } = name;
    public string ConnectionId { get; set; } = connectionId;
    public string Token { get; } = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
    public bool Connected { get; set; } = true;
    public DateTimeOffset? DisconnectedAt { get; set; }
    public bool IsBot { get; init; }
    public BotLevel BotLevel { get; set; } = BotLevel.Normal;
    // Set by the server from a signed-in player's account; never from what the client sends.
    public string? Photo { get; set; }
    public int? Rating { get; set; }
    public DateTimeOffset? PremiumUntil { get; set; }
    public Guid? PublicId { get; set; }
    // Used only to save results; never sent to clients.
    public Guid? UserId { get; set; }
    public DateTimeOffset? LastReactionAt { get; set; }
}

internal sealed class SantaseRoom(string code)
{
    public string Code { get; } = code;
    public List<SantaseMember> Members { get; } = [];
    public int HostSeat { get; set; }
    public SantaseMatch? Match { get; set; }
    public long Version { get; set; }
    public DateTimeOffset? Deadline { get; set; }
    public DateTimeOffset LastActive { get; set; }
    public DateTimeOffset CreatedAt { get; init; }
    public int TurnSeconds { get; set; }
    public bool IsPublic { get; set; }
    public string? Name { get; set; }
    // Made by quick match: never listed, started at once.
    public bool IsQuick { get; init; }
    // Seated by the cup queue: the result counts for this cup.
    public Cups.CupWindow? Cup { get; set; }
    // A bot sat in this match at some point, so it appears in history but not in win rates or ratings.
    public bool HadBot { get; set; }
    // The player whose leaving ended the match.
    public SantaseMember? Leaver { get; set; }
    // Deals each seat won after closing the talon, for achievements.
    public int[] ClosedDeals { get; } = new int[2];
    public SantaseCallView? LastCall { get; set; }
    public long CallCount { get; set; }
    // Seats that asked to start the next deal before the pause ran out.
    public HashSet<int> ReadyForNext { get; } = [];
    // Votes for playing the finished match again.
    public RematchVotes Rematch { get; } = new();
    public Dictionary<string, SantaseMember> Spectators { get; } = [];
    public string Phase => Match switch
    {
        null => "Lobby",
        { Winner: not null } => "Complete",
        { Deal.IsOver: true } => "DealOver",
        _ => "Playing"
    };
}

/// <summary>
/// Santase (66) tables for two: seats 0 and 1, a host, bots at three levels, a turn timer, reconnects, spectators,
/// public listings and quick match. One lock guards everything, like poker; bot moves run under it.
/// </summary>
public sealed class SantaseRooms(TimeProvider time, RoomLifecycleOptions lifecycle, ActionTimingOptions timing,
    IMatchRecorder? matches = null, BlockList? blocks = null, ILogger<SantaseRooms>? logger = null)
{
    private sealed record QuickEntry(string ConnectionId, string Name, DateTimeOffset JoinedAt, Guid? UserId, Cups.CupWindow? Cup = null);

    public static readonly IReadOnlyList<int> TurnTimerChoices = [10, 15, 20, 30, 45, 60];
    public const int MaxSpectators = 8;
    public const int MaxQueue = 200;
    public const double BotTurnSeconds = 1.0;
    // A little longer when the bot is about to lead, so the finished trick can be seen.
    public const double BotLeadSeconds = 1.6;
    public const double DealPauseSeconds = 8;
    /// <summary>After this long without the opponent, leaving costs nothing.</summary>
    public static readonly TimeSpan OpponentAway = TimeSpan.FromSeconds(60);
    private const int SpectatorSeat = -1;
    private const string CodeCharacters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static readonly string[] BotNames = ["Бот Х", "Бот Игрек"];

    private readonly Lock _lock = new();
    private readonly Dictionary<string, SantaseRoom> _rooms = [];

    /// <summary>Raised under the room lock when a room is gone for good (its table chat goes with it).</summary>
    public event Action<string>? RoomRemoved;

    private void RemoveRoom(string code)
    {
        if (_rooms.Remove(code)) RoomRemoved?.Invoke(code);
    }
    private readonly Dictionary<string, SantaseRoom> _connections = [];
    private readonly Dictionary<string, SantaseRoom> _watching = [];
    private readonly List<QuickEntry> _queue = [];

    public SantaseSession Create(string connection, string name)
    {
        lock (_lock)
        {
            EnsureFree(connection);
            name = ValidateName(name);
            var room = NewRoom(isQuick: false);
            var member = new SantaseMember(0, name, connection);
            room.Members.Add(member);
            _connections.Add(connection, room);
            return new SantaseSession(member.Token, Snapshot(room, member));
        }
    }

    public SantaseSession Join(string connection, string code, string name)
    {
        lock (_lock)
        {
            EnsureFree(connection);
            name = ValidateName(name);
            var room = Find(code);
            if (room.Match is not null) throw new InvalidOperationException("Играта вече е започнала.");
            if (room.Members.Count >= 2)
            {
                var bot = room.Members.FirstOrDefault(member => member.IsBot)
                    ?? throw new InvalidOperationException("Масата е пълна.");
                room.Members.Remove(bot);
            }
            var seat = room.Members.Any(member => member.Seat == 0) ? 1 : 0;
            var player = new SantaseMember(seat, name, connection);
            room.Members.Add(player);
            _connections.Add(connection, room);
            Changed(room);
            return new SantaseSession(player.Token, Snapshot(room, player));
        }
    }

    public SantaseSession Rejoin(string connection, string code, string token)
    {
        lock (_lock)
        {
            EnsureFree(connection);
            var room = Find(code);
            var member = room.Members.SingleOrDefault(member => !member.IsBot && member.Token == token)
                ?? throw new InvalidOperationException("Сесията е невалидна.");
            _connections.Remove(member.ConnectionId);
            member.ConnectionId = connection;
            member.Connected = true;
            member.DisconnectedAt = null;
            _connections.Add(connection, room);
            Changed(room);
            return new SantaseSession(member.Token, Snapshot(room, member));
        }
    }

    /// <summary>Watches a room without a seat, in the lobby or mid-game.</summary>
    public SantaseSnapshot Spectate(string connection, string code)
    {
        lock (_lock)
        {
            EnsureFree(connection);
            var room = Find(code);
            if (room.Spectators.Count >= MaxSpectators) throw new InvalidOperationException("Масата има твърде много зрители.");
            var viewer = new SantaseMember(SpectatorSeat, "", connection);
            room.Spectators.Add(connection, viewer);
            _watching.Add(connection, room);
            room.Version++;
            return Snapshot(room, viewer);
        }
    }

    /// <summary>Stops watching. Returns the room's code if the caller was a spectator and the room still exists.</summary>
    public string? StopSpectating(string connection)
    {
        lock (_lock)
        {
            if (!_watching.Remove(connection, out var room)) return null;
            room.Spectators.Remove(connection);
            if (!_rooms.ContainsKey(room.Code)) return null;
            room.Version++;
            return room.Code;
        }
    }

    public SantaseSnapshot Sync(string connection)
    {
        lock (_lock)
        {
            if (_watching.TryGetValue(connection, out var watched))
            {
                if (_rooms.ContainsKey(watched.Code)) return Snapshot(watched, watched.Spectators[connection]);
                _watching.Remove(connection);
                throw new InvalidOperationException("Масата не е намерена.");
            }
            var room = Room(connection);
            return Snapshot(room, Member(room, connection));
        }
    }

    /// <summary>Links the caller's seat to a signed-in account (photo, rating and results), or back to a guest.</summary>
    public string SetAccount(string connection, PlayerAccount? account)
    {
        lock (_lock)
        {
            var room = Room(connection);
            var member = Member(room, connection);
            // The account's own name, not the one the browser sent. A seat already linked to it keeps its name until the next table.
            var name = account?.Name is { } own && member.UserId != account.UserId ? own : member.Name;
            // A cup seat stays tied to the account that queued for the cup, so a failed token check can't lose its result.
            member.UserId = account?.UserId ?? (room.Cup is not null ? member.UserId : null);
            if (member.Photo != account?.Photo || member.Rating != account?.SantaseRating || member.PremiumUntil != account?.PremiumUntil || member.PublicId != account?.PublicId || member.Name != name)
            {
                member.Name = name;
                member.Photo = account?.Photo;
                member.Rating = account?.SantaseRating;
                member.PremiumUntil = account?.PremiumUntil;
                member.PublicId = account?.PublicId;
                Changed(room);
            }
            return room.Code;
        }
    }

    /// <summary>Where a signed-in player is sitting right now, for their friends' list; null when not at a Santase table.</summary>
    public TableSeat? FindAccount(Guid userId)
    {
        lock (_lock)
        {
            foreach (var room in _rooms.Values)
                if (room.Members.FirstOrDefault(member => member.UserId == userId && !member.IsBot && member.Connected) is { } member)
                    return new TableSeat(TableSeat.Santase, room.Code, member.Name, member.Photo, room.Match is not null, room.IsQuick);
            return null;
        }
    }

    public string SetListing(string connection, bool isPublic, string? name)
    {
        name = RoomNames.Normalize(name);
        lock (_lock)
        {
            var room = HostRoom(connection);
            if (room.IsQuick) throw new InvalidOperationException("Бързите игри не се показват в списъка.");
            room.IsPublic = isPublic;
            room.Name = name;
            Changed(room);
            return room.Code;
        }
    }

    /// <summary>Whether a room with this (upper-case) code exists, for the room directory.</summary>
    public bool HasRoom(string code)
    {
        lock (_lock) return _rooms.ContainsKey(code);
    }

    public IReadOnlyList<PublicRoomView> ListPublic()
    {
        lock (_lock)
        {
            var rooms = new List<(PublicRoomView, DateTimeOffset)>();
            foreach (var room in _rooms.Values)
            {
                if (!room.IsPublic || !room.Members.Any(member => !member.IsBot && member.Connected)) continue;
                var host = room.Members.FirstOrDefault(member => member.Seat == room.HostSeat) ?? room.Members[0];
                var bots = room.Members.Count(member => member.IsBot);
                var humans = room.Members.Count - bots;
                var joinable = room.Match is null && (room.Members.Count < 2 || bots > 0);
                rooms.Add((new PublicRoomView(room.Code, room.Name, host.Name, humans, bots, 2, room.Match is not null, joinable)
                    {
                        Players = PublicRoomView.Order(room.Members
                            .Select(member => new PublicSeatView(member.Name, member == host, member.IsBot) { Photo = member.IsBot ? null : member.Photo }))
                    }, room.CreatedAt));
            }
            return RoomNames.Order(rooms);
        }
    }

    public string SetTurnTimer(string connection, int seconds)
    {
        lock (_lock)
        {
            var room = LobbyRoom(connection);
            if (!TurnTimerChoices.Contains(seconds)) throw new ArgumentException("Невалидно време за ход.");
            room.TurnSeconds = seconds;
            Changed(room);
            return room.Code;
        }
    }

    /// <summary>Puts a bot in the free seat, or takes it out.</summary>
    public string SetBot(string connection, bool enabled, string? level = null)
    {
        var botLevel = ParseLevel(level ?? nameof(BotLevel.Normal));
        lock (_lock)
        {
            var room = LobbyRoom(connection);
            var seat = 1 - room.HostSeat;
            var occupant = room.Members.SingleOrDefault(member => member.Seat == seat);
            if (occupant is { IsBot: false }) throw new InvalidOperationException("Мястото е заето от играч.");
            if (enabled && occupant is null) room.Members.Add(CreateBot(seat, botLevel));
            else if (enabled) occupant!.BotLevel = botLevel;
            else if (occupant is not null) room.Members.Remove(occupant);
            Changed(room);
            return room.Code;
        }
    }

    /// <summary>The host removes an opponent who went offline in the lobby.</summary>
    public string RemovePlayer(string connection)
    {
        lock (_lock)
        {
            var room = LobbyRoom(connection);
            var other = room.Members.SingleOrDefault(member => member.Seat != room.HostSeat && !member.IsBot);
            if (other is null || other.Connected) throw new InvalidOperationException("Само играч извън линия може да бъде премахнат.");
            room.Members.Remove(other);
            Changed(room);
            return room.Code;
        }
    }

    public string Start(string connection)
    {
        lock (_lock)
        {
            var room = LobbyRoom(connection);
            if (room.Members.Count < 2 || room.Members.Any(member => !member.IsBot && !member.Connected))
                throw new InvalidOperationException("Нужни са двама свързани играчи.");
            StartMatch(room);
            return room.Code;
        }
    }

    /// <summary>
    /// The player on turn acts: Play (suit and rank), Marriage (suit), SwapNine, Close or Declare.
    /// </summary>
    public string Act(string connection, string kind, string? suit = null, string? rank = null)
    {
        var action = ParseAction(kind, suit, rank);
        lock (_lock)
        {
            var room = Room(connection);
            var member = Member(room, connection);
            if (room.Match is not { Winner: null } match || match.Deal.IsOver)
                throw new InvalidOperationException("Сега не се играе.");
            if (match.Deal.ToAct != member.Seat) throw new InvalidOperationException("Не е твой ред.");
            if (room.Deadline is { } deadline && deadline <= time.GetUtcNow())
                throw new InvalidOperationException("Времето за ход изтече.");
            Apply(room, member.Seat, action);
            Changed(room);
            return room.Code;
        }
    }

    /// <summary>After a deal, starts the next one at once when every player at the table has asked for it.</summary>
    public string NextDeal(string connection)
    {
        lock (_lock)
        {
            var room = Room(connection);
            if (room.Phase != "DealOver") throw new InvalidOperationException("Раздаването още не е приключило.");
            room.ReadyForNext.Add(Member(room, connection).Seat);
            if (room.Members.Where(member => !member.IsBot && member.Connected).All(member => room.ReadyForNext.Contains(member.Seat)))
                StartNextDeal(room);
            Changed(room);
            return room.Code;
        }
    }

    /// <summary>Agrees to play again. The new match starts once both people (or the one with a bot) have agreed.</summary>
    public string Rematch(string connection)
    {
        lock (_lock)
        {
            var room = Room(connection);
            if (room.Phase != "Complete") throw new InvalidOperationException(RematchVotes.NotFinished);
            if (!CanRematch(room)) throw new InvalidOperationException(RematchVotes.NotHere);
            room.Rematch.Agree(Member(room, connection).Seat.ToString());
            if (room.Rematch.Ready(RematchPeople(room))) StartMatch(room);
            Changed(room);
            return room.Code;
        }
    }

    private string[] RematchPeople(SantaseRoom room) => room.Members
        .Where(member => RematchVotes.Counts(member.IsBot, member.Connected, member.DisconnectedAt, time.GetUtcNow()))
        .Select(member => member.Seat.ToString()).ToArray();

    // Not in cups and leagues, whose points come only from the queue, and not once the opponent is gone.
    private bool CanRematch(SantaseRoom room) => room.Phase == "Complete" && room.Cup is null && room.Members.Count == 2 &&
        RematchPeople(room).Length == room.Members.Count(member => !member.IsBot) && Votes(room).Offered(RematchPeople(room), time.GetUtcNow());

    private RematchVotes Votes(SantaseRoom room)
    {
        room.Rematch.Open(time.GetUtcNow(), room.IsQuick);
        return room.Rematch;
    }

    // With two players there is nobody to go on without.
    private RematchView? RematchView(SantaseRoom room) =>
        CanRematch(room) ? Votes(room).View(RematchPeople(room), time.GetUtcNow()) with { CanStartWithout = false } : null;

    /// <summary>After a finished match, takes the table back to the lobby for another one. In a quick game only the host can.</summary>
    public string ReturnToLobby(string connection)
    {
        lock (_lock)
        {
            var room = Room(connection);
            if (room.IsQuick) HostRoom(connection);
            if (room.Phase != "Complete") throw new InvalidOperationException("Мачът още не е приключил.");
            room.Match = null;
            room.Deadline = null;
            room.LastCall = null;
            room.HadBot = false;
            room.Leaver = null;
            room.ReadyForNext.Clear();
            room.Rematch.Clear();
            Changed(room);
            return room.Code;
        }
    }

    /// <summary>The room a seated connection is in, or null.</summary>
    public string? RoomOf(string connection)
    {
        lock (_lock) return _connections.TryGetValue(connection, out var room) ? room.Code : null;
    }

    /// <summary>The caller's account and their opponent's, for blocking. Both must be signed in.</summary>
    public (Guid Me, Guid Other) AccountTarget(string connection, int seat)
    {
        lock (_lock)
        {
            var room = Room(connection);
            var member = Member(room, connection);
            if (member.UserId is not { } mine) throw new InvalidOperationException("Влез в профила си, за да блокираш или докладваш играчи.");
            if (room.Members.FirstOrDefault(other => other.Seat == seat) is not { IsBot: false, UserId: { } theirs } || theirs == mine)
                throw new InvalidOperationException("Това е възможно само за играч с профил.");
            return (mine, theirs);
        }
    }

    /// <summary>The seated player sending table chat: room code, seat and name. Spectators only read.</summary>
    public (string Code, string Seat, string Name) ChatSender(string connection)
    {
        lock (_lock)
        {
            if (_connections.TryGetValue(connection, out var room) &&
                room.Members.FirstOrDefault(member => !member.IsBot && member.ConnectionId == connection) is { } member)
                return (room.Code, member.Seat.ToString(), member.Name);
            if (_watching.ContainsKey(connection)) throw new InvalidOperationException(TableChat.SpectatorsRead);
            throw new InvalidOperationException("Не си на маса за сантасе.");
        }
    }

    /// <summary>The room whose chat the caller reads: their seat or the room they watch.</summary>
    public string ChatRoom(string connection)
    {
        lock (_lock)
        {
            if (_connections.TryGetValue(connection, out var room)) return room.Code;
            if (_watching.TryGetValue(connection, out var watched)) return watched.Code;
            throw new InvalidOperationException("Не си на маса за сантасе.");
        }
    }

    /// <summary>Everyone who sees the room: seated people and spectators.</summary>
    public IReadOnlyList<string> ViewerConnections(string code)
    {
        lock (_lock)
            return _rooms.TryGetValue(code, out var room)
                ? [.. room.Members.Where(member => !member.IsBot && member.Connected).Select(member => member.ConnectionId).Concat(room.Spectators.Keys)]
                : [];
    }

    public (string Code, SantaseReaction Reaction) SendReaction(string connection, string reaction)
    {
        TableReactions.Validate(reaction);
        lock (_lock)
        {
            var room = Room(connection);
            var member = Member(room, connection);
            if (room.Match is null) throw new InvalidOperationException("Реакциите са само на масата.");
            var now = time.GetUtcNow();
            TableReactions.CheckPremium(reaction, member.PremiumUntil > now);
            if (member.LastReactionAt is { } last && now - last < TableReactions.Interval)
                throw new InvalidOperationException("Изчакай малко преди следващата реакция.");
            member.LastReactionAt = now;
            return (room.Code, new SantaseReaction(member.Seat, reaction));
        }
    }

    /// <summary>
    /// A dropped connection keeps its seat for a reconnect; leaving gives it up. Leaving mid-match loses the match.
    /// The exception is an opponent who has been away for a while: a Normal bot takes the seat then and nothing counts,
    /// so nobody has to wait out every turn of someone who may not come back.
    /// </summary>
    public string? Disconnect(string connection, bool leave = false)
    {
        lock (_lock)
        {
            _queue.RemoveAll(entry => entry.ConnectionId == connection);
            if (!_connections.Remove(connection, out var room)) return null;
            var member = Member(room, connection);
            member.Connected = false;
            member.DisconnectedAt = time.GetUtcNow();
            if (leave)
            {
                var loses = LeavingLoses(room, member);
                if (loses)
                {
                    room.Match!.Forfeit(member.Seat);
                    room.Leaver = member;
                    room.LastCall = null;
                    Record(room);
                    Schedule(room);
                }
                room.Members.Remove(member);
                room.Rematch.Remove(member.Seat.ToString());
                if (room.Match is { Winner: null })
                {
                    room.Members.Add(CreateBot(member.Seat, BotLevel.Normal));
                    room.HadBot = true;
                    room.ReadyForNext.Remove(member.Seat);
                    Schedule(room);
                }
                if (room.HostSeat == member.Seat)
                    room.HostSeat = room.Members.FirstOrDefault(other => !other.IsBot)?.Seat ?? room.HostSeat;
            }
            // Bots never keep a room alive on their own.
            if (room.Members.All(other => other.IsBot)) RemoveRoom(room.Code);
            Changed(room);
            return room.Code;
        }
    }

    /// <summary>Whether leaving now loses the match: it is under way between two people, or it is a cup game.</summary>
    private bool LeavingLoses(SantaseRoom room, SantaseMember member)
    {
        if (room.Match is not { Winner: null } || room.HadBot && room.Cup is null) return false;
        var opponent = room.Members.Single(other => other.Seat != member.Seat);
        return opponent.IsBot || opponent.DisconnectedAt is not { } away || time.GetUtcNow() - away < OpponentAway;
    }

    /// <summary>Runs bot moves, timeouts, the pause between deals and room expiry. Returns the rooms that changed.</summary>
    public IReadOnlyList<string> Tick()
    {
        lock (_lock)
        {
            var changed = new List<string>();
            var now = time.GetUtcNow();
            foreach (var room in _rooms.Values.ToArray())
            {
                try { TickRoom(room, now, changed); }
                catch (Exception error)
                {
                    // One broken room must not stop the others; it is tried again a little later.
                    logger?.LogError(error, "Could not advance Santase room {Code}.", room.Code);
                    room.Deadline = now.AddSeconds(5);
                }
            }
            return changed;
        }
    }

    private void TickRoom(SantaseRoom room, DateTimeOffset now, List<string> changed)
    {
        var humansAway = room.Members.All(member => member.IsBot || !member.Connected);
        if (humansAway && now - room.LastActive >= TimeSpan.FromMinutes(lifecycle.AbandonedMinutes))
        {
            RemoveRoom(room.Code);
            foreach (var member in room.Members.Where(member => !member.IsBot)) _connections.Remove(member.ConnectionId);
            return;
        }
        var host = room.Members.SingleOrDefault(member => member.Seat == room.HostSeat);
        if (host is null || host.IsBot || host.DisconnectedAt is { } away && now - away >= TimeSpan.FromSeconds(30))
        {
            var replacement = room.Members.FirstOrDefault(member => !member.IsBot && member.Connected && member.Seat != room.HostSeat);
            if (replacement is not null)
            {
                room.HostSeat = replacement.Seat;
                room.Version++;
                changed.Add(room.Code);
            }
        }
        // An opponent who went offline takes the offer of a rematch with them, and brings it back if they return.
        if (room.Phase == "Complete" && room.Cup is null && Votes(room).Changed(RematchPeople(room), now))
        {
            room.Version++;
            if (!changed.Contains(room.Code)) changed.Add(room.Code);
        }
        if (room.Deadline is not { } deadline || now < deadline || room.Match is not { } match) return;
        if (room.Phase == "DealOver") StartNextDeal(room);
        else if (room.Phase == "Playing")
        {
            var seat = match.Deal.ToAct;
            var actor = room.Members.Single(member => member.Seat == seat);
            if (actor.IsBot)
            {
                // Bots wait while every human is away.
                if (humansAway) return;
                Apply(room, seat, SantaseBot.Decide(match.Deal.Observe(seat), actor.BotLevel));
            }
            else Apply(room, seat, TimeoutPlay(match.Deal));
        }
        room.Version++;
        if (!changed.Contains(room.Code)) changed.Add(room.Code);
    }

    public IReadOnlyList<(string Connection, SantaseSnapshot Snapshot)> Views(string code)
    {
        lock (_lock)
            return _rooms.TryGetValue(code, out var room)
                ? room.Members.Where(member => !member.IsBot && member.Connected).Concat(room.Spectators.Values)
                    .Select(member => (member.ConnectionId, Snapshot(room, member))).ToArray()
                : [];
    }

    // ---- Quick match ----

    /// <summary>Queues a player. A signed-in player (blocks already loaded) is never paired with someone either side blocked.</summary>
    public QuickQueueStatus FindMatch(string connection, string name, Guid? userId = null) => Enqueue(connection, name, userId, null);

    /// <summary>Queues a signed-in player for the open Santase cup; they are paired only with cup players or a bot.</summary>
    public QuickQueueStatus FindCupMatch(string connection, string name, Guid userId, Cups.CupWindow cup)
    {
        if (cup.Game != "santase" || !cup.IsOpen(time.GetUtcNow())) throw new InvalidOperationException("В момента не се играе турнир.");
        return Enqueue(connection, name, userId, cup);
    }

    private QuickQueueStatus Enqueue(string connection, string name, Guid? userId, Cups.CupWindow? cup)
    {
        name = ValidateName(name);
        lock (_lock)
        {
            if (_queue.Any(entry => entry.ConnectionId == connection))
                throw new InvalidOperationException("Вече търсиш игра.");
            EnsureFree(connection);
            if (_queue.Count >= MaxQueue) throw new InvalidOperationException("Сървърът е пълен. Опитай по-късно.");
            _queue.Add(new QuickEntry(connection, name, time.GetUtcNow(), userId, cup));
            return QueueStatusLocked();
        }
    }

    /// <summary>Leaves the queue. Returns false if the connection was not waiting.</summary>
    public bool CancelMatch(string connection)
    {
        lock (_lock) return _queue.RemoveAll(entry => entry.ConnectionId == connection) > 0;
    }

    public QuickQueueStatus QueueStatus()
    {
        lock (_lock) return QueueStatusLocked();
    }

    public IReadOnlyList<string> QueuedConnections()
    {
        lock (_lock) return _queue.Select(entry => entry.ConnectionId).ToArray();
    }

    /// <summary>Two waiting players get a table at once; one alone gets a Normal bot once they have waited long enough.</summary>
    public IReadOnlyList<SantaseMatchFound> ProcessQuickMatches()
    {
        lock (_lock)
        {
            var found = new List<SantaseMatchFound>();
            while (_queue.Count > 0)
            {
                var now = time.GetUtcNow();
                var picked = QuickGroups.Pick(_queue, 2, (a, b) => a.Cup?.Id != b.Cup?.Id || blocks?.Apart(a.UserId, b.UserId) == true,
                    (first, people) => now >= first.JoinedAt.AddSeconds(timing.QuickMatchSeconds) && people >= (first.Cup?.MinPeople ?? 1));
                if (picked.Count == 0 || _rooms.Count >= lifecycle.MaxRooms) break;
                var group = QuickGroups.Take(_queue, picked);
                var room = NewRoom(isQuick: true);
                var seats = RandomNumberGenerator.GetInt32(2) == 0 ? new[] { 0, 1 } : [1, 0];
                for (var index = 0; index < group.Count; index++)
                {
                    room.Members.Add(new SantaseMember(seats[index], group[index].Name, group[index].ConnectionId) { UserId = group[index].UserId });
                    _connections.Add(group[index].ConnectionId, room);
                }
                if (group.Count == 1) room.Members.Add(CreateBot(seats[1], BotLevel.Normal));
                room.HostSeat = seats[0];
                room.Cup = group[0].Cup;
                StartMatch(room);
                found.Add(new SantaseMatchFound(room.Code, room.Members.Where(member => !member.IsBot)
                    .ToDictionary(member => member.ConnectionId, member => new SantaseSession(member.Token, Snapshot(room, member)))));
            }
            return found;
        }
    }

    private QuickQueueStatus QueueStatusLocked()
    {
        var now = time.GetUtcNow();
        var oldest = _queue.Count > 0 ? _queue[0].JoinedAt : now;
        return new QuickQueueStatus(_queue.Count, oldest.AddSeconds(timing.QuickMatchSeconds), now);
    }

    // ---- Game flow ----

    private void StartMatch(SantaseRoom room)
    {
        room.Match = new SantaseMatch(RandomNumberGenerator.GetInt32(2));
        room.HadBot = room.Members.Any(member => member.IsBot);
        room.Leaver = null;
        Array.Clear(room.ClosedDeals);
        room.LastCall = null;
        room.ReadyForNext.Clear();
        room.Rematch.Clear();
        Schedule(room);
        Changed(room);
    }

    private void StartNextDeal(SantaseRoom room)
    {
        room.Match!.StartNextDeal();
        room.ReadyForNext.Clear();
        room.LastCall = null;
        Schedule(room);
    }

    private void Apply(SantaseRoom room, int seat, SantaseAction action)
    {
        var match = room.Match!;
        var deal = match.Deal;
        match.Apply(action);
        switch (action.Kind)
        {
            case SantaseActionKind.Marriage:
                Call(room, seat, "Marriage", action.Suit!.Value.ToString(), action.Suit == deal.Trump ? 40 : 20);
                break;
            case SantaseActionKind.SwapNine:
                Call(room, seat, "SwapNine");
                break;
            case SantaseActionKind.Close:
                Call(room, seat, "Close");
                break;
            case SantaseActionKind.Declare:
                Call(room, seat, deal.Result?.Reason == SantaseDealEnd.WrongDeclaration ? "WrongDeclaration" : "Declare");
                break;
        }
        if (deal.Result is { } result && deal.ClosedBy == result.Winner) room.ClosedDeals[result.Winner]++;
        if (match.Winner is not null && deal.IsOver) Record(room);
        Schedule(room);
    }

    private static void Call(SantaseRoom room, int seat, string kind, string? suit = null, int points = 0) =>
        room.LastCall = new SantaseCallView(++room.CallCount, seat, kind, suit, points);

    private void Record(SantaseRoom room)
    {
        var match = room.Match!;
        var seats = room.Members.OrderBy(member => member.Seat).Select(member => new MatchSeat(member.Seat,
            member.IsBot ? null : member.UserId, member.Name, member.IsBot, null, member.Seat == match.Winner ? 1 : 2)
            {
                Feats = new Dictionary<Feat, int> { [Feat.ClosedDeal] = room.ClosedDeals[member.Seat] },
                Left = member == room.Leaver,
                // Winning because someone left before a single deal was finished gives nothing, so it can't be arranged for points.
                Counted = member == room.Leaver || room.Leaver is null || match.History.Count > 0
            });
        matches?.Record(new MatchRecord(MatchRecord.Santase, room.HadBot, MatchRecord.Distinct(seats), [.. match.Score]) { Cup = room.Cup });
    }

    private void Schedule(SantaseRoom room)
    {
        var now = time.GetUtcNow();
        room.Deadline = room.Phase switch
        {
            "DealOver" => now.AddSeconds(DealPauseSeconds),
            "Playing" when room.Members.Single(member => member.Seat == room.Match!.Deal.ToAct).IsBot =>
                now.AddSeconds(room.Match!.Deal.LedCard is null ? BotLeadSeconds : BotTurnSeconds),
            "Playing" => now.AddSeconds(room.TurnSeconds),
            _ => null
        };
    }

    /// <summary>A timed-out player plays their cheapest legal card; they never close or declare.</summary>
    private static SantaseAction TimeoutPlay(SantaseDeal deal) => deal.LegalActions()
        .Where(action => action.Kind == SantaseActionKind.Play)
        .OrderBy(action => SantaseCards.Points(action.Card!))
        .ThenBy(action => action.Card!.Suit == deal.Trump)
        .First();

    // ---- Helpers ----

    private SantaseRoom NewRoom(bool isQuick)
    {
        if (_rooms.Count >= lifecycle.MaxRooms) throw new InvalidOperationException("Сървърът е пълен. Опитай по-късно.");
        string code;
        do { code = RandomNumberGenerator.GetString(CodeCharacters, 6); } while (_rooms.ContainsKey(code));
        var now = time.GetUtcNow();
        var room = new SantaseRoom(code) { LastActive = now, CreatedAt = now, IsQuick = isQuick, TurnSeconds = DefaultTurnSeconds() };
        _rooms.Add(code, room);
        return room;
    }

    private int DefaultTurnSeconds() => TurnTimerChoices.Contains(timing.TurnSeconds) ? timing.TurnSeconds : 30;

    private static SantaseMember CreateBot(int seat, BotLevel level) =>
        new(seat, BotNames[seat], $"bot-{Guid.NewGuid():N}") { IsBot = true, BotLevel = level };

    private static BotLevel ParseLevel(string level) =>
        Enum.TryParse<BotLevel>(level, out var parsed) && Enum.IsDefined(parsed) && parsed.ToString() == level
            ? parsed : throw new ArgumentException("Невалидно ниво на бота.");

    private static SantaseAction ParseAction(string kind, string? suit, string? rank)
    {
        Suit ParseSuit() => Enum.TryParse<Suit>(suit, out var parsed) && Enum.IsDefined(parsed) && parsed.ToString() == suit
            ? parsed : throw new ArgumentException("Невалидна боя.");
        return kind switch
        {
            "Play" => SantaseAction.Play(new Card(ParseSuit(),
                Enum.TryParse<Rank>(rank, out var parsed) && Enum.IsDefined(parsed) && parsed.ToString() == rank
                    ? parsed : throw new ArgumentException("Невалидна карта."))),
            "Marriage" => SantaseAction.Marriage(ParseSuit()),
            "SwapNine" => SantaseAction.SwapNine,
            "Close" => SantaseAction.Close,
            "Declare" => SantaseAction.Declare,
            _ => throw new ArgumentException("Непознат ход.")
        };
    }

    private void Changed(SantaseRoom room)
    {
        room.Version++;
        room.LastActive = time.GetUtcNow();
    }

    private SantaseRoom Find(string? code) =>
        _rooms.TryGetValue(code?.Trim().ToUpperInvariant() ?? "", out var room) ? room
            : throw new InvalidOperationException("Масата не е намерена.");

    private SantaseRoom Room(string connection) => _connections.TryGetValue(connection, out var room) ? room
        : throw new InvalidOperationException("Не си на маса за сантасе.");

    private static SantaseMember Member(SantaseRoom room, string connection) =>
        room.Members.Single(member => !member.IsBot && member.ConnectionId == connection);

    private SantaseRoom HostRoom(string connection)
    {
        var room = Room(connection);
        if (Member(room, connection).Seat != room.HostSeat) throw new InvalidOperationException("Само домакинът може да направи това.");
        return room;
    }

    private SantaseRoom LobbyRoom(string connection)
    {
        var room = HostRoom(connection);
        if (room.Match is not null) throw new InvalidOperationException("Настройките се сменят преди началото на играта.");
        return room;
    }

    private void EnsureFree(string connection)
    {
        if (_connections.ContainsKey(connection)) throw new InvalidOperationException("Вече си на маса.");
        if (_queue.Any(entry => entry.ConnectionId == connection)) throw new InvalidOperationException("Вече търсиш игра.");
        // Taking a seat ends any watching.
        if (_watching.Remove(connection, out var watched)) watched.Spectators.Remove(connection);
    }

    private static string ValidateName(string name)
    {
        try { return NameRules.Check(name); }
        catch (ArgumentException error) when (error.Message == NameFilter.Rejected) { throw new ArgumentException("Избери друго име."); }
    }

    private static CardDto Dto(Card card) => new(card.Suit.ToString(), card.Rank.ToString());

    private static SantaseResultView Result(SantaseDealResult result) =>
        new(result.Winner, result.GamePoints, result.Reason.ToString(), result.Points);

    private SantaseSnapshot Snapshot(SantaseRoom room, SantaseMember viewer)
    {
        var match = room.Match;
        var deal = match?.Deal;
        var dealOver = deal?.IsOver == true;
        var seated = viewer.Seat is 0 or 1;
        var players = room.Members.OrderBy(member => member.Seat).Select(member => new SantasePlayerView(
            member.Seat, member.Name, member.Seat == room.HostSeat, member.IsBot || member.Connected, member.IsBot,
            member.IsBot ? member.BotLevel.ToString() : null, member.IsBot ? null : member.Photo,
            member.IsBot ? null : member.Rating,
            deal?.Hand(member.Seat).Count ?? 0, deal?.TricksWon(member.Seat) ?? 0,
            deal is not null && (dealOver || member.Seat == viewer.Seat) ? deal.Points(member.Seat) : null)
            { IsPremium = !member.IsBot && member.PremiumUntil > time.GetUtcNow(), PlayerId = member.IsBot ? null : member.PublicId }).ToArray();

        SantaseDealView? dealView = null;
        if (deal is not null)
        {
            var observation = seated ? deal.Observe(viewer.Seat) : null;
            var legal = observation is { LegalActions.Count: > 0 } && room.Phase == "Playing"
                ? new SantaseLegalView(
                    observation.LegalActions.Where(action => action.Kind == SantaseActionKind.Play).Select(action => Dto(action.Card!)).ToArray(),
                    observation.LegalActions.Where(action => action.Kind == SantaseActionKind.Marriage).Select(action => action.Suit!.Value.ToString()).ToArray(),
                    observation.LegalActions.Contains(SantaseAction.SwapNine),
                    observation.LegalActions.Contains(SantaseAction.Close),
                    observation.LegalActions.Contains(SantaseAction.Declare))
                : null;
            var last = deal.Tricks.Count > 0 ? deal.Tricks[^1] : null;
            dealView = new SantaseDealView(deal.Dealer, deal.Trump.ToString(),
                deal.TrumpCard is { } trumpCard ? Dto(trumpCard) : null, deal.TalonCount, deal.ClosedBy, deal.Leader,
                deal.ToAct, deal.LedCard is { } led ? Dto(led) : null, deal.AnnouncedMarriage?.ToString(),
                last is null ? null : new SantaseTrickView(last.Leader, Dto(last.Lead), Dto(last.Follow), last.Winner),
                deal.Tricks.Count,
                deal.Marriages.Select(marriage => new SantaseMarriageView(marriage.Seat, marriage.Suit.ToString(), marriage.Points)).ToArray(),
                observation?.Hand.Select(Dto).ToArray() ?? [],
                observation?.KnownOpponentCards.Select(Dto).ToArray() ?? [],
                legal,
                deal.Result is { } result ? Result(result) : null);
        }

        return new SantaseSnapshot(room.Version, room.Code, viewer.Seat, room.Phase, players,
            match is null ? [0, 0] : [.. match.Score], SantaseMatch.WinningScore, dealView,
            match?.History.Select(Result).ToArray() ?? [], match?.Winner,
            time.GetUtcNow(), room.Deadline, room.TurnSeconds)
        {
            IsPublic = room.IsPublic,
            RoomName = room.Name,
            IsQuick = room.IsQuick,
            CupId = room.Cup?.Id,
            IsSpectator = !seated,
            MutedSeats = seated && blocks is not null
                ? room.Members.Where(other => !other.IsBot && blocks.HasBlocked(viewer.UserId, other.UserId)).Select(other => other.Seat).ToArray()
                : [],
            SpectatorCount = room.Spectators.Count,
            LastCall = room.LastCall,
            ReadyForNext = room.ReadyForNext.Contains(viewer.Seat),
            LeavingIsALoss = seated && LeavingLoses(room, viewer),
            Rematch = RematchView(room),
            LeftName = room.Leaver?.Name
        };
    }
}
