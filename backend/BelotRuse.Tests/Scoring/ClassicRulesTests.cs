using BelotRuse.Game.Announcements;
using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Scoring;
using NUnit.Framework;

namespace BelotRuse.Tests.Scoring;

// The Classic preset as signed off in docs/rules-classic.md.
[TestFixture]
public sealed class ClassicRulesTests
{
    private readonly RuseScoringRules _classic = new(RuleSets.Options(BeloteRuleSet.Classic));

    [Test]
    public void PresetDiffersFromRuseOnlyInTheSignedOffRows()
    {
        var ruse = RuleSets.Options(BeloteRuleSet.Ruse);
        var classic = RuleSets.Options(BeloteRuleSet.Classic);
        Assert.Multiple(() =>
        {
            Assert.That(ruse, Is.EqualTo(new RuseScoringOptions()));
            Assert.That(classic, Is.EqualTo(ruse with
            {
                NoTrumpCapotBonus = 90,
                FourAcesNoTrumpBonus = 0,
                FourAcesInNoTrump = false,
                FailedContractKertik = 0,
                FailedNoTrumpKertik = 0,
                CapotKertik = 0,
                NoTrumpCapotKertik = 0
            }));
        });
    }

    [TestCase("ruse", BeloteRuleSet.Ruse)]
    [TestCase("classic", BeloteRuleSet.Classic)]
    public void NamesRoundTrip(string name, BeloteRuleSet ruleSet)
    {
        Assert.That(RuleSets.TryParse(name, out var parsed), Is.True);
        Assert.That(parsed, Is.EqualTo(ruleSet));
        Assert.That(RuleSets.Name(ruleSet), Is.EqualTo(name));
    }

    [TestCase(null)]
    [TestCase("")]
    [TestCase("Classic")]
    [TestCase("0")]
    public void UnknownNamesAreRejected(string? name) =>
        Assert.That(RuleSets.TryParse(name, out _), Is.False);

    [Test]
    public void NoTrumpCapotIsThirtyFiveToNothing()
    {
        // 260 doubled card points + 90 = 350 → 35. Ruse would make it 440 → 44 and add a kertik.
        var result = _classic.AllocatePoints(ContractType.NoTrump, PlayerSeat.North, 1, 350, 0, TeamId.WestEast);
        Assert.Multiple(() =>
        {
            Assert.That(result.NorthSouthDelta, Is.EqualTo(35));
            Assert.That(result.WestEastDelta, Is.Zero);
            Assert.That(result.KertikPenaltyApplied, Is.Zero);
        });
    }

    [TestCase(ContractType.Hearts, 1, 60, 102, 16)]
    [TestCase(ContractType.NoTrump, 1, 100, 160, 26)]
    [TestCase(ContractType.AllTrump, 2, 100, 158, 52)]
    [TestCase(ContractType.Spades, 4, 60, 102, 65)]
    public void FailedContractsGiveTheDealAwayWithoutKertik(
        ContractType contract, int multiplier, int callers, int defenders, int defendersGet)
    {
        var result = _classic.AllocatePoints(contract, PlayerSeat.North, multiplier, callers, defenders, null);
        Assert.Multiple(() =>
        {
            Assert.That(result.Outcome, Is.EqualTo(ContractOutcome.Failed));
            Assert.That(result.NorthSouthDelta, Is.Zero);
            Assert.That(result.WestEastDelta, Is.EqualTo(defendersGet));
            Assert.That(result.KertikPenaltyApplied, Is.Zero);
        });
    }

    [TestCase(2, 32)]
    [TestCase(4, 65)]
    public void MadeContraContractsCostTheDefendersNothingExtra(int multiplier, int callersGet)
    {
        var result = _classic.AllocatePoints(ContractType.Hearts, PlayerSeat.North, multiplier, 100, 62, null);
        Assert.Multiple(() =>
        {
            Assert.That(result.NorthSouthDelta, Is.EqualTo(callersGet));
            Assert.That(result.WestEastDelta, Is.Zero);
            Assert.That(result.KertikPenaltyApplied, Is.Zero);
        });
    }

    [Test]
    public void CappedTeamStillScoresNothing()
    {
        var result = _classic.AllocatePoints(ContractType.AllTrump, PlayerSeat.North, 1, 348, 40, TeamId.WestEast);
        Assert.Multiple(() =>
        {
            Assert.That(result.NorthSouthDelta, Is.EqualTo(35));
            Assert.That(result.WestEastDelta, Is.Zero);
        });
    }

    [Test]
    public void HangingAndRoundingWorkAsInRuse()
    {
        var ruse = new RuseScoringRules();
        foreach (var (contract, ns, we) in new[] {
            (ContractType.Hearts, 81, 81), (ContractType.AllTrump, 134, 124), (ContractType.Clubs, 85, 77) })
            Assert.That(_classic.AllocatePoints(contract, PlayerSeat.North, 1, ns, we, null),
                Is.EqualTo(ruse.AllocatePoints(contract, PlayerSeat.North, 1, ns, we, null)));
    }

    [Test]
    public void ClassicNoTrumpOffersNoDeclarationsAtAll()
    {
        var aces = Enum.GetValues<Suit>().Select(suit => new Card(suit, Rank.Ace)).ToArray();
        var players = Enum.GetValues<PlayerSeat>()
            .Select(seat => new GamePlayer(Guid.NewGuid(), seat.ToString(), seat)).ToArray();
        var state = new GameState(players, PlayerSeat.South, Array.Empty<Card>())
        {
            Contract = ContractType.NoTrump,
            Phase = GamePhase.Playing,
            CurrentPlayerSeat = PlayerSeat.East,
            RuleSet = BeloteRuleSet.Classic
        };
        foreach (var card in aces) state.GetPlayer(PlayerSeat.East).AddCard(card);
        var service = new AnnouncementService();

        Assert.That(service.GetAvailableAnnouncements(state, PlayerSeat.East), Is.Empty);
        Assert.That(() => service.DeclareFourOfAKind(state, PlayerSeat.East, Rank.Ace),
            Throws.InvalidOperationException);

        state.Contract = ContractType.AllTrump;
        Assert.That(service.GetAvailableAnnouncements(state, PlayerSeat.East).Single().Points, Is.EqualTo(100));
    }
}
