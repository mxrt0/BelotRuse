using BelotRuse.Api.Accounts;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Bots;
using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using BelotRuse.Game.Tricks;
using System.Security.Cryptography;

namespace BelotRuse.Api.Rooms;

public sealed partial class RoomManager
{
    private const int MaxPlayers = 4;
    private const int DealResultsSeconds = 5;
    private const string CodeCharacters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    private readonly Lock _lock = new();

    private readonly Dictionary<string, List<RoomPlayer>> _rooms = [];
    private readonly Dictionary<string, string> _connectionRooms = [];
    private readonly Dictionary<string, long> _roomVersions = [];
    private readonly Dictionary<string, int> _turnSeconds = [];
    // Rooms the host switched to Classic rules; every other room plays Ruse rules.
    private readonly Dictionary<string, BeloteRuleSet> _ruleSets = [];
    // Rooms whose host changed single rules ("домашни правила"); every other room plays its preset as it is.
    private readonly Dictionary<string, HouseRules> _houseRules = [];
    // Rooms start private (unlisted); the host can list them in the public browser.
    private readonly Dictionary<string, RoomListing> _listings = [];

    public static readonly IReadOnlyList<int> TurnTimerChoices = [5, 8, 10, 15, 20, 30, 45];

    private readonly DealService _dealService;
    private readonly BiddingService _biddingService;
    private readonly TrickService _trickService;
    private readonly ScoringService _scoringService;
    private readonly AnnouncementService _announcementService;
    private readonly DropCardsService _dropCardsService;
    private readonly RuseScoringOptions _scoringOptions;
    // One scoring service per distinct set of options a table has played (at most 8 house-rule combinations).
    private readonly Dictionary<RuseScoringOptions, ScoringService> _scoringByOptions = [];

    private readonly Dictionary<string, MatchScoreboard> _scoreboards = [];
    private readonly Dictionary<string, List<DealRecord>> _dealHistory = [];

    private readonly Dictionary<string, GameState> _games = [];

    private readonly Dictionary<string, (DealScore Score, IReadOnlyList<DealAnnouncement> Announcements)> _lastDealScores = [];
    private readonly Dictionary<string, DropReveal> _dropReveals = [];

    private readonly Dictionary<string, List<PlayerSeat>> _trickWinners = [];
    private readonly Dictionary<string, DateTimeOffset> _deadlines = [];
    private readonly TimeProvider _time;
    private readonly ActionTimingOptions _timing;
    private readonly Dictionary<string, DateTimeOffset> _abandonedSince = [];
    private readonly TimeSpan _abandonedRetention;
    private readonly int _maxRooms;
    private readonly BeloteBot _bot = new();
    private readonly IMatchRecorder _matches;
    // Blocks between signed-in players: kept apart in quick match, and muted for the player who blocked.
    private readonly BlockList? _blocks;
    // Rooms whose current match started with a bot; those results never count in the stats.
    private readonly HashSet<string> _botMatches = [];
    // Who left each current match, by the seat they had. The match is their loss (RecordMatch).
    private readonly Dictionary<string, Dictionary<PlayerSeat, RoomPlayer>> _leavers = [];
    // Spectators watch a room without a seat (connection → room code). They never receive a hand.
    private readonly Dictionary<string, string> _spectators = [];
    public const int MaxSpectators = 8;
    private static readonly TimeSpan HostAway = TimeSpan.FromSeconds(30);
    private readonly ILogger<RoomManager>? _logger;

    /// <summary>Raised under the room lock when a room is gone for good (its table chat goes with it).</summary>
    public event Action<string>? RoomRemoved;

    public RoomManager(
        DealService dealService,
        BiddingService biddingService,
        TrickService trickService,
        ScoringService scoringService,
        AnnouncementService announcementService,
        DropCardsService dropCardsService,
        RuseScoringOptions scoringOptions,
        TimeProvider? timeProvider = null,
        ActionTimingOptions? timingOptions = null,
        RoomLifecycleOptions? lifecycleOptions = null,
        IMatchRecorder? matchRecorder = null,
        BlockList? blocks = null,
        ILogger<RoomManager>? logger = null)
    {
        _logger = logger;
        _matches = matchRecorder ?? new NoMatchRecorder();
        _blocks = blocks;
        _dealService = dealService;
        _biddingService = biddingService;
        _trickService = trickService;
        _scoringService = scoringService;
        _announcementService = announcementService;
        _scoringOptions = scoringOptions;
        _dropCardsService = dropCardsService;
        _time = timeProvider ?? TimeProvider.System;
        _timing = timingOptions ?? new ActionTimingOptions();
        if (_timing.CutSeconds <= 0 || _timing.TurnSeconds <= 0 || _timing.QuickMatchSeconds <= 0)
            throw new ArgumentOutOfRangeException(nameof(timingOptions));
        var lifecycle = lifecycleOptions ?? new RoomLifecycleOptions();
        if (lifecycle.AbandonedMinutes <= 0 || lifecycle.MaxRooms <= 0)
            throw new ArgumentOutOfRangeException(nameof(lifecycleOptions));
        _abandonedRetention = TimeSpan.FromMinutes(lifecycle.AbandonedMinutes);
        _maxRooms = lifecycle.MaxRooms;
    }

    public RoomSnapshot CreateRoom(
        string connectionId,
        string displayName)
    {
        displayName = ValidateName(displayName);

        lock (_lock)
        {
            EnsureNotInRoom(connectionId);

            if (_rooms.Count >= _maxRooms)
                throw new InvalidOperationException("The server has reached its room limit. Try again later.");

            var code = NewRoomCodeLocked();

            _rooms[code] =
            [
                new RoomPlayer(
                    connectionId,
                    displayName,
                    PlayerSeat.North,
                    IsHost: true,
                    ReconnectToken: GenerateReconnectToken())
            ];

            _roomVersions.Add(code, 1);
            _turnSeconds.Remove(code);
            _ruleSets.Remove(code);
            _houseRules.Remove(code);
            _listings[code] = new RoomListing(false, null, _time.GetUtcNow());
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
            if (_games.TryGetValue(code, out var game))
            {
                // A game in progress can only be joined by taking over a bot's seat. Not in a cup or league game,
                // where that would hand its points to someone who never queued for it.
                var botIndex = _cupRooms.ContainsKey(code) ? -1 : players.FindIndex(player => player.IsBot);
                if (botIndex < 0)
                    throw new InvalidOperationException("This game has already started.");

                var seat = players[botIndex].Seat;
                players[botIndex] = new RoomPlayer(connectionId, displayName, seat, IsHost: false,
                    ReconnectToken: GenerateReconnectToken());
                RescheduleCurrentTurn(code, game, seat, nowBot: false);
                _connectionRooms.Add(connectionId, code);
                _abandonedSince.Remove(code);
                IncrementVersion(code);
                return GetSnapshotInternal(code);
            }

            if (players.Count >= MaxPlayers)
            {
                var bot = players.FirstOrDefault(player => player.IsBot);
                if (bot is null) throw new InvalidOperationException("This room is full.");
                players.Remove(bot);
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
                IsHost: false,
                ReconnectToken: GenerateReconnectToken()));

            _connectionRooms.Add(connectionId, code);

            _abandonedSince.Remove(code);
            IncrementVersion(code);

            return GetSnapshotInternal(code);
        }
    }
    /// <summary>The seated player sending table chat: room code, seat and name. Spectators only read.</summary>
    public (string Code, string Seat, string Name) ChatSender(string connectionId)
    {
        lock (_lock)
        {
            if (_connectionRooms.TryGetValue(connectionId, out var code) &&
                _rooms[code].FirstOrDefault(player => player.ConnectionId == connectionId) is { } player)
                return (code, player.Seat.ToString(), player.DisplayName);
            if (_spectators.ContainsKey(connectionId)) throw new InvalidOperationException(TableChat.SpectatorsRead);
            throw new InvalidOperationException("You are not in a room.");
        }
    }

    /// <summary>The room whose chat the caller reads: their seat or the room they watch.</summary>
    public string ChatRoom(string connectionId)
    {
        lock (_lock)
        {
            if (_connectionRooms.TryGetValue(connectionId, out var code)) return code;
            if (_spectators.TryGetValue(connectionId, out var watched)) return watched;
            throw new InvalidOperationException("You are not in a room.");
        }
    }

    public PlayerCallout SendReaction(string connectionId, string reaction)
    {
        TableReactions.Validate(reaction);

        lock (_lock)
        {
            if (!_connectionRooms.TryGetValue(connectionId, out var code) ||
                !_games.TryGetValue(code, out var game) ||
                game.Phase is not (GamePhase.Cutting or GamePhase.Bidding or GamePhase.Playing))
                throw new InvalidOperationException("Reactions are only available at the table.");

            var players = _rooms[code];
            var index = players.FindIndex(player => player.ConnectionId == connectionId && player.IsConnected);
            if (index < 0)
                throw new InvalidOperationException("Reactions are only available at the table.");

            var player = players[index];
            var now = _time.GetUtcNow();
            TableReactions.CheckPremium(reaction, player.PremiumUntil > now);
            if (player.LastReactionAt is { } lastReaction && now - lastReaction < TableReactions.Interval)
                throw new InvalidOperationException("Please wait before sending another reaction.");

            players[index] = player with { LastReactionAt = now };
            return new PlayerCallout(code, player.Seat.ToString(), "Reaction", Reaction: reaction);
        }
    }

    public RoomSnapshot SetBot(string connectionId, string seat, bool enabled)
    {
        if (!Enum.TryParse<PlayerSeat>(seat, out var target) || !Enum.IsDefined(target) || target.ToString() != seat)
            throw new ArgumentException("Невалидно място.", nameof(seat));
        lock (_lock)
        {
            var (code, players) = BotLobby(connectionId);
            var occupant = players.SingleOrDefault(player => player.Seat == target);
            if (occupant is { IsBot: false }) throw new InvalidOperationException("Мястото е заето от играч.");
            if (enabled && occupant is null) players.Add(CreateBot(target));
            if (!enabled && occupant is { IsBot: true }) players.Remove(occupant);
            IncrementVersion(code);
            return GetSnapshotInternal(code);
        }
    }

    /// <summary>Before the game, the host can free the seat of a player who is offline.</summary>
    public RoomSnapshot RemovePlayer(string connectionId, string seat)
    {
        lock (_lock)
        {
            if (!_connectionRooms.TryGetValue(connectionId, out var code))
                throw new InvalidOperationException("You are not in a room.");
            var players = _rooms[code];
            if (!players.Single(player => player.ConnectionId == connectionId).IsHost)
                throw new InvalidOperationException("Само домакинът може да премахва играчи.");
            if (_games.ContainsKey(code)) throw new InvalidOperationException("Местата се освобождават само преди началото на играта.");
            var player = players.SingleOrDefault(player => player.Seat.ToString() == seat);
            if (player is null || player.IsBot || player.IsConnected)
                throw new InvalidOperationException("Само играч извън линия може да бъде премахнат.");
            players.Remove(player);
            IncrementVersion(code);
            return GetSnapshotInternal(code);
        }
    }

    public RoomSnapshot SetAppearance(string connectionId, string avatar, string color)
    {
        if (!Appearance.Avatars.Contains(avatar ?? "") || !Appearance.Colors.Contains(color ?? ""))
            throw new InvalidOperationException("Невалиден аватар или цвят.");
        lock (_lock)
        {
            if (!_connectionRooms.TryGetValue(connectionId, out var code))
                throw new InvalidOperationException("You are not in a room.");
            var players = _rooms[code];
            var index = players.FindIndex(player => player.ConnectionId == connectionId);
            players[index] = players[index] with { Avatar = avatar, Color = color };
            IncrementVersion(code);
            return GetSnapshotInternal(code);
        }
    }

    /// <summary>Where a signed-in player is sitting right now, for their friends' list; null when not at a Belote table.</summary>
    public TableSeat? FindAccount(Guid userId)
    {
        lock (_lock)
        {
            foreach (var (code, players) in _rooms)
                if (players.FirstOrDefault(player => player.UserId == userId && !player.IsBot && player.IsConnected) is { } player)
                    return new TableSeat(TableSeat.Belote, code, player.DisplayName, player.Photo, _games.ContainsKey(code), _quickRooms.Contains(code));
            return null;
        }
    }

    /// <summary>Links the caller's seat to a signed-in account (photo and results), or back to a guest.</summary>
    public RoomSnapshot SetAccount(string connectionId, PlayerAccount? account)
    {
        lock (_lock)
        {
            if (!_connectionRooms.TryGetValue(connectionId, out var code))
                throw new InvalidOperationException("You are not in a room.");
            var players = _rooms[code];
            var index = players.FindIndex(player => player.ConnectionId == connectionId);
            // A cup seat stays tied to the account that queued for the cup, so a failed token check can't lose its result.
            var userId = account?.UserId ?? (_cupRooms.ContainsKey(code) ? players[index].UserId : null);
            // The account's own name, not the one the browser sent. A seat already linked to it keeps its name until the next table.
            var name = account?.Name is { } own && players[index].UserId != account.UserId ? own : players[index].DisplayName;
            var updated = players[index] with { DisplayName = name, Photo = account?.Photo, UserId = userId, Rating = account?.BeloteRating, PremiumUntil = account?.PremiumUntil, PublicId = account?.PublicId };
            if (updated == players[index]) return GetSnapshotInternal(code);
            players[index] = updated;
            IncrementVersion(code);
            return GetSnapshotInternal(code);
        }
    }

    public RoomSnapshot SetBotLevel(string connectionId, string seat, string level)
    {
        if (!Enum.TryParse<PlayerSeat>(seat, out var target) || !Enum.IsDefined(target) || target.ToString() != seat)
            throw new ArgumentException("Невалидно място.", nameof(seat));
        if (!Enum.TryParse<BotLevel>(level, out var botLevel) || !Enum.IsDefined(botLevel) || botLevel.ToString() != level)
            throw new InvalidOperationException("Невалидна трудност.");
        lock (_lock)
        {
            var (code, players) = BotLobby(connectionId);
            var index = players.FindIndex(player => player.Seat == target && player.IsBot);
            if (index < 0) throw new InvalidOperationException("На това място няма бот.");
            players[index] = players[index] with { BotLevel = botLevel };
            IncrementVersion(code);
            return GetSnapshotInternal(code);
        }
    }

    public RoomSnapshot FillWithBots(string connectionId)
    {
        lock (_lock)
        {
            var (code, players) = BotLobby(connectionId);
            foreach (var seat in Enum.GetValues<PlayerSeat>())
                if (players.All(player => player.Seat != seat)) players.Add(CreateBot(seat));
            IncrementVersion(code);
            return GetSnapshotInternal(code);
        }
    }

    private (string Code, List<RoomPlayer> Players) BotLobby(string connectionId)
    {
        if (!_connectionRooms.TryGetValue(connectionId, out var code))
            throw new InvalidOperationException("You are not in a room.");
        var players = _rooms[code];
        if (!players.Single(player => player.ConnectionId == connectionId).IsHost)
            throw new InvalidOperationException("Само домакинът може да добавя и премахва ботове.");
        if (_games.ContainsKey(code))
            throw new InvalidOperationException("Ботовете се избират преди началото на играта.");
        return (code, players);
    }

    private static RoomPlayer CreateBot(PlayerSeat seat)
    {
        string[] names = ["Бот Х", "Бот Игрек", "Бот Зет", "Бот У"];
        return new RoomPlayer($"bot-{Guid.NewGuid():N}", names[(int)seat], seat, false, "")
        { IsBot = true };
    }

    public RoomSnapshot ChooseSeat(string connectionId, string seat)
    {
        if (!Enum.TryParse<PlayerSeat>(seat, out var target) || !Enum.IsDefined(target) || target.ToString() != seat)
            throw new ArgumentException("Invalid lobby seat.", nameof(seat));

        lock (_lock)
        {
            if (!_connectionRooms.TryGetValue(connectionId, out var code))
                throw new InvalidOperationException("You are not in a room.");
            if (_games.ContainsKey(code))
                throw new InvalidOperationException("Teams cannot be changed after the game starts.");

            var players = _rooms[code];
            var index = players.FindIndex(p => p.ConnectionId == connectionId);
            var player = players[index];
            if (player.Seat == target) return GetSnapshotInternal(code);

            // Exchange seats, preserving each player's identity, host role and reconnect token.
            var occupied = players.FindIndex(p => p.Seat == target);
            if (occupied >= 0) players[occupied] = players[occupied] with { Seat = player.Seat };
            players[index] = player with { Seat = target };
            IncrementVersion(code);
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

            if (roomPlayers.Any(p => !p.IsConnected))
            {
                throw new InvalidOperationException(
                    "All four players must be connected to start.");
            }

            if (_games.ContainsKey(code))
            {
                throw new InvalidOperationException(
                    "This room already has a game in progress.");
            }

            return StartGameLocked(code, requester.Seat);
        }
    }


    public RoomSnapshot SetListing(string connectionId, bool isPublic, string? name)
    {
        name = RoomNames.Normalize(name);
        lock (_lock)
        {
            if (!_connectionRooms.TryGetValue(connectionId, out var code))
                throw new InvalidOperationException("You are not in a room.");
            if (!_rooms[code].Single(player => player.ConnectionId == connectionId).IsHost)
                throw new InvalidOperationException("Only the host can change who can find the room.");
            if (_quickRooms.Contains(code))
                throw new InvalidOperationException("Quick match tables can't be listed.");
            var created = _listings.TryGetValue(code, out var listing) ? listing.CreatedAt : _time.GetUtcNow();
            _listings[code] = new RoomListing(isPublic, name, created);
            IncrementVersion(code);
            return GetSnapshotInternal(code);
        }
    }

    /// <summary>Whether a room with this (upper-case) code exists, for the room directory.</summary>
    public bool HasRoom(string code)
    {
        lock (_lock) return _rooms.ContainsKey(code);
    }

    public IReadOnlyList<PublicRoomView> ListPublicRooms()
    {
        lock (_lock)
        {
            var rooms = new List<(PublicRoomView, DateTimeOffset)>();
            foreach (var (code, listing) in _listings)
            {
                if (!listing.IsPublic || !_rooms.TryGetValue(code, out var players)) continue;
                if (!players.Any(player => !player.IsBot && player.IsConnected)) continue;
                var host = players.FirstOrDefault(player => player.IsHost && !player.IsBot)
                    ?? players.First(player => !player.IsBot);
                var bots = players.Count(player => player.IsBot);
                var inGame = _games.ContainsKey(code);
                // The same rules JoinRoom applies: a free seat or a bot to replace, and only a bot once playing.
                var joinable = inGame ? bots > 0 : players.Count < MaxPlayers || bots > 0;
                rooms.Add((new PublicRoomView(code, listing.Name, host.DisplayName, players.Count - bots, bots,
                    MaxPlayers, inGame, joinable) 
                {
                    RuleSet = RuleSetNameFor(code),
                    Players = PublicRoomView.Order(players.Select(player => new PublicSeatView(player.DisplayName, player == host, player.IsBot)
                    {
                        Photo = player.IsBot ? null : player.Photo,
                        Avatar = player.IsBot ? null : player.Avatar ?? Appearance.DefaultAvatar(player.Seat),
                        Color = player.IsBot ? null : player.Color ?? Appearance.DefaultColor(player.Seat)
                    }))
                }, listing.CreatedAt));
            }
            return RoomNames.Order(rooms);
        }
    }

    private int TurnSecondsFor(string code) =>
        _turnSeconds.TryGetValue(code, out var seconds) ? seconds : _timing.TurnSeconds;

    private BeloteRuleSet RuleSetFor(string code) =>
        _ruleSets.TryGetValue(code, out var ruleSet) ? ruleSet : BeloteRuleSet.Ruse;

    private HouseRules HouseRulesFor(string code) =>
        _houseRules.TryGetValue(code, out var rules) ? rules : RuleSets.Defaults(RuleSetFor(code));

    private bool IsCustom(string code) => _houseRules.ContainsKey(code);

    // "ruse", "classic", or "custom" once the host has changed single rules; recorded with matches and shown in listings.
    private string RuleSetNameFor(string code) => IsCustom(code) ? "custom" : RuleSets.Name(RuleSetFor(code));

    // The configured Ruse options with the table's house rules applied.
    private RuseScoringOptions OptionsFor(HouseRules rules) => RuleSets.Build(rules, _scoringOptions);

    // Plain Ruse tables use the injected service; every other combination gets its own, built once.
    private ScoringService ScoringFor(GameState state)
    {
        var options = OptionsFor(state.HouseRules);
        if (options == _scoringOptions) return _scoringService;
        if (!_scoringByOptions.TryGetValue(options, out var service))
        {
            service = new ScoringService(new RuseScoringRules(options), _announcementService);
            _scoringByOptions[options] = service;
        }
        return service;
    }

    public RoomSnapshot SetRuleSet(string connectionId, string ruleSet)
    {
        lock (_lock)
        {
            if (!_connectionRooms.TryGetValue(connectionId, out var code))
                throw new InvalidOperationException("You are not in a room.");
            if (!_rooms[code].Single(player => player.ConnectionId == connectionId).IsHost)
                throw new InvalidOperationException("Само домакинът може да избира правилата.");
            if (_games.ContainsKey(code))
                throw new InvalidOperationException("Правилата се избират преди началото на играта.");
            if (_quickRooms.Contains(code))
                throw new InvalidOperationException("Бързата игра е по русенски правила.");
            if (!RuleSets.TryParse(ruleSet, out var chosen))
                throw new InvalidOperationException("Невалидни правила.");

            if (chosen == BeloteRuleSet.Ruse) _ruleSets.Remove(code);
            else _ruleSets[code] = chosen;
            // A preset brings its own defaults; single changes start again from them.
            _houseRules.Remove(code);
            IncrementVersion(code);
            return GetSnapshotInternal(code);
        }
    }

    /// <summary>
    /// Changes one house rule: "kertik" and "fourAces" take 0 or 1, "capot" takes 44 or 35.
    /// The table stays on its preset; it counts as custom while any rule differs from the preset's default.
    /// </summary>
    public RoomSnapshot SetHouseRule(string connectionId, string rule, int value)
    {
        lock (_lock)
        {
            if (!_connectionRooms.TryGetValue(connectionId, out var code))
                throw new InvalidOperationException("You are not in a room.");
            if (!_rooms[code].Single(player => player.ConnectionId == connectionId).IsHost)
                throw new InvalidOperationException("Само домакинът може да избира правилата.");
            if (_games.ContainsKey(code))
                throw new InvalidOperationException("Правилата се избират преди началото на играта.");
            if (_quickRooms.Contains(code))
                throw new InvalidOperationException("Бързата игра е по русенски правила.");

            var current = HouseRulesFor(code);
            var changed = rule switch
            {
                "kertik" when value is 0 or 1 => current with { Kertik = value == 1 },
                "fourAces" when value is 0 or 1 => current with { FourAcesInNoTrump = value == 1 },
                "capot" when HouseRules.ValidCapot(value) => current with { NoTrumpCapot = value },
                _ => throw new InvalidOperationException("Невалидни правила.")
            };

            if (changed == RuleSets.Defaults(RuleSetFor(code))) _houseRules.Remove(code);
            else _houseRules[code] = changed;
            IncrementVersion(code);
            return GetSnapshotInternal(code);
        }
    }

    public RoomSnapshot SetTurnTimer(string connectionId, int seconds)
    {
        lock (_lock)
        {
            if (!_connectionRooms.TryGetValue(connectionId, out var code))
                throw new InvalidOperationException("You are not in a room.");
            if (!_rooms[code].Single(player => player.ConnectionId == connectionId).IsHost)
                throw new InvalidOperationException("Само домакинът може да променя времето за ход.");
            if (_games.ContainsKey(code))
                throw new InvalidOperationException("Времето за ход се избира преди началото на играта.");
            if (!TurnTimerChoices.Contains(seconds))
                throw new InvalidOperationException("Невалидно време за ход.");

            _turnSeconds[code] = seconds;
            IncrementVersion(code);
            return GetSnapshotInternal(code);
        }
    }

    private double GetActionDurationSeconds(string code, GameState state, bool isBot = false)
    {
        var duration = state.Phase switch
        {
        GamePhase.Cutting => _timing.CutSeconds,
        GamePhase.Bidding when state.HighestBid == ContractType.AllTrump &&
            _biddingService.GetAvailableBids(state, state.CurrentPlayerSeat).Actions.SequenceEqual(["Pass"]) => 0.35,
        GamePhase.Playing when state.GetPlayer(state.CurrentPlayerSeat).Hand.Count == 1 => 0.35,
            _ => TurnSecondsFor(code)
        };
        return isBot ? Math.Min(duration, 1.1) : duration;
    }

    private void SetActionDeadline(string code, GameState state, double pauseSeconds = 0)
    {
        if (state.Phase is GamePhase.Cutting or GamePhase.Bidding or GamePhase.Playing)
            _deadlines[code] = _time.GetUtcNow().AddSeconds(pauseSeconds + GetActionDurationSeconds(code, state,
                _rooms[code].Single(player => player.Seat == state.CurrentPlayerSeat).IsBot));
        else _deadlines.Remove(code);
    }

    // When a seat switches between a human and a bot on its own turn, keep the elapsed time
    // but swap the remaining allowance for the new occupant's.
    private void RescheduleCurrentTurn(string code, GameState state, PlayerSeat seat, bool nowBot)
    {
        if (state.CurrentPlayerSeat != seat ||
            state.Phase is not (GamePhase.Cutting or GamePhase.Bidding or GamePhase.Playing) ||
            !_deadlines.TryGetValue(code, out var deadline))
            return;

        var human = GetActionDurationSeconds(code, state);
        var bot = GetActionDurationSeconds(code, state, isBot: true);
        var adjusted = deadline.AddSeconds(nowBot ? bot - human : human - bot);
        var now = _time.GetUtcNow();
        _deadlines[code] = adjusted < now ? now : adjusted;
    }

    private void EnsureActionOnTime(string code)
    {
        if (_deadlines.TryGetValue(code, out var deadline) && _time.GetUtcNow() >= deadline)
            throw new InvalidOperationException("Your action time has expired.");
    }

    public IReadOnlyDictionary<string, GameSnapshot> CutDeck(string connectionId, int position)
    {
        lock (_lock)
        {
            if (!_connectionRooms.TryGetValue(connectionId, out var code) || !_games.TryGetValue(code, out var state))
                throw new InvalidOperationException("There is no active game for this connection.");
            EnsureActionOnTime(code);
            var player = _rooms[code].Single(p => p.ConnectionId == connectionId);
            return CutDeckLocked(code, state, player.Seat, position);
        }
    }

    private IReadOnlyDictionary<string, GameSnapshot> CutDeckLocked(string code, GameState state, PlayerSeat seat, int position)
    {
        _dealService.CutAndDeal(state, seat, position);
        SetActionDeadline(code, state, pauseSeconds: 3);
        IncrementVersion(code);
        return CreatePrivateSnapshots(code, state);
    }

    private IReadOnlyDictionary<string, GameSnapshot> StartGameLocked(string code, PlayerSeat dealerSeat)
    {
        var gamePlayers = _rooms[code]
            .Select(player => new GamePlayer(
                Guid.NewGuid(),
                player.DisplayName,
                player.Seat))
            .ToArray();

        var state = _dealService.CreateInitialDeal(
            gamePlayers,
            dealerSeat, requireCut: true, ruleSet: RuleSetFor(code), houseRules: HouseRulesFor(code));

        _games.Add(code, state);
        SetActionDeadline(code, state);
        _scoreboards.Add(
            code,
            new MatchScoreboard(OptionsFor(HouseRulesFor(code))));
        _dealHistory[code] = [];
        _dealLogs[code] = new DealLog();
        _trickWinners.Add(code, []);
        if (_rooms[code].Any(player => player.IsBot)) _botMatches.Add(code);
        else _botMatches.Remove(code);

        IncrementVersion(code);

        return CreatePrivateSnapshots(code, state);
    }

    /// <summary>Forgets everything about a room. Every per-room dictionary must be cleared here.</summary>
    private void RemoveRoomLocked(string code)
    {
        RecordAbandonedMatch(code);
        RemoveGameLocked(code);
        _rooms.Remove(code);
        _roomVersions.Remove(code);
        _abandonedSince.Remove(code);
        _turnSeconds.Remove(code);
        _ruleSets.Remove(code);
        _houseRules.Remove(code);
        _listings.Remove(code);
        _quickRooms.Remove(code);
        _cupRooms.Remove(code);
        RoomRemoved?.Invoke(code);
    }

    /// <summary>Forgets a room's match, keeping its players and settings.</summary>
    private void RemoveGameLocked(string code)
    {
        _games.Remove(code);
        _scoreboards.Remove(code);
        _dealHistory.Remove(code);
        _dealLogs.Remove(code);
        _lastDealScores.Remove(code);
        _dropReveals.Remove(code);
        _trickWinners.Remove(code);
        _deadlines.Remove(code);
        _botMatches.Remove(code);
        _leavers.Remove(code);
        _rematches.Remove(code);
    }

    /// <summary>A host away for 30 seconds hands the room to someone who is here, so the others can go on. Returns the rooms that changed.</summary>
    private List<string> ReplaceAbsentHostsLocked()
    {
        var changed = new List<string>();
        var now = _time.GetUtcNow();
        foreach (var (code, players) in _rooms)
        {
            var host = players.FindIndex(player => player.IsHost);
            if (host < 0 || players[host].IsConnected || now - players[host].DisconnectedAt < HostAway) continue;
            var next = players.FindIndex(player => !player.IsBot && player.IsConnected);
            if (next < 0) continue;
            players[host] = players[host] with { IsHost = false };
            players[next] = players[next] with { IsHost = true };
            changed.Add(code);
        }
        foreach (var code in changed) IncrementVersion(code);
        return changed;
    }

    public IReadOnlyList<TimedRoomUpdate> ProcessExpiredActions()
    {
        lock (_lock)
        {
            var updates = new List<TimedRoomUpdate>();
            foreach (var (code, since) in _abandonedSince.ToArray())
            {
                if (_time.GetUtcNow() - since < _abandonedRetention) continue;
                RemoveRoomLocked(code);
            }
            updates.AddRange(ReplaceAbsentHostsLocked().Select(code => new TimedRoomUpdate(new RoomChanged(code, _roomVersions[code]), null)));
            updates.AddRange(ProcessRematchesLocked().Select(code => new TimedRoomUpdate(new RoomChanged(code, _roomVersions[code]), null)));
            foreach (var (code, deadline) in _deadlines.ToArray())
            {
                try { if (ExpireTurnLocked(code, deadline) is { } update) updates.Add(update); }
                catch (Exception error)
                {
                    // One broken room must not stop the others; it is tried again a little later.
                    _logger?.LogError(error, "Could not process an expired turn in Belote room {Code}.", code);
                    _deadlines[code] = _time.GetUtcNow().AddSeconds(5);
                }
            }
            return updates;
        }
    }

    private TimedRoomUpdate? ExpireTurnLocked(string code, DateTimeOffset deadline)
    {
        if (_time.GetUtcNow() < deadline || !_games.TryGetValue(code, out var state)) return null;
        var player = _rooms[code].Single(p => p.Seat == state.CurrentPlayerSeat);
        if (player.IsBot && _abandonedSince.ContainsKey(code)) return null;
        PlayerCallout? callout = null;
        var additionalCallouts = new List<PlayerCallout>();
        // Bots, and humans who have dropped off, get the bot's judgment rather than a blind default.
        var automatic = player.IsBot || !player.IsConnected;
        switch (state.Phase)
        {
            case GamePhase.Cutting:
                CutDeckLocked(code, state, player.Seat, RandomNumberGenerator.GetInt32(1, 32));
                break;
            case GamePhase.Bidding:
                var bid = automatic ? ChooseBotBid(state, player.Seat, player.BotLevel) : new BidRequest("Pass");
                callout = SubmitBidLocked(code, state, player, bid).Callout;
                break;
            case GamePhase.Playing:
                var request = automatic ? ChooseBotPlay(state, player.Seat, player.BotLevel) : DefaultTimeoutPlay(state, player.Seat);
                var played = SubmitCardLocked(code, state, player, request);
                foreach (var declaration in played.Announcements)
                    additionalCallouts.Add(new PlayerCallout(code, declaration.Seat, declaration.Kind,
                        CardCount: declaration.Cards.Count, Version: played.Version));
                if (played.PublicState.BeloteAnnounced)
                    additionalCallouts.Add(new PlayerCallout(code, player.Seat.ToString(), "Belote", Version: played.Version));
                break;
            case GamePhase.Scoring:
                StartNextDealLocked(code, state);
                break;
            default:
                _deadlines.Remove(code);
                return null;
        }
        return new TimedRoomUpdate(new RoomChanged(code, _roomVersions[code]), callout)
        { AdditionalCallouts = additionalCallouts };
    }

    private BidRequest ChooseBotBid(GameState state, PlayerSeat seat, BotLevel level)
    {
        var available = _biddingService.GetAvailableBids(state, seat);
        var choice = _bot.ChooseBid(state.GetPlayer(seat).Hand, seat, state.HighestBid,
            state.HighestBidderSeat, available.Actions, available.Contracts, level);
        return new BidRequest(choice.Type.ToString(), choice.Contract?.ToString());
    }

    private CardPlayRequest DefaultTimeoutPlay(GameState state, PlayerSeat seat)
    {
        var card = _trickService.GetLegalCards(state, seat)[0];
        return new CardPlayRequest(card.Suit.ToString(), card.Rank.ToString());
    }

    private CardPlayRequest ChooseBotPlay(GameState state, PlayerSeat seat, BotLevel level)
    {
        var view = new BotObservation(seat, state.GetPlayer(seat).Hand.ToArray(),
            state.Players.ToDictionary(player => player.Seat, player => player.Hand.Count),
            state.Contract!.Value, state.ContractOwnerSeat!.Value, state.CurrentTrick,
            state.CompletedTricks, state.AnnouncementClaims);
        var card = _bot.ChooseCard(view, _trickService.GetLegalCards(state, seat), level: level);
        var announcements = _bot.ChooseAnnouncements(_announcementService.GetAvailableAnnouncements(state, seat));
        var belote = _announcementService.CanDeclareBelote(state, seat, card);
        return new CardPlayRequest(card.Suit.ToString(), card.Rank.ToString(), belote,
            announcements.Select(claim => new AnnouncementRequest(claim.Kind.ToString(),
                claim.Suit?.ToString(), claim.StartingRank?.ToString(), claim.Rank?.ToString())).ToArray());
    }

    public void DropRemaining(string connectionId)
    {
        lock (_lock)
        {
            if (!_connectionRooms.TryGetValue(
                connectionId, out var code))
            {
                throw new InvalidOperationException(
                    "You are not in a room.");
            }

            if (!_games.TryGetValue(code, out var state))
            {
                throw new InvalidOperationException(
                    "There is no active game.");
            }

            var players = _rooms[code];

            var actor = players.Single(
                player => player.ConnectionId == connectionId);

            if (players.Any(player => !player.IsConnected))
            {
                throw new InvalidOperationException(
                    "All players must be connected to drop cards.");
            }

            if (!_dropCardsService.CanDrop(state, actor.Seat))
            {
                throw new InvalidOperationException(
                    "Your remaining cards are not guaranteed to win.");
            }

            EnsureActionOnTime(code);
            var hands = state.Players.Select(player => new RevealedHand(
                player.Seat.ToString(), player.Hand.Select(card =>
                    new CardDto(card.Suit.ToString(), card.Rank.ToString())).ToArray())).ToArray();

            while (state.Phase == GamePhase.Playing)
            {
                var currentSeat = state.CurrentPlayerSeat;

                var currentPlayer = players.Single(
                    player => player.Seat == currentSeat);

                var legalCards = _trickService.GetLegalCards(state, currentSeat);

                if (legalCards.Count == 0)
                {
                    throw new InvalidOperationException(
                        "No legal card is available.");
                }

                var card = legalCards[0];

                SubmitCardLocked(
                    code, state, currentPlayer,
                    new CardPlayRequest(
                        card.Suit.ToString(),
                        card.Rank.ToString()));
            }

            // Publish the hands only once the accepted drop has finished scoring.
            var revealEnds = _time.GetUtcNow().AddSeconds(4);
            _dropReveals[code] = new DropReveal(actor.Seat.ToString(), hands, revealEnds);
            if (_scoreboards[code].Winner is null)
                _deadlines[code] = revealEnds.AddSeconds(DealResultsSeconds);
        }
    }

    public RoomSnapshot ReturnToLobby(string connectionId)
    {
        lock (_lock)
        {
            if (!_connectionRooms.TryGetValue(connectionId, out var code))
                throw new InvalidOperationException("You are not in a room.");

            var player = _rooms[code].Single(p => p.ConnectionId == connectionId);
            // A finished table is anyone's to take back; the others keep their results until they follow.
            if (!player.IsHost && _quickRooms.Contains(code))
                throw new InvalidOperationException("Only the host can return everyone to the lobby.");

            if (!_games.TryGetValue(code, out var game) ||
                game.Phase != GamePhase.Scoring || _scoreboards[code].Winner is null)
                throw new InvalidOperationException("The match has not finished.");

            if (_dropReveals.TryGetValue(code, out var reveal) && _time.GetUtcNow() < reveal.EndsAtUtc)
                throw new InvalidOperationException("Wait for the revealed hands before returning to the lobby.");

            RemoveGameLocked(code);

            IncrementVersion(code);
            return GetSnapshotInternal(code);
        }
    }

    public NextDealResult StartNextDeal(string connectionId)
    {
        lock (_lock)
        {
            if (!_connectionRooms.TryGetValue(connectionId, out var code))
            {
                throw new InvalidOperationException(
                    "You are not in a room.");
            }

            if (!_games.TryGetValue(code, out var oldState))
            {
                throw new InvalidOperationException(
                    "There is no active game.");
            }

            var player = _rooms[code].Single(
                p => p.ConnectionId == connectionId);

            if (!player.IsHost)
            {
                throw new InvalidOperationException(
                    "Only the host can start the next deal.");
            }

            if (oldState.Phase != GamePhase.Scoring)
            {
                throw new InvalidOperationException(
                    "The current deal has not finished.");
            }

            if (_dropReveals.TryGetValue(code, out var reveal) && _time.GetUtcNow() < reveal.EndsAtUtc)
                throw new InvalidOperationException("Wait for the revealed hands before starting the next deal.");

            var scoreboard = _scoreboards[code];

            if (scoreboard.Winner is not null)
            {
                throw new InvalidOperationException(
                    "The match has already finished.");
            }

            var newState = StartNextDealLocked(code, oldState);
            return new NextDealResult(
                CreateBiddingSnapshot(code, newState),
                CreatePrivateSnapshots(code, newState));
        }
    }

    private GameState StartNextDealLocked(string code, GameState oldState)
    {
        var nextDealer = oldState.DealerSeat.NextCounterClockwise();
        var newState = _dealService.CreateInitialDeal(
            oldState.Players.ToArray(), nextDealer, requireCut: true, ruleSet: oldState.RuleSet, houseRules: oldState.HouseRules);

        _games[code] = newState;
        SetActionDeadline(code, newState);
        _lastDealScores.Remove(code);
        _dropReveals.Remove(code);
        _trickWinners[code].Clear();
        ClearBids(code);
        IncrementVersion(code);
        return newState;
    }

    private void RecordMatch(string code, TeamId winners, MatchScoreboard scoreboard)
    {
        var leavers = _leavers.GetValueOrDefault(code);
        SaveMatch(code, scoreboard, _rooms[code].Select(player =>
        {
            if (leavers?.GetValueOrDefault(player.Seat) is { } leaver) return LeaverSeat(leaver);
            var won = player.Seat.GetTeam() == winners;
            // With a bot in for someone who left, a win counts and a loss doesn't.
            return new MatchSeat((int)player.Seat, player.IsBot ? null : player.UserId, player.DisplayName, player.IsBot,
                (int)player.Seat.GetTeam(), won ? 1 : 2) { Feats = FeatsOf(code, player.Seat.GetTeam()), Counted = won || leavers is null };
        }));
    }

    /// <summary>A match nobody finished is still a loss for those who left it. The others get no result at all.</summary>
    private void RecordAbandonedMatch(string code)
    {
        if (!_leavers.TryGetValue(code, out var leavers) || !_scoreboards.TryGetValue(code, out var scoreboard) || scoreboard.Winner is not null) return;
        SaveMatch(code, scoreboard, _rooms[code].Select(player => leavers.TryGetValue(player.Seat, out var leaver)
            ? LeaverSeat(leaver)
            : new MatchSeat((int)player.Seat, null, player.DisplayName, player.IsBot, (int)player.Seat.GetTeam(), 2) { Counted = false }));
    }

    private static MatchSeat LeaverSeat(RoomPlayer leaver) =>
        new((int)leaver.Seat, leaver.UserId, leaver.DisplayName, false, (int)leaver.Seat.GetTeam(), 2) { Left = true };

    /// <summary>
    /// Whether leaving now is saved as a loss for this seat: the match isn't over, people started it (or it is a cup game),
    /// and nobody has already left from this seat.
    /// </summary>
    private bool LeavingCounts(string code, PlayerSeat seat) =>
        _scoreboards.TryGetValue(code, out var scoreboard) && scoreboard.Winner is null &&
        (!_botMatches.Contains(code) || _cupRooms.ContainsKey(code)) &&
        _leavers.GetValueOrDefault(code)?.ContainsKey(seat) != true;

    private void SaveMatch(string code, MatchScoreboard scoreboard, IEnumerable<MatchSeat> seats)
    {
        _matches.Record(new MatchRecord(MatchRecord.Belote, _botMatches.Contains(code), MatchRecord.Distinct(seats),
            [scoreboard.NorthSouthScore, scoreboard.WestEastScore]) { RuleSet = RuleSetNameFor(code), Cup = _cupRooms.GetValueOrDefault(code) });
    }

    private void RecordDeal(string code, GameState state, DealScore score, MatchScoreboard scoreboard)
    {
        var history = _dealHistory[code];
        history.Add(new DealRecord(
            Number: history.Count + 1,
            DealerSeat: state.DealerSeat.ToString(),
            Contract: state.Contract!.Value.ToString(),
            CallerSeat: state.ContractOwnerSeat!.Value.ToString(),
            Multiplier: state.ContractMultiplier,
            Outcome: score.Outcome.ToString(),
            IsCapot: score.IsCapot,
            NorthSouthDelta: score.NorthSouthDelta,
            WestEastDelta: score.WestEastDelta,
            NorthSouthKertik: score.NorthSouthKertikPenalty,
            WestEastKertik: score.WestEastKertikPenalty,
            HangingPointsAdded: score.HangingPointsAdded,
            HangingPointsAwarded: score.HangingPointsAwarded,
            HangingAwardedTo: score.HangingPointsAwarded > 0 ? score.WinningTeam?.ToString() : null,
            NorthSouthTotal: scoreboard.NorthSouthScore,
            WestEastTotal: scoreboard.WestEastScore,
            PendingHangingPoints: scoreboard.PendingHangingPoints));
    }

    private GameSnapshot CreateGameSnapshot(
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

        var actionDuration = GetActionDurationSeconds(code, state,
            _rooms[code].Single(player => player.Seat == state.CurrentPlayerSeat).IsBot);
        var scheduledAt = _deadlines.TryGetValue(code, out var deadline) ? (DateTimeOffset?)deadline : null;
        var actionDeadline = state.Phase == GamePhase.Scoring ? null : scheduledAt;
        return new GameSnapshot(
            RoomCode: code,
            YourSeat: viewingSeat.ToString(),
            Phase: state.Phase.ToString(),
            DealerSeat: state.DealerSeat.ToString(),
            CurrentPlayerSeat: state.CurrentPlayerSeat.ToString(),
            Players: publicPlayers,
            YourHand: privateHand)
        {
            ActionDeadlineUtc = actionDeadline,
            ActionStartsUtc = actionDeadline?.AddSeconds(-actionDuration),
            NextDealAtUtc = state.Phase == GamePhase.Scoring ? scheduledAt : null,
            ServerTimeUtc = _time.GetUtcNow(),
            ActionDurationSeconds = (int)Math.Ceiling(actionDuration)
        };
    }

    private static TrickSnapshot CreateTrickSnapshot(
    IReadOnlyList<PlayedCard> plays,
    PlayerSeat? winnerSeat = null)
    {
        return new TrickSnapshot(
            Plays: plays
                .Select(play => new PlayedCardInfo(
                    Seat: play.Seat.ToString(),
                    Card: new CardDto(
                        play.Card.Suit.ToString(),
                        play.Card.Rank.ToString())))
                .ToArray(),
            WinnerSeat: winnerSeat?.ToString());
    }

    private static MatchScoreSnapshot CreateMatchScoreSnapshot(
        MatchScoreboard scoreboard)
    {
        return new MatchScoreSnapshot(
            NorthSouthScore: scoreboard.NorthSouthScore,
            WestEastScore: scoreboard.WestEastScore,
            PendingHangingPoints: scoreboard.PendingHangingPoints,
            MatchWinner: scoreboard.Winner?.ToString());
    }

    private IReadOnlyDictionary<string, GameSnapshot> CreatePrivateSnapshots(
    string code,
    GameState state)
    {
        return _rooms[code].Where(player => !player.IsBot).ToDictionary(
            player => player.ConnectionId,
            player => CreateGameSnapshot(
                code,
                state,
                player.Seat));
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

    public CardPlaySubmissionResult SubmitCard(
    string connectionId,
    CardPlayRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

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
                    "No game is running in this room.");
            }

            var roomPlayer = _rooms[code].Single(player => player.ConnectionId == connectionId);
            EnsureActionOnTime(code);
            return SubmitCardLocked(code, state, roomPlayer, request);
        }
    }

    private CardPlaySubmissionResult SubmitCardLocked(string code, GameState state, RoomPlayer roomPlayer, CardPlayRequest request)
    {
        if (state.Phase != GamePhase.Playing)
        {
            throw new InvalidOperationException(
                "Cards can only be played during the Playing phase.");
        }

        var card = ParseCard(request);
        var announcements = ResolvePlayAnnouncements(state, roomPlayer.Seat, request.Announcements);

        var result = _trickService.PlayCard(
            state,
            roomPlayer.Seat,
            card,
            request.AnnounceBelote,
            announcements);

        TrickSnapshot? currentTrick = null;
        TrickSnapshot? completedTrick = null;

        if (state.CurrentTrick is { } activeTrick)
        {
            currentTrick = CreateTrickSnapshot(activeTrick.Plays);
        }

        if (result.TrickCompleted)
        {
            if (result.TrickWinner is not PlayerSeat winner)
            {
                throw new InvalidOperationException(
                    "Completed trick has no winner.");
            }

            _trickWinners[code].Add(winner);

            var finishedTrick = state.CompletedTricks[^1];

            completedTrick = CreateTrickSnapshot(
                finishedTrick.Plays,
                winner);
        }

        var scoreboard = _scoreboards[code];
        DealScore? dealScore = null;

        if (result.DealCompleted)
        {
            var bonuses = _announcementService.GetScoringBonuses(state);
            dealScore = ScoringFor(state).Score(state, bonuses);

            if (dealScore.Outcome != ContractOutcome.Hanging)
                dealScore = dealScore with { HangingPointsAwarded = scoreboard.PendingHangingPoints };

            scoreboard.Apply(dealScore);
            RecordDeal(code, state, dealScore, scoreboard);
            CountFeats(code, state, dealScore);
            if (scoreboard.Winner is { } winners) RecordMatch(code, winners, scoreboard);

            var declarations = state.AnnouncementClaims
                .OrderBy(claim => claim.Kind)
                .Select(claim => CreateDealAnnouncement(
                    claim.Seat, claim.Points, claim.Cards, isBelote: false,
                    isCanceled: state.Contract != ContractType.NoTrump && !bonuses.Any(bonus => !bonus.IsBelote &&
                        bonus.AwardedToSeat == claim.Seat && bonus.Cards.SequenceEqual(claim.Cards))));
            var belotes = bonuses.Where(bonus => bonus.IsBelote)
                .Select(bonus => CreateDealAnnouncement(
                    bonus.AwardedToSeat, bonus.Points, bonus.Cards, isBelote: true, isCanceled: false));
            _lastDealScores[code] = (dealScore, declarations.Concat(belotes).ToArray());
            RememberDeal(code, state, _lastDealScores[code].Announcements);
        }

        var publicUpdate = new TrickUpdate(
            RoomCode: code,
            Phase: state.Phase.ToString(),
            CurrentPlayerSeat: state.CurrentPlayerSeat.ToString(),
            LastPlay: new PlayedCardInfo(
                roomPlayer.Seat.ToString(),
                new CardDto(
                    card.Suit.ToString(),
                    card.Rank.ToString())),
            CurrentTrick: currentTrick,
            CompletedTrick: completedTrick,
            CompletedTrickCount: state.CompletedTricks.Count,
            DealCompleted: result.DealCompleted,
            DealScore: dealScore,
            MatchScore: CreateMatchScoreSnapshot(scoreboard),
            BeloteAnnounced: request.AnnounceBelote);

        SetActionDeadline(code, state, pauseSeconds: result.TrickCompleted && !result.DealCompleted ? 2 : 0);
        // Allow the final trick to be collected before the results countdown.
        if (result.DealCompleted && scoreboard.Winner is null)
            _deadlines[code] = _time.GetUtcNow().AddSeconds(3 + DealResultsSeconds);
        var privateSnapshot = CreateGameSnapshot(
            code,
            state,
            roomPlayer.Seat);

        IncrementVersion(code);

        return new CardPlaySubmissionResult(
            publicUpdate,
            privateSnapshot)
        {
            Version = _roomVersions[code],
            Announcements = announcements.Select(item => new AnnouncementUpdate(
                code, roomPlayer.Seat.ToString(), item.Kind.ToString(),
                item.Cards.Select(card => new CardDto(card.Suit.ToString(), card.Rank.ToString())).ToArray(),
                item.Points)).ToArray()
        };
    }

    private IReadOnlyList<AvailableAnnouncement> ResolvePlayAnnouncements(
        GameState state, PlayerSeat seat, IReadOnlyList<AnnouncementRequest>? requests)
    {
        if (requests is null or { Count: 0 }) return [];

        var available = _announcementService.GetAvailableAnnouncements(state, seat);
        if (requests.Count > available.Count)
            throw new InvalidOperationException("Invalid card declarations.");

        var selected = new List<AvailableAnnouncement>();
        var used = new HashSet<Card>();
        foreach (var request in requests)
        {
            var match = request?.Kind switch
            {
                "Sequence" => available.FirstOrDefault(a => a.Kind == AnnouncementKind.Sequence &&
                    a.Suit.ToString() == request.Suit && a.StartingRank.ToString() == request.StartingRank),
                "FourOfAKind" => available.FirstOrDefault(a => a.Kind == AnnouncementKind.FourOfAKind &&
                    a.Rank.ToString() == request.Rank),
                _ => null
            };
            if (match is null || match.Cards.Any(card => !used.Add(card)))
                throw new InvalidOperationException("Invalid card declarations.");

            selected.Add(match);
        }

        return selected;
    }

    public BidSubmissionResult SubmitBid(
    string connectionId,
    BidRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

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
                    "No game is running in this room.");
            }

            var roomPlayer = _rooms[code].Single(
                player => player.ConnectionId == connectionId);

            EnsureActionOnTime(code);
            return SubmitBidLocked(code, state, roomPlayer, request);
        }
    }

    private BidSubmissionResult SubmitBidLocked(string code, GameState state, RoomPlayer roomPlayer, BidRequest request)
    {
        if (state.Phase != GamePhase.Bidding)
        {
            throw new InvalidOperationException(
                "The game is not in the bidding phase.");
        }

        var action = ParseBidAction(request);

        var result = _biddingService.SubmitAction(
            state,
            roomPlayer.Seat,
            action);
        LogBid(code, roomPlayer.Seat, action);

        GameState updatedState = state;

        switch (result.Outcome)
        {
            case BiddingOutcome.InProgress:
                break;

            case BiddingOutcome.ContractAccepted:
                break;

            case BiddingOutcome.RedealRequired:
                {
                    var nextDealer = result.NextDealerSeat
                        ?? throw new InvalidOperationException(
                            "The bidding service did not provide a new dealer.");

                    updatedState = _dealService.CreateInitialDeal(
                        state.Players.ToArray(),
                        nextDealer, requireCut: true, ruleSet: state.RuleSet, houseRules: state.HouseRules);

                    _games[code] = updatedState;
                    _trickWinners[code].Clear();
                    ClearBids(code);
                    break;
                }

            default:
                throw new InvalidOperationException(
                    "Unknown bidding outcome.");
        }

        var publicSnapshot = CreateBiddingSnapshot(
            code,
            updatedState);

        SetActionDeadline(code, updatedState, pauseSeconds: result.Outcome switch
        {
            BiddingOutcome.RedealRequired => 1.5,
            BiddingOutcome.ContractAccepted => 3,
            _ => 1
        });
        IReadOnlyDictionary<string, GameSnapshot>? privateSnapshots = null;

        if (result.Outcome is
            BiddingOutcome.ContractAccepted or
            BiddingOutcome.RedealRequired)
        {
            privateSnapshots = CreatePrivateSnapshots(
                code,
                updatedState);
        }

        IncrementVersion(code);

        return new BidSubmissionResult(
            publicSnapshot,
            privateSnapshots)
        {
            Callout = new PlayerCallout(code, roomPlayer.Seat.ToString(),
                action.Type.ToString(), action.Contract?.ToString())
        };
    }

    public AnnouncementUpdate SubmitAnnouncement(
    string connectionId,
    AnnouncementRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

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
                    "No game is running in this room.");
            }

            if (state.Phase != GamePhase.Playing)
            {
                throw new InvalidOperationException(
                    "Announcements can only be declared while playing.");
            }

            var player = _rooms[code].Single(
                p => p.ConnectionId == connectionId);

            if (string.IsNullOrWhiteSpace(request.Kind))
            {
                throw new ArgumentException(
                    "Announcement kind is required.");
            }

            EnsureActionOnTime(code);
            switch (request.Kind.Trim().ToLowerInvariant())
            {
                case "sequence":
                    {
                        var suit = ParseSuit(request.Suit);
                        var startingRank = ParseRank(request.StartingRank);

                        _announcementService.DeclareSequence(
                            state,
                            player.Seat,
                            suit,
                            startingRank);

                        break;
                    }

                case "fourofakind":
                    {
                        var rank = ParseRank(request.Rank);

                        _announcementService.DeclareFourOfAKind(
                            state,
                            player.Seat,
                            rank);

                        break;
                    }

                default:
                    throw new ArgumentException(
                        "Unknown announcement type.");
            }

            // The service has validated and recorded the claim.
            // Read that claim, rather than trusting client-supplied cards.
            var claim = state.AnnouncementClaims[^1];

            IncrementVersion(code);

            return new AnnouncementUpdate(
                RoomCode: code,
                Seat: claim.Seat.ToString(),
                Kind: claim.Kind.ToString(),
                Cards: claim.Cards
                    .Select(card => new CardDto(
                        card.Suit.ToString(),
                        card.Rank.ToString()))
                    .ToArray(),
                Points: claim.Points);
        }
    }

    private static BiddingSnapshot CreateBiddingSnapshot(
    string code,
    GameState state)
    {
        return new BiddingSnapshot(
            RoomCode: code,
            Phase: state.Phase.ToString(),
            DealerSeat: state.DealerSeat.ToString(),
            CurrentPlayerSeat: state.CurrentPlayerSeat.ToString(),
            HighestBid: state.HighestBid?.ToString(),
            HighestBidderSeat: state.HighestBidderSeat?.ToString(),
            ContractMultiplier: state.ContractMultiplier,
            ConsecutivePasses: state.ConsecutivePasses,
            Contract: state.Contract?.ToString(),
            ContractOwnerSeat: state.ContractOwnerSeat?.ToString())
        {
            ContraSeat = state.ContraSeat?.ToString(),
            RecontraSeat = state.RecontraSeat?.ToString(),
            LastActions = state.LastBidActions.ToDictionary(
                entry => entry.Key.ToString(),
                entry => new LastBidActionSnapshot(entry.Value.Type.ToString(), entry.Value.Contract?.ToString()))
        };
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

            if (_games.TryGetValue(code, out var game))
            {
                var leaverIndex = players.FindIndex(player => player.ConnectionId == connectionId);
                var leaver = players[leaverIndex];
                if (LeavingCounts(code, leaver.Seat))
                {
                    if (!_leavers.TryGetValue(code, out var leavers)) _leavers[code] = leavers = [];
                    leavers.Add(leaver.Seat, leaver);
                }

                // The last human closes the game; otherwise a bot keeps the seat and the match going.
                if (players.Count(player => !player.IsBot) <= 1)
                {
                    RemoveRoomLocked(code);
                    return (code, null);
                }

                players[leaverIndex] = CreateBot(leaver.Seat);
                _rematches.GetValueOrDefault(code)?.Remove(leaver.Seat.ToString());
                RescheduleCurrentTurn(code, game, leaver.Seat, nowBot: true);
                if (players.Where(player => !player.IsBot).All(player => !player.IsConnected))
                    _abandonedSince.TryAdd(code, _time.GetUtcNow());
                if (leaver.IsHost)
                {
                    var hostIndex = players.FindIndex(player => !player.IsBot && player.IsConnected);
                    if (hostIndex < 0) hostIndex = players.FindIndex(player => !player.IsBot);
                    players[hostIndex] = players[hostIndex] with { IsHost = true };
                }

                IncrementVersion(code);
                return (code, GetSnapshotInternal(code));
            }

            players.RemoveAll(player =>
                player.ConnectionId == connectionId);
            if (players.All(player => player.IsBot)) players.Clear();
            if (players.Count > 0 && players.Where(player => !player.IsBot).All(player => !player.IsConnected))
                _abandonedSince.TryAdd(code, _time.GetUtcNow());

            if (players.Count == 0)
            {
                RemoveRoomLocked(code);
                return (code, null);
            }

            IncrementVersion(code);

            if (!players.Any(player => player.IsHost))
            {
                var hostIndex = players.FindIndex(player => !player.IsBot);
                players[hostIndex] = players[hostIndex] with { IsHost = true };
            }

            return (code, GetSnapshotInternal(code));
        }
    }

    /// <summary>Starts watching a room, in the lobby or mid-game. Spectators can't act and never see a hand.</summary>
    public RoomSyncSnapshot Spectate(string connectionId, string code)
    {
        code = NormalizeCode(code);
        lock (_lock)
        {
            EnsureNotInRoom(connectionId);
            if (!_rooms.ContainsKey(code))
                throw new InvalidOperationException("Room not found.");
            if (_spectators.Values.Count(watched => watched == code) >= MaxSpectators)
                throw new InvalidOperationException("This room has too many spectators.");
            _spectators.Add(connectionId, code);
            IncrementVersion(code);
            return SyncInternal(code, null);
        }
    }

    /// <summary>Stops watching. Returns the room's code if the caller was a spectator and the room still exists.</summary>
    public string? StopSpectating(string connectionId)
    {
        lock (_lock)
        {
            if (!_spectators.Remove(connectionId, out var code) || !_rooms.ContainsKey(code)) return null;
            IncrementVersion(code);
            return code;
        }
    }

    public RoomSyncSnapshot SyncRoom(string connectionId)
    {
        lock (_lock)
        {
            if (_spectators.TryGetValue(connectionId, out var watched))
            {
                if (_rooms.ContainsKey(watched)) return SyncInternal(watched, null);
                _spectators.Remove(connectionId);
                throw new InvalidOperationException("Room not found.");
            }

            if (!_connectionRooms.TryGetValue(connectionId, out var code))
            {
                throw new InvalidOperationException(
                    "You are not in a room.");
            }

            return SyncInternal(code, _rooms[code].Single(p => p.ConnectionId == connectionId));
        }
    }

    /// <summary>The seats whose players the viewer blocked, so their reactions stay hidden after a reload.</summary>
    private IReadOnlyList<string> MutedSeatsLocked(string code, RoomPlayer? viewer) =>
        viewer?.UserId is null || _blocks is null ? [] :
            _rooms[code].Where(other => !other.IsBot && _blocks.HasBlocked(viewer.UserId, other.UserId)).Select(other => other.Seat.ToString()).ToArray();

    /// <summary>The caller's account and the account at a seat, for blocking that player. Both must be signed in.</summary>
    public (Guid Me, Guid Other) AccountTarget(string connectionId, string seat)
    {
        if (!Enum.TryParse<PlayerSeat>(seat, out var target) || !Enum.IsDefined(target) || target.ToString() != seat)
            throw new ArgumentException("Невалидно място.", nameof(seat));
        lock (_lock)
        {
            if (!_connectionRooms.TryGetValue(connectionId, out var code)) throw new InvalidOperationException("Не си на маса.");
            var players = _rooms[code];
            var me = players.Single(player => player.ConnectionId == connectionId);
            if (me.UserId is not { } mine) throw new InvalidOperationException("Влез в профила си, за да блокираш или докладваш играчи.");
            if (players.FirstOrDefault(player => player.Seat == target) is not { IsBot: false, UserId: { } theirs } || theirs == mine)
                throw new InvalidOperationException("Това е възможно само за играч с профил.");
            return (mine, theirs);
        }
    }

    // A null player is a spectator: they get South's view of the table, minus South's hand and actions.
    private RoomSyncSnapshot SyncInternal(string code, RoomPlayer? player)
    {
        var lobby = GetSnapshotInternal(code);
        var spectator = player is null;
        var seat = player?.Seat ?? PlayerSeat.South;

        if (!_games.TryGetValue(code, out var state))
        {

            return new RoomSyncSnapshot(
                Version: _roomVersions[code],
                YourSeat: seat.ToString(),
                Room: lobby,
                Game: null,
                Bidding: null,
                CurrentTrick: null,
                CompletedTricks: [],
                Announcements: [],
                MatchScore: null,
                LastDealScore: null,
                LegalActions: null)
            { IsSpectator = spectator, MutedSeats = MutedSeatsLocked(code, player) };
        }

        var legalCards = _trickService.GetLegalCards(state, seat);
        var playableCards = legalCards
            .Select(card => new CardDto(
                card.Suit.ToString(),
                card.Rank.ToString()))
            .ToArray();

        var availableBids = _biddingService
            .GetAvailableBids(state, seat);

        var availableAnnouncements = _announcementService
            .GetAvailableAnnouncements(state, seat)
            .Select(item => new AvailableAnnouncementDto(
                Kind: item.Kind.ToString(),
                Suit: item.Suit?.ToString(),
                StartingRank: item.StartingRank?.ToString(),
                Rank: item.Rank?.ToString(),
                Points: item.Points,
                Cards: item.Cards
                    .Select(card => new CardDto(
                        card.Suit.ToString(),
                        card.Rank.ToString()))
                    .ToArray()))
            .ToArray();

        var legalActions = new LegalActionsSnapshot(
            PlayableCards: playableCards,
            AvailableBidActions: availableBids.Actions,
            AvailableContracts: availableBids.Contracts,
            AvailableAnnouncements: availableAnnouncements,
            CanDropRemaining: _rooms[code].All(p => p.IsConnected) &&
                _dropCardsService.CanDrop(state, seat))
        {
            BeloteCards = legalCards.Where(card => _announcementService.CanDeclareBelote(state, seat, card))
                .Select(card => new CardDto(card.Suit.ToString(), card.Rank.ToString())).ToArray()
        };

        var privateGame = CreateGameSnapshot(
            code,
            state,
            seat);
        if (spectator) privateGame = privateGame with { YourHand = [] };

        var bidding = CreateBiddingSnapshot(
            code,
            state);

        TrickSnapshot? currentTrick = null;

        if (state.CurrentTrick is { } trick)
        {
            currentTrick = CreateTrickSnapshot(trick.Plays);
        }

        var winners = _trickWinners[code];

        var completedTricks = state.CompletedTricks
            .Select((trick, index) =>
                CreateTrickSnapshot(
                    trick.Plays,
                    winners[index]))
            .ToArray();

        var announcements = state.AnnouncementClaims
            .Select(claim => new AnnouncementUpdate(
                RoomCode: code,
                Seat: claim.Seat.ToString(),
                Kind: claim.Kind.ToString(),
                Cards: claim.Cards
                    .Select(card => new CardDto(
                        card.Suit.ToString(),
                        card.Rank.ToString()))
                    .ToArray(),
                Points: claim.Points))
            .ToArray();

        var matchScore = CreateMatchScoreSnapshot(
            _scoreboards[code]);

        _lastDealScores.TryGetValue(
            code,
            out var lastDeal);

        if (state.CompletedTricks.Count != winners.Count)
        {
            throw new InvalidOperationException(
                "Completed trick history is inconsistent.");
        }

        return new RoomSyncSnapshot(
            Version: _roomVersions[code],
            YourSeat: seat.ToString(),
            Room: lobby,
            Game: privateGame,
            Bidding: bidding,
            CurrentTrick: currentTrick,
            CompletedTricks: completedTricks,
            Announcements: announcements,
            MatchScore: matchScore,
            LastDealScore: lastDeal.Score,
            LegalActions: spectator ? null : legalActions)
        {
            IsSpectator = spectator,
            LeavingIsALoss = !spectator && player?.UserId is not null && LeavingCounts(code, seat),
            MutedSeats = MutedSeatsLocked(code, player),
            Rematch = RematchViewLocked(code),
            DealAnnouncements = lastDeal.Announcements ?? [],
            DealHistory = _dealHistory.TryGetValue(code, out var history) ? history.ToArray() : [],
            DropReveal = state.Phase == GamePhase.Scoring &&
                _dropReveals.TryGetValue(code, out var reveal) && privateGame.ServerTimeUtc < reveal.EndsAtUtc
                ? reveal : null
        };
    }

    private static DealAnnouncement CreateDealAnnouncement(
        PlayerSeat seat, int points, IReadOnlyList<Card> cards, bool isBelote, bool isCanceled)
    {
        return new DealAnnouncement(
            (int)seat.GetTeam(),
            isBelote,
            points,
            cards.Select(card => new CardDto(card.Suit.ToString(), card.Rank.ToString())).ToArray(),
            isCanceled);
    }

    public (RoomSnapshot Snapshot, string? PreviousConnectionId) Reconnect(
    string connectionId,
    string roomCode,
    string reconnectToken)
    {
        lock (_lock)
        {
            if (_connectionRooms.ContainsKey(connectionId))
            {
                throw new InvalidOperationException(
                    "This connection is already in a room.");
            }

            if (string.IsNullOrWhiteSpace(roomCode) ||
                string.IsNullOrWhiteSpace(reconnectToken))
            {
                throw new ArgumentException(
                    "Room code and reconnect token are required.");
            }

            var code = roomCode.Trim().ToUpperInvariant();

            if (!_rooms.TryGetValue(code, out var players))
            {
                throw new InvalidOperationException(
                    "Room not found.");
            }

            var index = players.FindIndex(p => !p.IsBot &&
                string.Equals(
                    p.ReconnectToken,
                    reconnectToken,
                    StringComparison.Ordinal));

            if (index < 0)
            {
                throw new InvalidOperationException(
                    "Invalid reconnect credentials.");
            }

            var existing = players[index];

            _connectionRooms.Remove(existing.ConnectionId);

            players[index] = existing with
            {
                ConnectionId = connectionId,
                IsConnected = true,
                DisconnectedAt = null
            };

            _connectionRooms.Add(connectionId, code);

            _abandonedSince.Remove(code);
            IncrementVersion(code);

            return (
                GetSnapshotInternal(code),
                existing.IsConnected ? existing.ConnectionId : null);
        }
    }

    public RoomSnapshot? Disconnect(string connectionId)
    {
        lock (_lock)
        {
            if (!_connectionRooms.Remove(connectionId, out var code))
            {
                return null;
            }

            var players = _rooms[code];

            var index = players.FindIndex(
                p => p.ConnectionId == connectionId);

            if (index < 0)
            {
                return null;
            }

            players[index] = players[index] with
            {
                IsConnected = false,
                DisconnectedAt = _time.GetUtcNow()
            };
            if (players.Where(player => !player.IsBot).All(player => !player.IsConnected))
                _abandonedSince.TryAdd(code, _time.GetUtcNow());

            IncrementVersion(code);

            return GetSnapshotInternal(code);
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
                player.IsHost,
                player.IsConnected)
            {
                IsBot = player.IsBot,
                BotLevel = player.IsBot ? player.BotLevel.ToString() : null,
                Avatar = player.IsBot ? Appearance.BotAvatar : player.Avatar ?? Appearance.DefaultAvatar(player.Seat),
                Color = player.Color ?? Appearance.DefaultColor(player.Seat),
                Photo = player.IsBot ? null : player.Photo,
                Rating = player.IsBot ? null : player.Rating,
                IsPremium = !player.IsBot && player.PremiumUntil > _time.GetUtcNow(),
                PlayerId = player.IsBot ? null : player.PublicId
            })
            .ToArray();

        return new RoomSnapshot(
            code,
            publicPlayers,
            CanStart: players.Count == 4 &&
              players.All(p => p.IsConnected) &&
              !_games.ContainsKey(code))
        {
            TurnSeconds = TurnSecondsFor(code),
            IsPublic = _listings.TryGetValue(code, out var listing) && listing.IsPublic,
            RoomName = listing?.Name,
            SpectatorCount = _spectators.Values.Count(watched => watched == code),
            IsQuick = _quickRooms.Contains(code),
            CupId = _cupRooms.GetValueOrDefault(code)?.Id,
            RuleSet = RuleSets.Name(RuleSetFor(code)),
            HouseRules = HouseRulesView.From(HouseRulesFor(code)),
            IsCustomRules = IsCustom(code)
        };
    }

    private static Card ParseCard(CardPlayRequest request)
    {
        if (!Enum.TryParse<Suit>(
                request.Suit,
                ignoreCase: true,
                out var suit) ||
            !Enum.IsDefined(suit))
        {
            throw new ArgumentException(
                "Invalid card suit.");
        }

        if (!Enum.TryParse<Rank>(
                request.Rank,
                ignoreCase: true,
                out var rank) ||
            !Enum.IsDefined(rank))
        {
            throw new ArgumentException(
                "Invalid card rank.");
        }

        return new Card(suit, rank);
    }

    private void IncrementVersion(string code)
    {
        _roomVersions[code]++;
    }

    public RoomChanged GetRoomChange(string code)
    {
        lock (_lock)
        {
            if (!_roomVersions.TryGetValue(code, out var version))
            {
                throw new InvalidOperationException(
                    "Room not found.");
            }

            return new RoomChanged(code, version);
        }
    }

    private string NewRoomCodeLocked()
    {
        string code;
        do code = GenerateRoomCode();
        while (_rooms.ContainsKey(code));
        return code;
    }

    private void EnsureNotInRoom(string connectionId)
    {
        if (_connectionRooms.ContainsKey(connectionId))
        {
            throw new InvalidOperationException(
                "You are already in a room.");
        }
        // Taking a seat ends any watching or waiting; a closed room leaves only a stale entry behind.
        _quickQueue.RemoveAll(entry => entry.ConnectionId == connectionId);
        if (_spectators.Remove(connectionId, out var watched) && _rooms.ContainsKey(watched))
            IncrementVersion(watched);
    }

    private static string ValidateName(string? displayName) => NameRules.Check(displayName);

    private static BidAction ParseBidAction(BidRequest request)
    {
        var action = request.Action?.Trim();

        if (string.IsNullOrWhiteSpace(action))
        {
            throw new ArgumentException(
                "A bidding action is required.");
        }

        if (action.Equals("Pass", StringComparison.OrdinalIgnoreCase))
        {
            RequireNoContract(request);
            return BidAction.Pass();
        }

        if (action.Equals("Contra", StringComparison.OrdinalIgnoreCase))
        {
            RequireNoContract(request);
            return BidAction.Contra();
        }

        if (action.Equals("Recontra", StringComparison.OrdinalIgnoreCase))
        {
            RequireNoContract(request);
            return BidAction.Recontra();
        }

        if (action.Equals("Bid", StringComparison.OrdinalIgnoreCase))
        {
            if (!Enum.TryParse<ContractType>(
                    request.Contract,
                    ignoreCase: true,
                    out var contract) ||
                !Enum.IsDefined(contract))
            {
                throw new ArgumentException(
                    "A valid contract is required for a bid.");
            }

            return BidAction.Bid(contract);
        }

        throw new ArgumentException(
            $"Unknown bidding action: {action}");
    }

    private static void RequireNoContract(BidRequest request)
    {
        if (!string.IsNullOrWhiteSpace(request.Contract))
        {
            throw new ArgumentException(
                "Only Bid actions can specify a contract.");
        }
    }

    private static string NormalizeCode(string? code)
    {
        if (string.IsNullOrWhiteSpace(code))
        {
            throw new ArgumentException("Room code is required.");
        }

        return code.Trim().ToUpperInvariant();
    }

    public string GetReconnectToken(string connectionId)
    {
        lock (_lock)
        {
            if (!_connectionRooms.TryGetValue(connectionId, out var code))
            {
                throw new InvalidOperationException(
                    "You are not in a room.");
            }

            return _rooms[code]
                .Single(p => p.ConnectionId == connectionId)
                .ReconnectToken;
        }
    }

    private static string GenerateReconnectToken()
    {
        return Convert.ToHexString(
            RandomNumberGenerator.GetBytes(32));
    }

    private static string GenerateRoomCode()
    {
        return new string(
            Enumerable.Range(0, 6)
                .Select(_ => CodeCharacters[
                    RandomNumberGenerator.GetInt32(CodeCharacters.Length)])
                .ToArray());
    }

    private static Suit ParseSuit(string? value)
    {
        if (!Enum.TryParse<Suit>(
                value,
                ignoreCase: true,
                out var suit) ||
            !Enum.IsDefined(suit))
        {
            throw new ArgumentException("Invalid suit.");
        }

        return suit;
    }

    private static Rank ParseRank(string? value)
    {
        if (!Enum.TryParse<Rank>(
                value,
                ignoreCase: true,
                out var rank) ||
            !Enum.IsDefined(rank))
        {
            throw new ArgumentException("Invalid rank.");
        }

        return rank;
    }

    public MatchScoreSnapshot GetMatchScore(string connectionId)
    {
        lock (_lock)
        {
            if (!_connectionRooms.TryGetValue(connectionId, out var code))
            {
                throw new InvalidOperationException(
                    "You are not in a room.");
            }

            if (!_scoreboards.TryGetValue(code, out var scoreboard))
            {
                throw new InvalidOperationException(
                    "No active match exists.");
            }

            return CreateMatchScoreSnapshot(scoreboard);
        }
    }
}
