using System.Security.Cryptography;
using BelotRuse.Api.Accounts;
using BelotRuse.Api.Rooms;
using BelotRuse.Game.Poker;

namespace BelotRuse.Api.Poker;

public sealed record PokerCardView(string Rank, string Suit);
public sealed record PokerPlayerView(int Seat, string Name, bool IsHost, bool Connected, int Chips,
    int Bet, bool Folded, bool InHand, int CardCount, IReadOnlyList<PokerCardView> Cards,
    string LastAction, int Won, string? HandName)
{
    public IReadOnlyList<PokerCardView> BestHand { get; init; } = [];
    public IReadOnlyList<PokerCardView> CombinationCards { get; init; } = [];
    public bool IsBot { get; init; }
    public string? Photo { get; init; }
    /// <summary>The address of a signed-in player's page; null for guests and bots.</summary>
    public Guid? PlayerId { get; init; }
}
public sealed record PokerSnapshot(long Version, string Code, int YourSeat, string Phase,
    int StartingChips, int SmallBlind, int BigBlind, IReadOnlyList<PokerPlayerView> Players,
    IReadOnlyList<PokerCardView> Board, int DealerSeat, int? ActorSeat, int Pot, int HandNumber,
    int ToCall, bool CanRaise, int MinimumRaiseTo, int MaximumRaiseTo,
    DateTimeOffset ServerTimeUtc, DateTimeOffset? DeadlineUtc, IReadOnlyList<PokerPotResult> PotResults)
{
    public int BlindLevel { get; init; } = 1;
    public DateTimeOffset? NextBlindUtc { get; init; }
    public int NextSmallBlind { get; init; }
    public bool IsPublic { get; init; }
    public string? RoomName { get; init; }
    public string Variant { get; init; } = nameof(PokerVariant.Holdem);
    // Spectators get YourSeat -1, so only showdown cards are ever shown to them.
    public bool IsSpectator { get; init; }
    public int SpectatorCount { get; init; }
    /// <summary>After a finished game, who wants to play again; null when a rematch isn't offered.</summary>
    public RematchView? Rematch { get; init; }
}
public sealed record PokerSession(string Token, PokerSnapshot Snapshot);

internal sealed class PokerMember(int seat, string name, string connectionId)
{
    public int Seat { get; } = seat;
    public string Name { get; set; } = name;
    public string ConnectionId { get; set; } = connectionId;
    public string Token { get; } = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
    public bool Connected { get; set; } = true;
    public bool Left { get; set; }
    public DateTimeOffset? DisconnectedAt { get; set; }
    public bool IsBot { get; init; }
    // Set by the server from a signed-in player's account; never from what the client sends.
    public string? Photo { get; set; }
    // The signed-in player's account, set alongside Photo. Used only to save results; never sent to clients.
    public Guid? UserId { get; set; }
    public Guid? PublicId { get; set; }
}

internal sealed class PokerRoom(string code)
{
    public string Code { get; } = code;
    public List<PokerMember> Members { get; } = [];
    public int HostSeat { get; set; }
    public int StartingChips { get; set; } = PokerRooms.HoldemDefaults.Chips;
    public int SmallBlind { get; set; } = PokerRooms.HoldemDefaults.Stake;
    public PokerVariant Variant { get; set; }
    public PokerGame? Game { get; set; }
    public long Version { get; set; }
    public DateTimeOffset? Deadline { get; set; }
    public DateTimeOffset LastActive { get; set; }
    public DateTimeOffset? StartedAt { get; set; }
    public int BlindLevel { get; set; } = 1;
    public int StartingPlayers { get; set; }
    public DateTimeOffset? HeadsUpSince { get; set; }
    public int HeadsUpLevels { get; set; }
    // Rooms start private (unlisted); the host can list them in the public browser.
    public bool IsPublic { get; set; }
    public string? Name { get; set; }
    public DateTimeOffset CreatedAt { get; init; }
    // Finishing place per seat, filled in as players are knocked out; 1 is the winner.
    public Dictionary<int, int> Places { get; } = [];
    // Seats that won a showdown with four of a kind or better, for achievements.
    public HashSet<int> BigHands { get; } = [];
    // Votes for playing the finished game again.
    public RematchVotes Rematch { get; } = new();
    // Viewers without a seat, by connection. Their seat is -1, which matches no player.
    public Dictionary<string, PokerMember> Spectators { get; } = [];
}

public sealed class PokerRooms(TimeProvider time, RoomLifecycleOptions lifecycle, IMatchRecorder? matches = null,
    ILogger<PokerRooms>? logger = null)
{
    private readonly Lock _lock = new();
    private readonly Dictionary<string, PokerRoom> _rooms = [];

    /// <summary>Raised under the room lock when a room is gone for good (its table chat goes with it).</summary>
    public event Action<string>? RoomRemoved;

    private void RemoveRoom(string code)
    {
        if (_rooms.Remove(code)) RoomRemoved?.Invoke(code);
    }
    private readonly Dictionary<string, PokerRoom> _connections = [];
    private readonly Dictionary<string, PokerRoom> _watching = [];
    public const int MaxSpectators = 8;
    private const int SpectatorSeat = -1;
    private static readonly string[] Ranks = ["Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Jack", "Queen", "King", "Ace"];
    private static readonly string[] Suits = ["Clubs", "Diamonds", "Hearts", "Spades"];
    private static readonly string[] BotNames = ["Бот Асо", "Бот Поп", "Бот Дама", "Бот Вале", "Бот Десет", "Бот Девет"];
    private const double BotTurnSeconds = 1.1;
    // Blinds double each time a player is knocked out, and every few minutes once it is heads-up.
    private const int HeadsUpLevelMinutes = 3;
    private readonly PokerBot _bot = new();
    private const int MaxSeats = 6;
    // Each variant's starting chips and stake (small blind or ante) for a fresh room.
    internal static readonly (int Chips, int Stake) HoldemDefaults = (2000, 25);
    internal static readonly (int Chips, int Stake) AnteDefaults = (200, 5);
    // The same unambiguous alphabet as Belote codes: about a billion codes, so private rooms stay hard to guess.
    private const string CodeCharacters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    /// <summary>Where a signed-in player is sitting right now, for their friends' list; null when not at a poker table.</summary>
    public TableSeat? FindAccount(Guid userId)
    {
        lock (_lock)
        {
            foreach (var room in _rooms.Values)
                if (room.Members.FirstOrDefault(member => member.UserId == userId && !member.IsBot && !member.Left && member.Connected) is { } member)
                    return new TableSeat(TableSeat.Poker, room.Code, member.Name, member.Photo, room.Game is not null);
            return null;
        }
    }

    public PokerSession Create(string connection, string name)
    {
        lock (_lock)
        {
            EnsureUnseated(connection);
            name = ValidateName(name);
            if (_rooms.Count >= lifecycle.MaxRooms) throw new InvalidOperationException("The server is full.");
            string code;
            do { code = RandomNumberGenerator.GetString(CodeCharacters, 6); } while (_rooms.ContainsKey(code));
            var room = new PokerRoom(code) { LastActive = time.GetUtcNow(), CreatedAt = time.GetUtcNow() };
            var member = new PokerMember(0, name, connection);
            room.Members.Add(member);
            _rooms.Add(code, room);
            _connections.Add(connection, room);
            return new PokerSession(member.Token, Snapshot(room, member));
        }
    }

    public PokerSession Join(string connection, string code, string name)
    {
        lock (_lock)
        {
            EnsureUnseated(connection);
            name = ValidateName(name);
            if (!_rooms.TryGetValue(code?.Trim().ToUpperInvariant() ?? "", out var room))
                throw new InvalidOperationException("Poker room not found.");
            if (room.Game is not null) throw new InvalidOperationException("The game has already started.");
            if (room.Members.Count >= 6)
            {
                var bot = room.Members.FirstOrDefault(member => member.IsBot)
                    ?? throw new InvalidOperationException("The room is full.");
                room.Members.Remove(bot);
            }
            var seat = Enumerable.Range(0, 6).First(seat => room.Members.All(member => member.Seat != seat));
            var player = new PokerMember(seat, name, connection);
            room.Members.Add(player);
            _connections.Add(connection, room);
            Changed(room);
            return new PokerSession(player.Token, Snapshot(room, player));
        }
    }

    public PokerSession Rejoin(string connection, string code, string token)
    {
        lock (_lock)
        {
            EnsureUnseated(connection);
            if (!_rooms.TryGetValue(code ?? "", out var room))
                throw new InvalidOperationException("Poker room not found.");
            var member = room.Members.SingleOrDefault(member => !member.IsBot && !member.Left && member.Token == token);
            if (member is null) throw new InvalidOperationException("Invalid poker session.");
            _connections.Remove(member.ConnectionId);
            member.ConnectionId = connection;
            member.Connected = true;
            member.DisconnectedAt = null;
            _connections.Add(connection, room);
            Changed(room);
            return new PokerSession(member.Token, Snapshot(room, member));
        }
    }

    /// <summary>The seated player sending table chat: room code, seat and name. Spectators only read.</summary>
    public (string Code, string Seat, string Name) ChatSender(string connection)
    {
        lock (_lock)
        {
            if (_connections.TryGetValue(connection, out var room) &&
                room.Members.FirstOrDefault(member => !member.IsBot && !member.Left && member.ConnectionId == connection) is { } member)
                return (room.Code, member.Seat.ToString(), member.Name);
            if (_watching.ContainsKey(connection)) throw new InvalidOperationException(TableChat.SpectatorsRead);
            throw new InvalidOperationException("You are not in a poker room.");
        }
    }

    /// <summary>Everyone who sees the room: seated people and spectators.</summary>
    public IReadOnlyList<string> ViewerConnections(string code)
    {
        lock (_lock)
            return _rooms.TryGetValue(code, out var room)
                ? [.. room.Members.Where(member => !member.IsBot && !member.Left && member.Connected).Select(member => member.ConnectionId).Concat(room.Spectators.Keys)]
                : [];
    }

    /// <summary>The room whose chat the caller reads: their seat or the room they watch.</summary>
    public string ChatRoom(string connection)
    {
        lock (_lock)
        {
            if (_connections.TryGetValue(connection, out var room)) return room.Code;
            if (_watching.TryGetValue(connection, out var watched)) return watched.Code;
            throw new InvalidOperationException("You are not in a poker room.");
        }
    }

    /// <summary>Watches a room without a seat, in the lobby or mid-game.</summary>
    public PokerSnapshot Spectate(string connection, string code)
    {
        lock (_lock)
        {
            EnsureUnseated(connection);
            if (!_rooms.TryGetValue(code?.Trim().ToUpperInvariant() ?? "", out var room))
                throw new InvalidOperationException("Poker room not found.");
            if (room.Spectators.Count >= MaxSpectators) throw new InvalidOperationException("This room has too many spectators.");
            var viewer = new PokerMember(SpectatorSeat, "", connection);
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

    public PokerSnapshot Sync(string connection)
    {
        lock (_lock)
        {
            if (_watching.TryGetValue(connection, out var watched))
            {
                if (_rooms.ContainsKey(watched.Code)) return Snapshot(watched, watched.Spectators[connection]);
                _watching.Remove(connection);
                throw new InvalidOperationException("Poker room not found.");
            }
            var room = Room(connection);
            return Snapshot(room, Member(room, connection));
        }
    }

    public string SetVariant(string connection, string variant)
    {
        if (!Enum.TryParse<PokerVariant>(variant, out var chosen) || !Enum.IsDefined(chosen) || chosen.ToString() != variant)
            throw new ArgumentException("Unknown poker variant.");
        lock (_lock)
        {
            var room = Room(connection);
            RequireHost(room, connection);
            if (room.Game is not null) throw new InvalidOperationException("Settings can only be changed before the game.");
            if (room.Variant == chosen) return room.Code;
            // Untouched settings follow the variant; settings the host picked by hand are kept.
            var (oldDefaults, newDefaults) = chosen == PokerVariant.Ante ? (HoldemDefaults, AnteDefaults) : (AnteDefaults, HoldemDefaults);
            if (room.StartingChips == oldDefaults.Chips && room.SmallBlind == oldDefaults.Stake)
                (room.StartingChips, room.SmallBlind) = newDefaults;
            room.Variant = chosen;
            Changed(room);
            return room.Code;
        }
    }

    public string Configure(string connection, int startingChips, int smallBlind)
    {
        lock (_lock)
        {
            var room = Room(connection);
            RequireHost(room, connection);
            if (room.Game is not null) throw new InvalidOperationException("Settings can only be changed before the game.");
            if (startingChips is < 100 or > 1_000_000 || smallBlind < 1 || smallBlind > startingChips / 4)
                throw new ArgumentException("Starting chips must be between 100 and 1,000,000; the small blind cannot exceed a quarter of the stack.");
            room.StartingChips = startingChips;
            room.SmallBlind = smallBlind;
            Changed(room);
            return room.Code;
        }
    }

    /// <summary>Links the caller's seat to a signed-in account (photo and results), or back to a guest.</summary>
    public string SetAccount(string connection, PlayerAccount? account)
    {
        lock (_lock)
        {
            var room = Room(connection);
            var member = room.Members.Single(member => member.ConnectionId == connection && !member.Left);
            // The account's own name, not the one the browser sent. A seat already linked to it keeps its name until the next table.
            var name = account?.Name is { } own && member.UserId != account.UserId ? own : member.Name;
            member.UserId = account?.UserId;
            if (member.Photo != account?.Photo || member.PublicId != account?.PublicId || member.Name != name)
            {
                member.Name = name;
                member.PublicId = account?.PublicId;
                member.Photo = account?.Photo;
                Changed(room);
            }
            return room.Code;
        }
    }

    public string SetListing(string connection, bool isPublic, string? name)
    {
        name = RoomNames.Normalize(name);
        lock (_lock)
        {
            var room = Room(connection);
            RequireHost(room, connection);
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
                if (!room.IsPublic || !room.Members.Any(member => !member.IsBot && !member.Left && member.Connected)) continue;
                var host = room.Members.FirstOrDefault(member => member.Seat == room.HostSeat) ?? room.Members[0];
                var bots = room.Members.Count(member => member.IsBot);
                var humans = room.Members.Count(member => !member.IsBot && !member.Left);
                // Poker is joined only in the lobby: a free seat or a bot to replace.
                var joinable = room.Game is null && (room.Members.Count < MaxSeats || bots > 0);
                rooms.Add((new PublicRoomView(room.Code, room.Name, host.Name, humans, bots, MaxSeats,
                    room.Game is not null, joinable)
                    {
                        Players = PublicRoomView.Order(room.Members.Where(member => !member.Left)
                            .Select(member => new PublicSeatView(member.Name, member == host, member.IsBot) { Photo = member.IsBot ? null : member.Photo }))
                    }, room.CreatedAt));
            }
            return RoomNames.Order(rooms);
        }
    }

    public string Start(string connection)
    {
        lock (_lock)
        {
            var room = Room(connection);
            RequireHost(room, connection);
            if (room.Game is not null) throw new InvalidOperationException("The game has already started.");
            if (room.Members.Count < 2 || room.Members.Any(member => !member.Connected))
                throw new InvalidOperationException("At least two connected players are required.");
            StartGame(room);
            Changed(room);
            return room.Code;
        }
    }

    private void StartGame(PokerRoom room)
    {
        room.Game = new PokerGame(room.Members.Select(member => member.Seat), room.StartingChips, room.SmallBlind, room.Variant);
        room.StartedAt = time.GetUtcNow();
        room.StartingPlayers = room.Members.Count;
        room.HeadsUpSince = null;
        room.HeadsUpLevels = 0;
        room.Places.Clear();
        room.BigHands.Clear();
        room.Rematch.Clear();
        StartHand(room);
        Schedule(room);
    }

    /// <summary>Agrees to play again with the same people, chips and stakes. The game starts once everyone here has agreed.</summary>
    public string Rematch(string connection)
    {
        lock (_lock)
        {
            var room = Room(connection);
            if (room.Game?.Phase != "Complete") throw new InvalidOperationException("The game is not over yet.");
            if (!CanRematch(room)) throw new InvalidOperationException("At least two connected players are required.");
            room.Rematch.Agree(Member(room, connection).Seat.ToString());
            TryRematch(room);
            Changed(room);
            return room.Code;
        }
    }

    /// <summary>The host stops waiting: the game starts with those who agreed, and the others go on watching.</summary>
    public string StartWithout(string connection)
    {
        lock (_lock)
        {
            var room = Room(connection);
            RequireHost(room, connection);
            if (!CanRematch(room) || !RematchView(room)!.CanStartWithout) throw new InvalidOperationException("The game is not over yet.");
            room.Rematch.Agree(room.HostSeat.ToString());
            var silent = room.Members.Where(member => !member.IsBot && !room.Rematch.HasAgreed(member.Seat.ToString())).ToArray();
            if (room.Members.Count - silent.Length < 2) throw new InvalidOperationException("At least two connected players are required.");
            foreach (var member in silent)
            {
                room.Members.Remove(member);
                if (!_connections.Remove(member.ConnectionId)) continue;
                room.Spectators[member.ConnectionId] = new PokerMember(SpectatorSeat, "", member.ConnectionId);
                _watching[member.ConnectionId] = room;
            }
            TryRematch(room);
            Changed(room);
            return room.Code;
        }
    }

    private RematchView? RematchView(PokerRoom room)
    {
        if (!CanRematch(room)) return null;
        room.Rematch.Open(time.GetUtcNow(), quick: false);
        var people = RematchPeople(room);
        var view = room.Rematch.View(people, time.GetUtcNow());
        // Somebody else, or a bot, has to be left to play against.
        var others = room.Members.Count(member => member.IsBot) + people.Count(seat => seat != room.HostSeat.ToString() && room.Rematch.HasAgreed(seat));
        return view with { CanStartWithout = view.CanStartWithout && others > 0 };
    }

    private string[] RematchPeople(PokerRoom room) => room.Members
        .Where(member => !member.Left && RematchVotes.Counts(member.IsBot, member.Connected, member.DisconnectedAt, time.GetUtcNow()))
        .Select(member => member.Seat.ToString()).ToArray();

    private bool CanRematch(PokerRoom room) => room.Game?.Phase == "Complete" &&
        RematchPeople(room).Length + room.Members.Count(member => member.IsBot) >= 2;

    private bool TryRematch(PokerRoom room)
    {
        var people = RematchPeople(room);
        if (!CanRematch(room) || !room.Rematch.Ready(people)) return false;
        // Whoever left or has been gone too long gives up the seat.
        room.Members.RemoveAll(member => !member.IsBot && !people.Contains(member.Seat.ToString()));
        if (room.Members.All(member => member.Seat != room.HostSeat || member.IsBot))
            room.HostSeat = room.Members.First(member => !member.IsBot).Seat;
        StartGame(room);
        return true;
    }

    public string RemoveDisconnectedPlayer(string connection, int seat)
    {
        lock (_lock)
        {
            var room = Room(connection);
            RequireHost(room, connection);
            if (room.Game is not null) throw new InvalidOperationException("Seats can only be removed before the game.");
            var member = room.Members.SingleOrDefault(member => member.Seat == seat);
            if (member is null || member.Connected)
                throw new InvalidOperationException("Only offline players can be removed.");
            room.Members.Remove(member);
            Changed(room);
            return room.Code;
        }
    }

    public string SetBot(string connection, int seat, bool enabled)
    {
        if (seat is < 0 or > 5) throw new ArgumentException("Invalid seat.", nameof(seat));
        lock (_lock)
        {
            var room = BotLobby(connection);
            var occupant = room.Members.SingleOrDefault(member => member.Seat == seat);
            if (occupant is { IsBot: false }) throw new InvalidOperationException("That seat is taken by a player.");
            if (enabled && occupant is null) room.Members.Add(CreateBot(seat));
            if (!enabled && occupant is not null) room.Members.Remove(occupant);
            Changed(room);
            return room.Code;
        }
    }

    public string FillWithBots(string connection)
    {
        lock (_lock)
        {
            var room = BotLobby(connection);
            for (var seat = 0; seat < 6; seat++)
                if (room.Members.All(member => member.Seat != seat)) room.Members.Add(CreateBot(seat));
            Changed(room);
            return room.Code;
        }
    }

    public string Act(string connection, string action, int amount)
    {
        lock (_lock)
        {
            var room = Room(connection);
            if (room.Deadline is { } deadline && deadline <= time.GetUtcNow())
                throw new InvalidOperationException("Your turn has timed out.");
            var game = room.Game ?? throw new InvalidOperationException("The game has not started.");
            game.Act(Member(room, connection).Seat, action, amount);
            Schedule(room);
            Changed(room);
            return room.Code;
        }
    }

    public string ReturnToLobby(string connection)
    {
        lock (_lock)
        {
            var room = Room(connection);
            if (room.Game?.Phase != "Complete") throw new InvalidOperationException("The game is not over yet.");
            room.Members.RemoveAll(member => member.Left);
            room.Game = null;
            room.StartedAt = null;
            room.BlindLevel = 1;
            room.StartingPlayers = 0;
            room.HeadsUpSince = null;
            room.HeadsUpLevels = 0;
            room.Rematch.Clear();
            room.Deadline = null;
            Changed(room);
            return room.Code;
        }
    }

    public string? Disconnect(string connection, bool leave = false)
    {
        lock (_lock)
        {
            if (!_connections.Remove(connection, out var room)) return null;
            var member = Member(room, connection);
            member.Connected = false;
            member.DisconnectedAt = time.GetUtcNow();
            member.Left = leave;
            if (leave) room.Rematch.Remove(member.Seat.ToString());
            if (leave && room.Game is { } game)
            {
                var actor = game.ActorSeat;
                game.FoldLeavingPlayer(member.Seat);
                if (game.ActorSeat != actor || !game.IsBetting) Schedule(room);
            }
            if (leave && room.Game is null) room.Members.Remove(member);
            if (leave && room.HostSeat == member.Seat)
                room.HostSeat = room.Members.FirstOrDefault(other => !other.IsBot && other.Connected && !other.Left)?.Seat
                    ?? room.Members.FirstOrDefault(other => !other.IsBot && !other.Left)?.Seat ?? -1;
            // Bots never keep a room alive on their own.
            if (room.Members.All(other => other.IsBot || other.Left)) RemoveRoom(room.Code);
            Changed(room);
            return room.Code;
        }
    }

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
                    logger?.LogError(error, "Could not advance poker room {Code}.", room.Code);
                    room.Deadline = now.AddSeconds(5);
                }
            }
            return changed;
        }
    }

    private void TickRoom(PokerRoom room, DateTimeOffset now, List<string> changed)
    {
        var humansAway = room.Members.All(member => member.IsBot || !member.Connected);
        if (humansAway &&
            now - room.LastActive >= TimeSpan.FromMinutes(lifecycle.AbandonedMinutes))
        {
            RemoveRoom(room.Code);
            return;
        }
        var host = room.Members.SingleOrDefault(member => member.Seat == room.HostSeat);
        if (host?.DisconnectedAt is { } disconnectedAt && now - disconnectedAt >= TimeSpan.FromSeconds(30))
        {
            var replacement = room.Members.FirstOrDefault(member => !member.IsBot && member.Connected && !member.Left);
            if (replacement is not null)
            {
                room.HostSeat = replacement.Seat;
                room.Version++;
                changed.Add(room.Code);
            }
        }
        // Someone who left or went offline no longer holds the rematch up.
        if (room.Game?.Phase == "Complete") room.Rematch.Open(now, quick: false);
        if (room.Game?.Phase == "Complete" && (TryRematch(room) || room.Rematch.Changed(RematchPeople(room), now)))
        {
            room.Version++;
            if (!changed.Contains(room.Code)) changed.Add(room.Code);
        }
        if (room.Deadline is not { } deadline || now < deadline || room.Game is not { } game) return;
        if (game.IsBetting && game.ActorSeat is { } seat)
        {
            if (IsBot(room, seat))
            {
                // Bots wait while every human is offline, like Belote bots in an abandoned room.
                if (humansAway) return;
                var decision = _bot.Decide(PokerBotObservation.From(game, seat));
                game.Act(seat, decision.Action, decision.Amount);
            }
            else game.Act(seat, game.ToCall(seat) == 0 ? "Check" : "Fold");
        }
        else if (game.Phase == "Results")
        {
            game.RemoveDepartedPlayers(room.Members.Where(member => member.Left).Select(member => member.Seat));
            if (game.Players.Count(player => player.Chips > 0) > 1) StartHand(room);
        }
        Schedule(room);
        room.Version++;
        if (!changed.Contains(room.Code)) changed.Add(room.Code);
    }

    public IReadOnlyList<(string Connection, PokerSnapshot Snapshot)> Views(string code)
    {
        lock (_lock)
            return _rooms.TryGetValue(code, out var room)
                ? room.Members.Where(member => !member.IsBot && member.Connected).Concat(room.Spectators.Values)
                    .Select(member => (member.ConnectionId, Snapshot(room, member))).ToArray()
                : [];
    }

    private void StartHand(PokerRoom room)
    {
        // A level change affects the next deal, never bets already in progress.
        var game = room.Game!;
        var now = time.GetUtcNow();
        var remaining = game.Players.Count(player => player.Chips > 0);
        var knockedOut = Math.Max(0, room.StartingPlayers - remaining);
        if (remaining <= 2) room.HeadsUpSince ??= now;
        room.HeadsUpLevels = room.HeadsUpSince is { } since
            ? (int)Math.Clamp((now - since).TotalMinutes / HeadsUpLevelMinutes, 0, 30) : 0;
        var cap = BlindCap(room);
        var blind = room.SmallBlind;
        room.BlindLevel = 1;
        for (var level = 0; level < knockedOut + room.HeadsUpLevels && blind < cap; level++)
        {
            blind = Math.Min(blind * 2, cap);
            room.BlindLevel++;
        }
        game.StartHand(smallBlind: blind);
    }

    private static int BlindCap(PokerRoom room) =>
        room.StartingChips * Math.Max(room.StartingPlayers, room.Members.Count) / 2;

    private void Schedule(PokerRoom room)
    {
        Settle(room);
        room.Deadline = Deadline(room);
    }

    // After each hand, players left without chips (or who left the table) take the worst open place.
    // Players knocked out in the same hand share it. The last one standing wins and the game is saved once.
    private void Settle(PokerRoom room)
    {
        if (room.Game is not { Phase: "Results" or "Complete" } game || room.Places.ContainsValue(1)) return;
        // Asked again whenever someone leaves between hands; a set counts each winner once.
        room.BigHands.UnionWith(game.Players.Where(player => player.Won > 0 && IsBigHand(player.HandName)).Select(player => player.Seat));
        var open = room.Members.Where(member => !room.Places.ContainsKey(member.Seat)).ToArray();
        var alive = open.Where(member => !member.Left && game.Player(member.Seat).Chips > 0).ToArray();
        foreach (var member in open.Except(alive)) room.Places[member.Seat] = alive.Length + 1;
        if (game.Phase != "Complete" || alive.Length != 1) return;
        room.Places[alive[0].Seat] = 1;
        var seats = room.Members.Select(member => new MatchSeat(member.Seat, member.IsBot ? null : member.UserId,
            member.Name, member.IsBot, null, room.Places[member.Seat])
            { Feats = new Dictionary<Feat, int> { [Feat.BigHand] = room.BigHands.Contains(member.Seat) ? 1 : 0 } });
        matches?.Record(new MatchRecord(MatchRecord.Poker, room.Members.Any(member => member.IsBot), MatchRecord.Distinct(seats)));
    }

    // Hand names are set only at a showdown.
    public static bool IsBigHand(string? name) => name is "Four of a kind" or "Straight flush" or "Royal flush";

    private DateTimeOffset? Deadline(PokerRoom room) => room.Game?.Phase switch
        {
            "Results" => time.GetUtcNow().AddSeconds(6),
            "Complete" => null,
            _ when room.Game?.ActorSeat is { } actor && IsBot(room, actor) => time.GetUtcNow().AddSeconds(BotTurnSeconds),
            _ => time.GetUtcNow().AddSeconds(30)
        };

    private static bool IsBot(PokerRoom room, int seat) => room.Members.Any(member => member.Seat == seat && member.IsBot);
    private PokerRoom BotLobby(string connection)
    {
        var room = Room(connection);
        if (Member(room, connection).Seat != room.HostSeat)
            throw new InvalidOperationException("Only the host can add or remove bots.");
        if (room.Game is not null) throw new InvalidOperationException("Bots are chosen before the game starts.");
        return room;
    }
    private static PokerMember CreateBot(int seat) =>
        new(seat, BotNames[seat], $"bot-{Guid.NewGuid():N}") { IsBot = true };

    private void Changed(PokerRoom room) { room.Version++; room.LastActive = time.GetUtcNow(); }
    private PokerRoom Room(string connection) => _connections.TryGetValue(connection, out var room) ? room
        : throw new InvalidOperationException("You are not in a poker room.");
    private static PokerMember Member(PokerRoom room, string connection) => room.Members.Single(member => member.ConnectionId == connection);
    private static void RequireHost(PokerRoom room, string connection)
    {
        if (Member(room, connection).Seat != room.HostSeat) throw new InvalidOperationException("Only the host can do this.");
    }
    private void EnsureUnseated(string connection)
    {
        if (_connections.ContainsKey(connection)) throw new InvalidOperationException("You are already in a poker room.");
        // Taking a seat ends any watching.
        if (_watching.Remove(connection, out var watched)) watched.Spectators.Remove(connection);
    }
    private static string ValidateName(string name) => NameRules.Check(name);
    private static PokerCardView Card(PokerCard card) => new(Ranks[card.Rank - 2], Suits[card.Suit]);
    private PokerSnapshot Snapshot(PokerRoom room, PokerMember viewer)
    {
        var game = room.Game;
        var actor = game?.ActorSeat == viewer.Seat;
        var players = room.Members.Select(member =>
        {
            var player = game?.Player(member.Seat);
            var cardsVisible = member.Seat == viewer.Seat ||
                (game?.Showdown == true && player?.InHand == true && !player.Folded);
            return new PokerPlayerView(member.Seat, member.Name, room.HostSeat == member.Seat, member.Connected,
                player?.Chips ?? room.StartingChips, player?.RoundBet ?? 0, player?.Folded ?? false,
                player?.InHand ?? false, player?.Cards.Count ?? 0,
                cardsVisible ? player?.Cards.Select(Card).ToArray() ?? [] : [],
                player?.LastAction ?? "", player?.Won ?? 0, cardsVisible ? player?.HandName : null)
            {
                BestHand = cardsVisible ? player?.BestHand.Select(Card).ToArray() ?? [] : [],
                CombinationCards = cardsVisible ? player?.CombinationCards.Select(Card).ToArray() ?? [] : [],
                IsBot = member.IsBot,
                Photo = member.IsBot ? null : member.Photo,
                PlayerId = member.IsBot ? null : member.PublicId
            };
        }).ToArray();
        return new PokerSnapshot(room.Version, room.Code, viewer.Seat, game?.Phase ?? "Lobby",
            room.StartingChips, game?.SmallBlind ?? room.SmallBlind, game?.BigBlind ?? room.SmallBlind * 2, players,
            game?.Board.Select(Card).ToArray() ?? [], game?.DealerSeat ?? -1, game?.ActorSeat,
            game is { IsBetting: false } ? game.AwardedPot : game?.Pot ?? 0, game?.HandNumber ?? 0,
            actor ? game!.ToCall(viewer.Seat) : 0, actor && game!.CanRaise(viewer.Seat),
            actor ? game!.MinimumRaiseTo : 0, actor ? game!.Player(viewer.Seat).Chips + game.Player(viewer.Seat).RoundBet : 0,
            time.GetUtcNow(), room.Deadline, game?.PotResults.ToArray() ?? [])
        {
            BlindLevel = room.BlindLevel,
            IsPublic = room.IsPublic,
            Variant = room.Variant.ToString(),
            RoomName = room.Name,
            IsSpectator = viewer.Seat == SpectatorSeat,
            SpectatorCount = room.Spectators.Count,
            Rematch = RematchView(room),
            NextSmallBlind = Math.Min((game?.SmallBlind ?? room.SmallBlind) * 2, BlindCap(room)),
            NextBlindUtc = game is not null && game.Phase != "Complete" && game.SmallBlind < BlindCap(room) &&
                room.HeadsUpSince is { } headsUp
                ? headsUp.AddMinutes((room.HeadsUpLevels + 1) * HeadsUpLevelMinutes) : null
        };
    }
}
