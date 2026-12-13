using System.Reflection;
using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;

namespace BelotRuse.Tests.Rooms;

[TestFixture]
public sealed class DealHistoryTests
{
    private Clock _clock = null!;
    private RoomManager _rooms = null!;
    private string _code = null!;

    private T Field<T>(string name) => (T)typeof(RoomManager)
        .GetField(name, BindingFlags.Instance | BindingFlags.NonPublic)!.GetValue(_rooms)!;
    private GameState State => Field<Dictionary<string, GameState>>("_games")[_code];

    private void Create(RuseScoringOptions? options = null)
    {
        _clock = new Clock();
        var deals = new DealService();
        var announcements = new AnnouncementService();
        options ??= new RuseScoringOptions();
        _rooms = new RoomManager(deals, new BiddingService(deals),
            new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(options), announcements),
            announcements, new DropCardsService(), options, _clock);
        _code = _rooms.CreateRoom("host", "Host").Code;
        _rooms.FillWithBots("host");
        _rooms.StartGame("host");
    }

    // Lets the host time out and the bots play until the current deal is scored.
    private RoomSyncSnapshot PlayDeal()
    {
        var snapshot = _rooms.SyncRoom("host");
        if (snapshot.Game!.Phase == "Scoring")
        {
            Assert.That(snapshot.Game.NextDealAtUtc, Is.Not.Null, "The match is already over, so no further deal follows.");
            _clock.Now = snapshot.Game.NextDealAtUtc!.Value;
            _rooms.ProcessExpiredActions();
        }
        for (var steps = 0; steps < 400; steps++)
        {
            snapshot = _rooms.SyncRoom("host");
            if (snapshot.Game!.Phase == "Scoring") return snapshot;
            _clock.Now = snapshot.Game.ActionDeadlineUtc!.Value;
            _rooms.ProcessExpiredActions();
        }
        Assert.Fail("The deal did not finish.");
        return snapshot;
    }

    [Test]
    public void EachScoredDealAddsALineThatMatchesTheScoreboard()
    {
        // A high target keeps a lucky first deal (big contra or four aces) from ending the match.
        Create(new RuseScoringOptions { WinningScore = 100_000 });
        Assert.That(_rooms.SyncRoom("host").DealHistory, Is.Empty);

        var first = PlayDeal();
        var record = first.DealHistory.Single();
        Assert.Multiple(() =>
        {
            Assert.That(record.Number, Is.EqualTo(1));
            Assert.That(record.Contract, Is.EqualTo(State.Contract.ToString()));
            Assert.That(record.CallerSeat, Is.EqualTo(State.ContractOwnerSeat.ToString()));
            Assert.That(record.Multiplier, Is.EqualTo(State.ContractMultiplier));
            Assert.That(record.DealerSeat, Is.EqualTo(State.DealerSeat.ToString()));
            Assert.That(record.Outcome, Is.EqualTo(first.LastDealScore!.Outcome.ToString()));
            Assert.That(record.NorthSouthTotal, Is.EqualTo(Field<Dictionary<string, MatchScoreboard>>("_scoreboards")[_code].NorthSouthScore));
            Assert.That(record.WestEastTotal, Is.EqualTo(Field<Dictionary<string, MatchScoreboard>>("_scoreboards")[_code].WestEastScore));
        });

        var second = PlayDeal();
        Assert.That(second.DealHistory.Select(line => line.Number), Is.EqualTo(new[] { 1, 2 }));
        // All-pass redeals also rotate the dealer, so the second dealer is whoever dealt the deal that was played.
        Assert.That(second.DealHistory[1].DealerSeat, Is.EqualTo(State.DealerSeat.ToString()));
        Assert.That(second.DealHistory[0], Is.EqualTo(record));
    }

    [Test]
    public void HangingPointsAreShownWhereTheyHangAndWhereTheyLand()
    {
        Create();
        var rules = new RuseScoringRules();
        var scoreboard = Field<Dictionary<string, MatchScoreboard>>("_scoreboards")[_code];
        var record = typeof(RoomManager).GetMethod("RecordDeal", BindingFlags.Instance | BindingFlags.NonPublic)!;
        State.Contract = ContractType.Clubs;
        State.ContractOwnerSeat = PlayerSeat.North;

        var hanging = rules.AllocatePoints(ContractType.Clubs, PlayerSeat.North, 1, 106, 106, null);
        scoreboard.Apply(hanging);
        record.Invoke(_rooms, [_code, State, hanging, scoreboard]);

        var decisive = rules.AllocatePoints(ContractType.Clubs, PlayerSeat.North, 1, 70, 92, null)
            with { HangingPointsAwarded = scoreboard.PendingHangingPoints };
        scoreboard.Apply(decisive);
        record.Invoke(_rooms, [_code, State, decisive, scoreboard]);

        var lines = _rooms.SyncRoom("host").DealHistory;
        Assert.Multiple(() =>
        {
            Assert.That(lines[0].Outcome, Is.EqualTo("Hanging"));
            Assert.That(lines[0].HangingPointsAdded, Is.EqualTo(11));
            Assert.That(lines[0].PendingHangingPoints, Is.EqualTo(11));
            Assert.That(lines[0].WestEastTotal, Is.EqualTo(10));
            Assert.That(lines[0].HangingAwardedTo, Is.Null);

            Assert.That(lines[1].Outcome, Is.EqualTo("Failed"));
            Assert.That(lines[1].NorthSouthKertik, Is.EqualTo(10));
            Assert.That(lines[1].HangingPointsAwarded, Is.EqualTo(11));
            Assert.That(lines[1].HangingAwardedTo, Is.EqualTo("WestEast"));
            Assert.That(lines[1].NorthSouthTotal, Is.EqualTo(-10));
            Assert.That(lines[1].WestEastTotal, Is.EqualTo(37));
            Assert.That(lines[1].PendingHangingPoints, Is.Zero);
        });
    }

    [Test]
    public void ARematchStartsAFreshSheet()
    {
        Create(new RuseScoringOptions { WinningScore = 1, NoExitOnCapot = false });
        RoomSyncSnapshot finished;
        do finished = PlayDeal(); while (finished.MatchScore!.MatchWinner is null);
        Assert.That(finished.DealHistory, Is.Not.Empty);

        _clock.Now = _clock.Now.AddSeconds(10);
        _rooms.ReturnToLobby("host");
        Assert.That(_rooms.SyncRoom("host").DealHistory, Is.Empty);

        _rooms.StartGame("host");
        Assert.That(_rooms.SyncRoom("host").DealHistory, Is.Empty);
    }

    [Test]
    public void TheSheetIsDroppedWithTheRoom()
    {
        Create();
        PlayDeal();
        _rooms.LeaveRoom("host");
        Assert.That(Field<Dictionary<string, List<DealRecord>>>("_dealHistory"), Does.Not.ContainKey(_code));
    }

    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }
}
