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
public sealed class RuleSetTests
{
    private RoomManager _rooms = null!;
    private string _code = null!;
    private readonly DropSimulation _simulation = new();

    private GameState State => ((Dictionary<string, GameState>)typeof(RoomManager)
        .GetField("_games", BindingFlags.Instance | BindingFlags.NonPublic)!.GetValue(_rooms)!)[_code];

    [SetUp]
    public void SetUp()
    {
        var deals = new DealService();
        var announcements = new AnnouncementService();
        _rooms = new RoomManager(deals, new BiddingService(deals),
            new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(), announcements),
            announcements, new DropCardsService(), new RuseScoringOptions());
        _code = _rooms.CreateRoom("North", "North").Code;
        foreach (var seat in new[] { "West", "South", "East" }) _rooms.JoinRoom(seat, _code, seat);
    }

    [Test]
    public void RoomsStartOnRuseRules()
    {
        Assert.That(_rooms.GetSnapshot(_code).RuleSet, Is.EqualTo("ruse"));
        _rooms.StartGameAfterCut("North");
        Assert.That(State.RuleSet, Is.EqualTo(BeloteRuleSet.Ruse));
    }

    [Test]
    public void OnlyTheHostChoosesKnownRulesBeforeTheGame()
    {
        var version = _rooms.SyncRoom("North").Version;
        Assert.Throws<InvalidOperationException>(() => _rooms.SetRuleSet("West", "classic"));
        Assert.Throws<InvalidOperationException>(() => _rooms.SetRuleSet("North", "Classic"));
        Assert.Throws<InvalidOperationException>(() => _rooms.SetRuleSet("North", "belot"));
        Assert.That(_rooms.SyncRoom("North").Version, Is.EqualTo(version));

        Assert.That(_rooms.SetRuleSet("North", "classic").RuleSet, Is.EqualTo("classic"));
        Assert.That(_rooms.SyncRoom("West").Room.RuleSet, Is.EqualTo("classic"));
        Assert.That(_rooms.SyncRoom("North").Version, Is.GreaterThan(version));
        Assert.That(_rooms.SetRuleSet("North", "ruse").RuleSet, Is.EqualTo("ruse"));

        _rooms.SetRuleSet("North", "classic");
        _rooms.StartGame("North");
        Assert.Throws<InvalidOperationException>(() => _rooms.SetRuleSet("North", "ruse"));
        Assert.That(_rooms.GetSnapshot(_code).RuleSet, Is.EqualTo("classic"));
    }

    [Test]
    public void PublicListingShowsTheRules()
    {
        _rooms.SetListing("North", true, null);
        _rooms.SetRuleSet("North", "classic");
        Assert.That(_rooms.ListPublicRooms().Single().RuleSet, Is.EqualTo("classic"));
    }

    [Test]
    public void EveryDealOfAClassicMatchKeepsClassicRules()
    {
        _rooms.SetRuleSet("North", "classic");
        _rooms.StartGameAfterCut("North");
        Assert.That(State.RuleSet, Is.EqualTo(BeloteRuleSet.Classic));

        // Four passes redeal: the new deal must keep the table's rules.
        foreach (var _ in Enumerable.Range(0, 4))
            _rooms.SubmitBid(State.CurrentPlayerSeat.ToString(), new BidRequest("Pass", null));
        Assert.That(State.Phase, Is.EqualTo(GamePhase.Cutting));
        Assert.That(State.RuleSet, Is.EqualTo(BeloteRuleSet.Classic));
    }

    [Test]
    public void ClassicNoTrumpCapotScoresThirtyFiveWithoutKertikOrFourAces()
    {
        _rooms.SetRuleSet("North", "classic");
        _rooms.StartGameAfterCut("North");
        _rooms.SubmitBid(State.CurrentPlayerSeat.ToString(), new BidRequest("Bid", "NoTrump"));
        while (State.Phase == GamePhase.Bidding)
            _rooms.SubmitBid(State.CurrentPlayerSeat.ToString(), new BidRequest("Pass", null));

        // The first leader holds every ace and ten, so they win all eight No Trump tricks.
        var leader = State.CurrentPlayerSeat;
        Rank[][] hands = [[Rank.Ace, Rank.Ten], [Rank.Seven, Rank.Eight], [Rank.Nine, Rank.Jack], [Rank.Queen, Rank.King]];
        for (var step = 0; step < 4; step++)
        {
            var player = State.GetPlayer((PlayerSeat)(((int)leader + step) % 4));
            player.ClearHand();
            foreach (var suit in Enum.GetValues<Suit>())
                foreach (var rank in hands[step])
                    player.AddCard(new Card(suit, rank));
        }
        while (State.Phase == GamePhase.Playing)
        {
            var seat = State.CurrentPlayerSeat;
            var card = _simulation.GetLegalCards(State, seat)[0];
            _rooms.SubmitCard(seat.ToString(), new CardPlayRequest(card.Suit.ToString(), card.Rank.ToString()));
        }

        var score = _rooms.SyncRoom("North").LastDealScore!;
        var winners = leader.GetTeam();
        var losers = winners == TeamId.NorthSouth ? TeamId.WestEast : TeamId.NorthSouth;
        var breakdown = winners == TeamId.NorthSouth ? score.NorthSouthBreakdown! : score.WestEastBreakdown!;
        Assert.Multiple(() =>
        {
            Assert.That(score.IsCapot, Is.True);
            Assert.That(score.GetDelta(winners), Is.EqualTo(35));
            Assert.That(score.GetDelta(losers), Is.Zero);
            Assert.That(score.KertikPenaltyApplied, Is.Zero);
            Assert.That(breakdown.FourAcesPoints, Is.Zero);
            Assert.That(breakdown.CapotPoints, Is.EqualTo(90));
        });
    }
}
