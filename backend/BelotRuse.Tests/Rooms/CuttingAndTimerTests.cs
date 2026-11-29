using System.Reflection;
using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;

namespace BelotRuse.Tests.Rooms;

[TestFixture]
public sealed class CuttingAndTimerTests
{
    private FakeClock _clock = null!;
    private RoomManager _rooms = null!;
    private string _code = null!;
    private GameState State => ((Dictionary<string, GameState>)typeof(RoomManager)
        .GetField("_games", BindingFlags.Instance | BindingFlags.NonPublic)!.GetValue(_rooms)!)[_code];

    [SetUp]
    public void SetUp()
    {
        _clock = new FakeClock();
        var deals = new DealService();
        var announcements = new AnnouncementService();
        _rooms = new RoomManager(deals, new BiddingService(deals),
            new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(), announcements),
            announcements, new DropCardsService(), new RuseScoringOptions(), _clock);
        _code = _rooms.CreateRoom("North", "North").Code;
        foreach (var seat in new[] { "West", "South", "East" }) _rooms.JoinRoom(seat, _code, seat);
        _rooms.StartGame("North");
    }

    [Test]
    public void AllTrumpAutomaticallyPassesTeammateAndCompletesRecontra()
    {
        _rooms.CutDeck("East", 16);
        _rooms.SubmitBid("West", new BidRequest("Bid", "AllTrump"));
        Assert.That(_rooms.SyncRoom("South").LegalActions!.AvailableBidActions, Does.Contain("Contra"));
        _rooms.SubmitBid("South", new BidRequest("Pass"));

        var partnerTurn = _rooms.SyncRoom("East");
        Assert.That(partnerTurn.Game!.ActionDeadlineUtc, Is.EqualTo(_clock.GetUtcNow().AddSeconds(1.35)));
        AdvanceToDeadline();
        Assert.That(_rooms.ProcessExpiredActions().Single().Callout!.Seat, Is.EqualTo("East"));
        Assert.That(State.CurrentPlayerSeat, Is.EqualTo(PlayerSeat.North));

        _rooms.SubmitBid("North", new BidRequest("Contra"));
        Assert.That(_rooms.SyncRoom("West").LegalActions!.AvailableBidActions, Does.Contain("Recontra"));
        _rooms.SubmitBid("West", new BidRequest("Recontra"));

        foreach (var seat in new[] { "South", "East", "North" })
        {
            Assert.That(State.CurrentPlayerSeat.ToString(), Is.EqualTo(seat));
            Assert.That(_rooms.SyncRoom(seat).Game!.ActionDeadlineUtc,
                Is.EqualTo(_clock.GetUtcNow().AddSeconds(1.35)));
            AdvanceToDeadline();
            Assert.That(_rooms.ProcessExpiredActions().Single().Callout!.Kind, Is.EqualTo("Pass"));
        }
        Assert.That(State.Phase, Is.EqualTo(GamePhase.Playing));
        Assert.That(State.ContractMultiplier, Is.EqualTo(4));
        Assert.That(State.CurrentPlayerSeat, Is.EqualTo(PlayerSeat.West));
        Assert.That(State.Players.All(player => player.Hand.Count == 8), Is.True);
    }

    [Test]
    public void ReactionsUseTheSendersSeatAndDoNotChangeTheGame()
    {
        var before = _rooms.SyncRoom("West");
        Assert.Throws<ArgumentException>(() => _rooms.SendReaction("West", "arbitrary text"));
        Assert.Throws<InvalidOperationException>(() => _rooms.SendReaction("outsider", "Smile"));

        var reaction = _rooms.SendReaction("West", "OhMy");
        Assert.That(reaction, Is.EqualTo(new PlayerCallout(_code, "West", "Reaction", Reaction: "OhMy")));
        Assert.That(_rooms.SendReaction("East", "Laugh").Seat, Is.EqualTo("East"));
        Assert.That(_rooms.SyncRoom("West").Version, Is.EqualTo(before.Version));
        Assert.That(_rooms.SyncRoom("West").Game!.ActionDeadlineUtc, Is.EqualTo(before.Game!.ActionDeadlineUtc));

        var token = _rooms.GetReconnectToken("West");
        _rooms.Disconnect("West");
        _rooms.Reconnect("West-returned", _code, token);
        Assert.Throws<InvalidOperationException>(() => _rooms.SendReaction("West-returned", "Bravo"));
        _clock.Advance(2);
        Assert.That(_rooms.SendReaction("West-returned", "Bravo").Reaction, Is.EqualTo("Bravo"));
        _clock.Advance(2);
        Assert.That(_rooms.SendReaction("West-returned", "Thanks").Reaction, Is.EqualTo("Thanks"));
        _clock.Advance(2);
        Assert.That(_rooms.SendReaction("West-returned", "KeepItUp").Reaction, Is.EqualTo("KeepItUp"));
        _clock.Advance(2);
        Assert.That(_rooms.SendReaction("West-returned", "WellPlayed").Reaction, Is.EqualTo("WellPlayed"));
        _clock.Advance(2);
        Assert.That(_rooms.SendReaction("West-returned", "RunBot").Reaction, Is.EqualTo("RunBot"));
        foreach (var name in new[] { "ThumbsUp", "Cry", "Balright", "Sorry", "LearnRules", "Ok", "Kidding" })
        {
            _clock.Advance(2);
            Assert.That(_rooms.SendReaction("West-returned", name).Reaction, Is.EqualTo(name));
        }
    }

    [Test]
    public void CuttingHidesEveryHandAndAppliesTheChosenDeckRotation()
    {
        var before = State.CloneForSimulation();
        var original = Enumerable.Range(0, 32).Select(_ => before.DrawNextCard()).ToArray();
        var snapshot = _rooms.SyncRoom("East");
        Assert.That(snapshot.Game!.Phase, Is.EqualTo("Cutting"));
        Assert.That(snapshot.Game.CurrentPlayerSeat, Is.EqualTo("East"));
        Assert.That(snapshot.Game.Players.All(p => p.CardCount == 0), Is.True);
        Assert.That(snapshot.Game.YourHand, Is.Empty);
        Assert.That(snapshot.Game.ActionDeadlineUtc, Is.EqualTo(_clock.GetUtcNow().AddSeconds(15)));
        Assert.Throws<InvalidOperationException>(() => _rooms.CutDeck("West", 13));
        Assert.Throws<ArgumentOutOfRangeException>(() => _rooms.CutDeck("East", 0));
        Assert.Throws<ArgumentOutOfRangeException>(() => _rooms.CutDeck("East", 32));
        Assert.That(_rooms.SyncRoom("East").Version, Is.EqualTo(snapshot.Version));
        _rooms.CutDeck("East", 13);
        var rotated = original.Skip(13).Concat(original.Take(13)).ToArray();
        Assert.That(State.GetPlayer(PlayerSeat.West).Hand,
            Is.EqualTo(rotated.Take(3).Concat(rotated.Skip(12).Take(2))));
        Assert.That(State.UndealtCardCount, Is.EqualTo(12));
        var bidding = _rooms.SyncRoom("West").Game!;
        Assert.That(bidding.ActionStartsUtc, Is.EqualTo(_clock.GetUtcNow().AddSeconds(3)));
        Assert.That(bidding.ActionDeadlineUtc, Is.EqualTo(_clock.GetUtcNow().AddSeconds(33)));
        Assert.Throws<InvalidOperationException>(() => _rooms.CutDeck("East", 16));
    }

    [Test]
    public void ExpiredCutAndBidAreAppliedOnceAndLateRequestsAreRejected()
    {
        _clock.Advance(15);
        Assert.Throws<InvalidOperationException>(() => _rooms.CutDeck("East", 8));
        Assert.That(_rooms.ProcessExpiredActions(), Has.Count.EqualTo(1));
        Assert.That(State.Phase, Is.EqualTo(GamePhase.Bidding));
        Assert.That(_rooms.ProcessExpiredActions(), Is.Empty);
        _clock.Advance(32);
        Assert.That(_rooms.ProcessExpiredActions(), Is.Empty);
        _clock.Advance(1);
        Assert.Throws<InvalidOperationException>(() => _rooms.SubmitBid("West", new BidRequest("Bid", "Clubs")));
        var expired = _rooms.ProcessExpiredActions().Single();
        Assert.That(expired.Callout, Is.EqualTo(new PlayerCallout(_code, "West", "Pass")));
        Assert.That(State.CurrentPlayerSeat, Is.EqualTo(PlayerSeat.South));
        Assert.That(_rooms.ProcessExpiredActions(), Is.Empty);
    }

    [Test]
    public void DisconnectAndReconnectDoNotRestartTheActionClock()
    {
        _rooms.CutDeck("East", 10);
        var deadline = _rooms.SyncRoom("West").Game!.ActionDeadlineUtc;
        var token = _rooms.GetReconnectToken("West");
        _clock.Advance(10);
        _rooms.Disconnect("West");
        _rooms.Reconnect("new-west", _code, token);
        Assert.That(_rooms.SyncRoom("new-west").Game!.ActionDeadlineUtc, Is.EqualTo(deadline));
        _rooms.Disconnect("new-west");
        _clock.Advance(23);
        Assert.That(_rooms.ProcessExpiredActions(), Has.Count.EqualTo(1));
        Assert.That(State.CurrentPlayerSeat, Is.EqualTo(PlayerSeat.South));
    }

    [Test]
    public void AllPassTimeoutsStartAnotherCutWithoutDealingCards()
    {
        _rooms.CutDeck("East", 16);
        for (var i = 0; i < 4; i++) { AdvanceToDeadline(); _rooms.ProcessExpiredActions(); }
        Assert.That(State.Phase, Is.EqualTo(GamePhase.Cutting));
        Assert.That(State.DealerSeat, Is.EqualTo(PlayerSeat.West));
        Assert.That(State.CurrentPlayerSeat, Is.EqualTo(PlayerSeat.North));
        Assert.That(_rooms.SyncRoom("North").Game!.ActionStartsUtc, Is.EqualTo(_clock.GetUtcNow().AddSeconds(1.5)));
        Assert.That(State.Players.All(p => p.Hand.Count == 0), Is.True);
    }

    [Test]
    public void AnnouncementsDoNotExtendTheClockAndTimeoutPlaysALegalCard()
    {
        BeginPlaying();
        var deadline = _rooms.SyncRoom("West").Game!.ActionDeadlineUtc;
        _clock.Advance(10);
        _rooms.SubmitAnnouncement("West", new AnnouncementRequest("Sequence", "Hearts", "Seven", null));
        Assert.That(_rooms.SyncRoom("West").Game!.ActionDeadlineUtc, Is.EqualTo(deadline));
        _clock.Advance(23);
        Assert.Throws<InvalidOperationException>(() => _rooms.SubmitCard("West", new CardPlayRequest("Hearts", "Seven")));
        Assert.That(_rooms.ProcessExpiredActions(), Has.Count.EqualTo(1));
        Assert.That(State.GetPlayer(PlayerSeat.West).Hand, Has.Count.EqualTo(7));
        Assert.That(State.AnnouncementClaims, Has.Count.EqualTo(1));
        Assert.That(State.CurrentPlayerSeat, Is.EqualTo(PlayerSeat.South));
    }

    [Test]
    public void TimeoutSkipsOptionalClaimsAndCanFinishAndScoreAnEntireDeal()
    {
        BeginPlaying();
        for (var i = 0; i < 32; i++) { AdvanceToDeadline(); Assert.That(_rooms.ProcessExpiredActions(), Has.Count.EqualTo(1)); }
        var result = _rooms.SyncRoom("North");
        Assert.That(result.Game!.Phase, Is.EqualTo("Scoring"));
        Assert.That(result.Game.ActionDeadlineUtc, Is.Null);
        Assert.That(result.CompletedTricks, Has.Count.EqualTo(8));
        Assert.That(result.LastDealScore, Is.Not.Null);
        Assert.That(result.Announcements, Is.Empty);
        Assert.That(result.Game.NextDealAtUtc, Is.EqualTo(_clock.GetUtcNow().AddSeconds(8)));
        _clock.Advance(7);
        Assert.That(_rooms.ProcessExpiredActions(), Is.Empty);
        Assert.That(_rooms.SyncRoom("North").Version, Is.EqualTo(result.Version));

        _rooms.Disconnect("North");
        _clock.Advance(1);
        Assert.That(_rooms.ProcessExpiredActions(), Has.Count.EqualTo(1));
        Assert.That(_rooms.ProcessExpiredActions(), Is.Empty);
        var next = _rooms.SyncRoom("West");
        Assert.That(next.Game!.Phase, Is.EqualTo("Cutting"));
        Assert.That(next.Game.DealerSeat, Is.EqualTo("West"));
        Assert.That(next.CompletedTricks, Is.Empty);
        Assert.That(next.MatchScore, Is.EqualTo(result.MatchScore));
    }

    [Test]
    public void LastTrickPlaysAutomaticallyAfterTheCollectionPause()
    {
        BeginPlaying();
        for (var i = 0; i < 28; i++)
        {
            var seat = State.CurrentPlayerSeat.ToString();
            var card = _rooms.SyncRoom(seat).LegalActions!.PlayableCards[0];
            _rooms.SubmitCard(seat, new CardPlayRequest(card.Suit, card.Rank));
        }

        var before = _rooms.SyncRoom("North");
        Assert.That(before.Game!.ActionStartsUtc, Is.EqualTo(_clock.GetUtcNow().AddSeconds(2)));
        Assert.That(before.Game.ActionDeadlineUtc, Is.EqualTo(_clock.GetUtcNow().AddSeconds(2.35)));

        _clock.Advance(2);
        Assert.That(_rooms.ProcessExpiredActions(), Is.Empty);

        for (var i = 0; i < 4; i++)
        {
            _clock.Advance(0.35);
            Assert.That(_rooms.ProcessExpiredActions(), Has.Count.EqualTo(1));
            Assert.That(_rooms.ProcessExpiredActions(), Is.Empty);
        }

        var finished = _rooms.SyncRoom("North");
        Assert.Multiple(() =>
        {
            Assert.That(finished.Version, Is.EqualTo(before.Version + 4));
            Assert.That(finished.Game!.Phase, Is.EqualTo("Scoring"));
            Assert.That(finished.Game.Players.All(player => player.CardCount == 0), Is.True);
            Assert.That(finished.CompletedTricks, Has.Count.EqualTo(8));
            Assert.That(finished.LastDealScore, Is.Not.Null);
        });
    }

    [Test]
    public void FirstCardSubmitsDeclarationsAtomically()
    {
        BeginPlaying();
        var before = _rooms.SyncRoom("West");
        AnnouncementRequest[] declarations = [new("Sequence", "Hearts", "Seven")];
        Assert.Throws<InvalidOperationException>(() => _rooms.SubmitCard("West",
            new CardPlayRequest("Clubs", "Seven", Announcements: declarations)));
        Assert.That(State.AnnouncementClaims, Is.Empty);
        Assert.That(_rooms.SyncRoom("West").Version, Is.EqualTo(before.Version));

        var play = _rooms.SubmitCard("West", new CardPlayRequest("Hearts", "Seven", Announcements: declarations));
        Assert.That(play.Announcements.Single().Cards, Has.Exactly(8).Items);
        Assert.That(State.AnnouncementClaims.Single().Cards, Does.Contain(new Card(Suit.Hearts, Rank.Seven)));
        Assert.That(_rooms.SyncRoom("South").CurrentTrick!.Plays, Has.Count.EqualTo(1));
        Assert.That(_rooms.SyncRoom("West").Version, Is.EqualTo(before.Version + 1));
    }

    [Test]
    public void BelotePanelReceivesOnlyLegalPairsAndOtherPlayersCannotSeeThem()
    {
        BeginPlaying();
        var west = _rooms.SyncRoom("West");
        Assert.That(west.LegalActions!.BeloteCards,
            Is.EquivalentTo(new[] { new CardDto("Hearts", "King"), new CardDto("Hearts", "Queen") }));
        Assert.That(_rooms.SyncRoom("North").LegalActions!.BeloteCards, Is.Empty);
        _rooms.SubmitCard("West", new CardPlayRequest("Hearts", "King", true));
        Assert.That(_rooms.SyncRoom("West").LegalActions!.BeloteCards, Is.Empty);
    }

    [Test]
    public void CollectedTrickPreservesFullNextTurnTimeAfterAnimationPause()
    {
        BeginPlaying();
        for (var i = 0; i < 4; i++)
        {
            var seat = State.CurrentPlayerSeat.ToString();
            var card = _rooms.SyncRoom(seat).LegalActions!.PlayableCards[0];
            _rooms.SubmitCard(seat, new CardPlayRequest(card.Suit, card.Rank));
        }
        var next = _rooms.SyncRoom("North").Game!;
        Assert.That(next.ActionStartsUtc, Is.EqualTo(_clock.GetUtcNow().AddSeconds(2)));
        Assert.That(next.ActionDeadlineUtc, Is.EqualTo(_clock.GetUtcNow().AddSeconds(32)));
    }

    private void AdvanceToDeadline()
    {
        var deadline = _rooms.SyncRoom("North").Game!.ActionDeadlineUtc!.Value;
        _clock.Advance((deadline - _clock.GetUtcNow()).TotalSeconds);
    }

    private void BeginPlaying()
    {
        _rooms.CutDeck("East", 16);
        _rooms.SubmitBid("West", new BidRequest("Bid", "Hearts"));
        foreach (var seat in new[] { "South", "East", "North" }) _rooms.SubmitBid(seat, new BidRequest("Pass"));
        Suit[] suits = [Suit.Spades, Suit.Hearts, Suit.Clubs, Suit.Diamonds];
        foreach (var player in State.Players)
        {
            player.ClearHand();
            foreach (var rank in Enum.GetValues<Rank>()) player.AddCard(new Card(suits[(int)player.Seat], rank));
        }
    }

    private sealed class FakeClock : TimeProvider
    {
        private DateTimeOffset _now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => _now;
        public void Advance(double seconds) => _now = _now.AddSeconds(seconds);
    }
}
