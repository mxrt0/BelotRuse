using System.Reflection;
using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;

namespace BelotRuse.Tests.Rooms;

/// <summary>"Последна ръка": the last finished deal's calls, tricks and declarations.</summary>
[TestFixture]
public sealed class DealReviewTests
{
    private Clock _clock = null!;
    private RoomManager _rooms = null!;
    private string _code = null!;

    private void Create(RuseScoringOptions? options = null)
    {
        _clock = new Clock();
        var deals = new DealService();
        var announcements = new AnnouncementService();
        options ??= new RuseScoringOptions { WinningScore = 100_000 };
        _rooms = new RoomManager(deals, new BiddingService(deals),
            new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(options), announcements),
            announcements, new DropCardsService(), options, _clock);
        _code = _rooms.CreateRoom("host", "Host").Code;
        _rooms.FillWithBots("host");
        _rooms.StartGame("host");
    }

    // The host times out and the bots play until the current deal is scored.
    private RoomSyncSnapshot PlayDeal()
    {
        var snapshot = _rooms.SyncRoom("host");
        if (snapshot.Game!.Phase == "Scoring") StartNextDeal();
        for (var steps = 0; steps < 400; steps++)
        {
            snapshot = _rooms.SyncRoom("host");
            if (snapshot.Game!.Phase == "Scoring") return snapshot;
            Step();
        }
        Assert.Fail("The deal did not finish.");
        return snapshot;
    }

    private void Step()
    {
        _clock.Now = _rooms.SyncRoom("host").Game!.ActionDeadlineUtc!.Value;
        _rooms.ProcessExpiredActions();
    }

    private void StartNextDeal()
    {
        _clock.Now = _rooms.SyncRoom("host").Game!.NextDealAtUtc!.Value;
        _rooms.ProcessExpiredActions();
    }

    [Test]
    public void TheReviewHoldsTheCallsAndTricksOfTheDealThatWasScored()
    {
        Create();
        Assert.That(_rooms.LastDeal("host"), Is.Null, "nothing to review before a deal ends");

        var scored = PlayDeal();
        var review = _rooms.LastDeal("host")!;
        var line = scored.DealHistory.Single();
        Assert.Multiple(() =>
        {
            Assert.That(review.Number, Is.EqualTo(1));
            Assert.That((review.Contract, review.CallerSeat, review.Multiplier, review.DealerSeat),
                Is.EqualTo((line.Contract, line.CallerSeat, line.Multiplier, line.DealerSeat)));

            // The calls: the caller's bid is there, the bidding ends with three passes, and a doubled contract had a contra.
            Assert.That(review.Bids, Does.Contain(new DealReviewBid(line.CallerSeat, "Bid", line.Contract)));
            Assert.That(review.Bids.TakeLast(3).Select(bid => bid.Kind), Is.All.EqualTo("Pass"));
            Assert.That(review.Bids.Any(bid => bid.Kind == "Contra"), Is.EqualTo(line.Multiplier >= 2));
            Assert.That(review.Bids.Any(bid => bid.Kind == "Recontra"), Is.EqualTo(line.Multiplier >= 4));

            // The tricks: what the table saw, each with its winner and no card twice.
            Assert.That(review.Tricks, Is.EqualTo(scored.CompletedTricks).Using<TrickSnapshot>(SameTrick));
            Assert.That(review.Tricks, Has.Count.InRange(1, 8));
            Assert.That(review.Tricks.All(trick => trick.Plays.Count == 4 && trick.WinnerSeat is not null), Is.True);
            var cards = review.Tricks.SelectMany(trick => trick.Plays).Select(play => play.Card).ToArray();
            Assert.That(cards, Is.Unique);
            Assert.That(review.Announcements, Is.EqualTo(scored.DealAnnouncements));
        });
    }

    private static bool SameTrick(TrickSnapshot a, TrickSnapshot b) => a.WinnerSeat == b.WinnerSeat && a.Plays.SequenceEqual(b.Plays);

    [Test]
    public void TheReviewStaysOnTheLastFinishedDealWhileTheNextIsPlayed()
    {
        Create();
        PlayDeal();
        var first = _rooms.LastDeal("host")!;

        StartNextDeal();
        for (var steps = 0; steps < 6 && _rooms.SyncRoom("host").Game!.Phase != "Scoring"; steps++) Step();
        Assert.That(_rooms.LastDeal("host"), Is.SameAs(first), "the next deal's calls never leak into the review");

        PlayDeal();
        var second = _rooms.LastDeal("host")!;
        Assert.That(second.Number, Is.EqualTo(2));
        Assert.That(second.Bids.TakeLast(3).Select(bid => bid.Kind), Is.All.EqualTo("Pass"));
    }

    [Test]
    public void SpectatorsGetTheSameReview()
    {
        Create();
        PlayDeal();
        _rooms.Spectate("watcher", _code);
        Assert.That(_rooms.LastDeal("watcher"), Is.SameAs(_rooms.LastDeal("host")));
        Assert.Throws<InvalidOperationException>(() => _rooms.LastDeal("stranger"));
    }

    [Test]
    public void TheReviewGoesWithARematchAndWithTheRoom()
    {
        Create(new RuseScoringOptions { WinningScore = 1, NoExitOnCapot = false });
        RoomSyncSnapshot finished;
        do finished = PlayDeal(); while (finished.MatchScore!.MatchWinner is null);
        Assert.That(_rooms.LastDeal("host"), Is.Not.Null);

        _clock.Now = _clock.Now.AddSeconds(10);
        _rooms.ReturnToLobby("host");
        Assert.That(_rooms.LastDeal("host"), Is.Null);

        _rooms.StartGame("host");
        PlayDeal();
        _rooms.LeaveRoom("host");
        var logs = (System.Collections.IDictionary)typeof(RoomManager)
            .GetField("_dealLogs", BindingFlags.Instance | BindingFlags.NonPublic)!.GetValue(_rooms)!;
        Assert.That(logs.Contains(_code), Is.False);
    }

    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }
}
