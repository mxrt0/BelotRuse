using System.Reflection;
using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;

namespace BelotRuse.Tests.Rooms;

// House rules ("домашни правила"): the host switches kertik, four aces in No Trump and the No Trump capot one by one.
[TestFixture]
public sealed class HouseRulesTests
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
    public void ClassicIsRuseWithEveryHouseRuleSwitchedOff()
    {
        Assert.That(RuleSets.Build(RuleSets.Defaults(BeloteRuleSet.Classic), new RuseScoringOptions()),
            Is.EqualTo(RuleSets.Options(BeloteRuleSet.Classic)));
        Assert.That(RuleSets.Build(RuleSets.Defaults(BeloteRuleSet.Ruse), new RuseScoringOptions()),
            Is.EqualTo(new RuseScoringOptions()));
    }

    [Test]
    public void EachSwitchChangesOnlyItsOwnValues()
    {
        var ruse = new RuseScoringOptions();
        var defaults = RuleSets.Defaults(BeloteRuleSet.Ruse);

        Assert.That(RuleSets.Build(defaults with { Kertik = false }, ruse), Is.EqualTo(ruse with
        {
            FailedContractKertik = 0, FailedNoTrumpKertik = 0, CapotKertik = 0, NoTrumpCapotKertik = 0
        }));
        Assert.That(RuleSets.Build(defaults with { FourAcesInNoTrump = false }, ruse),
            Is.EqualTo(ruse with { FourAcesNoTrumpBonus = 0, FourAcesInNoTrump = false }));
        Assert.That(RuleSets.Build(defaults with { NoTrumpCapot = 35 }, ruse),
            Is.EqualTo(ruse with { NoTrumpCapotBonus = 90 }));
    }

    [Test]
    public void OnlyTheHostChangesValidRulesBeforeTheGame()
    {
        var version = _rooms.SyncRoom("North").Version;
        Assert.Throws<InvalidOperationException>(() => _rooms.SetHouseRule("West", "kertik", 0));
        Assert.Throws<InvalidOperationException>(() => _rooms.SetHouseRule("North", "kertik", 2));
        Assert.Throws<InvalidOperationException>(() => _rooms.SetHouseRule("North", "capot", 40));
        Assert.Throws<InvalidOperationException>(() => _rooms.SetHouseRule("North", "trumps", 1));
        Assert.That(_rooms.SyncRoom("North").Version, Is.EqualTo(version));

        var room = _rooms.SetHouseRule("North", "kertik", 0);
        Assert.Multiple(() =>
        {
            Assert.That(room.RuleSet, Is.EqualTo("ruse"));
            Assert.That(room.IsCustomRules, Is.True);
            Assert.That(room.HouseRules, Is.EqualTo(new HouseRulesView(false, true, 44)));
            Assert.That(_rooms.SyncRoom("West").Room.HouseRules.Kertik, Is.False);
        });

        _rooms.StartGame("North");
        Assert.Throws<InvalidOperationException>(() => _rooms.SetHouseRule("North", "kertik", 1));
    }

    [Test]
    public void SwitchingBackToTheDefaultsIsNoLongerCustom()
    {
        _rooms.SetHouseRule("North", "capot", 35);
        Assert.That(_rooms.SetHouseRule("North", "capot", 44).IsCustomRules, Is.False);
    }

    [Test]
    public void PickingAPresetStartsAgainFromItsDefaults()
    {
        _rooms.SetHouseRule("North", "fourAces", 0);
        var room = _rooms.SetRuleSet("North", "classic");
        Assert.That(room.IsCustomRules, Is.False);
        Assert.That(room.HouseRules, Is.EqualTo(new HouseRulesView(false, false, 35)));

        // Classic with kertik switched back on is a custom Classic table.
        room = _rooms.SetHouseRule("North", "kertik", 1);
        Assert.That(room.RuleSet, Is.EqualTo("classic"));
        Assert.That(room.IsCustomRules, Is.True);
    }

    [Test]
    public void QuickRoomsKeepRuseRules()
    {
        var quick = (HashSet<string>)typeof(RoomManager)
            .GetField("_quickRooms", BindingFlags.Instance | BindingFlags.NonPublic)!.GetValue(_rooms)!;
        quick.Add(_code);
        Assert.Throws<InvalidOperationException>(() => _rooms.SetHouseRule("North", "kertik", 0));
    }

    [Test]
    public void PublicListingShowsCustomTables()
    {
        _rooms.SetListing("North", true, null);
        _rooms.SetHouseRule("North", "kertik", 0);
        Assert.That(_rooms.ListPublicRooms().Single().RuleSet, Is.EqualTo("custom"));
    }

    [Test]
    public void EveryDealKeepsTheHouseRules()
    {
        _rooms.SetHouseRule("North", "fourAces", 0);
        _rooms.StartGameAfterCut("North");
        var expected = RuleSets.Defaults(BeloteRuleSet.Ruse) with { FourAcesInNoTrump = false };
        Assert.That(State.HouseRules, Is.EqualTo(expected));

        foreach (var _ in Enumerable.Range(0, 4))
            _rooms.SubmitBid(State.CurrentPlayerSeat.ToString(), new BidRequest("Pass", null));
        Assert.That(State.Phase, Is.EqualTo(GamePhase.Cutting));
        Assert.That(State.HouseRules, Is.EqualTo(expected));
    }

    [Test]
    public void FourAcesSwitchedOffCannotBeDeclaredInNoTrumpOnARuseTable()
    {
        var players = Enum.GetValues<PlayerSeat>()
            .Select(seat => new GamePlayer(Guid.NewGuid(), seat.ToString(), seat)).ToArray();
        var state = new GameState(players, PlayerSeat.South, Array.Empty<Card>())
        {
            Contract = ContractType.NoTrump,
            Phase = GamePhase.Playing,
            CurrentPlayerSeat = PlayerSeat.East,
            RuleSet = BeloteRuleSet.Ruse,
            HouseRules = RuleSets.Defaults(BeloteRuleSet.Ruse) with { FourAcesInNoTrump = false }
        };
        foreach (var suit in Enum.GetValues<Suit>()) state.GetPlayer(PlayerSeat.East).AddCard(new Card(suit, Rank.Ace));
        var service = new AnnouncementService();

        Assert.That(service.GetAvailableAnnouncements(state, PlayerSeat.East), Is.Empty);
        state.HouseRules = RuleSets.Defaults(BeloteRuleSet.Ruse);
        Assert.That(service.GetAvailableAnnouncements(state, PlayerSeat.East).Single().Points, Is.EqualTo(400));
    }

    [Test]
    public void KertikOffMeansAFailedContractCostsNothingExtra()
    {
        var options = RuleSets.Build(RuleSets.Defaults(BeloteRuleSet.Ruse) with { Kertik = false }, new RuseScoringOptions());
        Assert.That(new[] { options.FailedContractKertik, options.FailedNoTrumpKertik, options.CapotKertik, options.NoTrumpCapotKertik },
            Is.All.Zero);
    }

    [Test]
    public void ARuseTableWithAThirtyFiveCapotKeepsFourAcesAndKertik()
    {
        _rooms.SetHouseRule("North", "capot", 35);
        var (score, winners, losers) = PlayNoTrumpCapot();
        var breakdown = winners == TeamId.NorthSouth ? score.NorthSouthBreakdown! : score.WestEastBreakdown!;
        Assert.Multiple(() =>
        {
            Assert.That(score.IsCapot, Is.True);
            Assert.That(breakdown.CapotPoints, Is.EqualTo(90));
            // 35 for the capot plus 40 for the four aces; the capped team still pays the No Trump capot kertik.
            Assert.That(breakdown.FourAcesPoints, Is.EqualTo(400));
            Assert.That(score.GetDelta(winners), Is.EqualTo(75));
            Assert.That(score.GetDelta(losers), Is.EqualTo(-20));
        });
    }

    [Test]
    public void ARuseTableWithEverySwitchOffScoresLikeClassic()
    {
        _rooms.SetHouseRule("North", "kertik", 0);
        _rooms.SetHouseRule("North", "fourAces", 0);
        _rooms.SetHouseRule("North", "capot", 35);
        var (score, winners, losers) = PlayNoTrumpCapot();
        Assert.Multiple(() =>
        {
            Assert.That(score.GetDelta(winners), Is.EqualTo(35));
            Assert.That(score.GetDelta(losers), Is.Zero);
            Assert.That(score.KertikPenaltyApplied, Is.Zero);
        });
    }

    // The first leader holds every ace and ten, so they win all eight No Trump tricks.
    private (DealScore Score, TeamId Winners, TeamId Losers) PlayNoTrumpCapot()
    {
        _rooms.StartGameAfterCut("North");
        _rooms.SubmitBid(State.CurrentPlayerSeat.ToString(), new BidRequest("Bid", "NoTrump"));
        while (State.Phase == GamePhase.Bidding)
            _rooms.SubmitBid(State.CurrentPlayerSeat.ToString(), new BidRequest("Pass", null));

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

        var winners = leader.GetTeam();
        var losers = winners == TeamId.NorthSouth ? TeamId.WestEast : TeamId.NorthSouth;
        return (_rooms.SyncRoom("North").LastDealScore!, winners, losers);
    }
}
