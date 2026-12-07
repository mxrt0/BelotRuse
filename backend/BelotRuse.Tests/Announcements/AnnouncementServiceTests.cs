using BelotRuse.Game.Announcements;
using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Scoring;
using NUnit.Framework;

namespace BelotRuse.Tests.Announcements;

[TestFixture]
public sealed class AnnouncementServiceTests
{
    [Test]
    public void WinningTeamGetsAllItsSequenceBonuses()
    {
        var northTierce = Claim(
            PlayerSeat.North,
            AnnouncementKind.Sequence,
            Suit.Hearts,
            [Rank.Seven, Rank.Eight, Rank.Nine],
            20);

        var northQuarte = Claim(
            PlayerSeat.North,
            AnnouncementKind.Sequence,
            Suit.Clubs,
            [Rank.Ten, Rank.Jack, Rank.Queen, Rank.King],
            50);

        var westTierce = Claim(
            PlayerSeat.West,
            AnnouncementKind.Sequence,
            Suit.Hearts,
            [Rank.Jack, Rank.Queen, Rank.King],
            20);

        var bonuses = AnnouncementService.ResolveScoringBonuses(
            ContractType.Hearts,
            [northTierce, northQuarte, westTierce],
            Array.Empty<BeloteDeclaration>());

        Assert.That(bonuses.Sum(bonus => bonus.Points), Is.EqualTo(70));
        Assert.That(bonuses.SelectMany(bonus => bonus.Cards),
            Is.EqualTo(northTierce.Cards.Concat(northQuarte.Cards)));
        Assert.That(
            bonuses.All(bonus =>
                bonus.AwardedToSeat.GetTeam() == TeamId.NorthSouth),
            Is.True);
    }

    [Test]
    public void EqualStrongestSequencesCancelSequenceBonuses()
    {
        var northTierce = Claim(
            PlayerSeat.North,
            AnnouncementKind.Sequence,
            Suit.Hearts,
            [Rank.Seven, Rank.Eight, Rank.Nine],
            20);

        var westTierce = Claim(
            PlayerSeat.West,
            AnnouncementKind.Sequence,
            Suit.Clubs,
            [Rank.Seven, Rank.Eight, Rank.Nine],
            20);

        var bonuses = AnnouncementService.ResolveScoringBonuses(
            ContractType.Hearts,
            [northTierce, westTierce],
            Array.Empty<BeloteDeclaration>());

        Assert.That(
            bonuses.Any(bonus => bonus.Code.StartsWith("sequence:")),
            Is.False);
    }

    [Test]
    public void BeloteBonusDoesNotCompeteWithSequenceBonuses()
    {
        var northTierce = Claim(
            PlayerSeat.North,
            AnnouncementKind.Sequence,
            Suit.Hearts,
            [Rank.Seven, Rank.Eight, Rank.Nine],
            20);

        var westTierce = Claim(
            PlayerSeat.West,
            AnnouncementKind.Sequence,
            Suit.Clubs,
            [Rank.Seven, Rank.Eight, Rank.Nine],
            20);

        var belote = new BeloteDeclaration(
            PlayerSeat.North,
            Suit.Hearts);

        var bonuses = AnnouncementService.ResolveScoringBonuses(
            ContractType.Hearts,
            [northTierce, westTierce],
            [belote]);

        Assert.That(bonuses.Sum(bonus => bonus.Points), Is.EqualTo(20));
        Assert.That(bonuses.Single().Code, Does.StartWith("belote:"));
        Assert.That(bonuses.Single().Cards,
            Is.EqualTo(new[] { new Card(Suit.Hearts, Rank.Queen), new Card(Suit.Hearts, Rank.King) }));
    }

    [Test]
    public void FourOfAKindIsComparedSeparatelyFromSequences()
    {
        var northQueens = FourOfAKind(
            PlayerSeat.North,
            Rank.Queen);

        var westAces = FourOfAKind(
            PlayerSeat.West,
            Rank.Ace);

        var northTierce = Claim(
            PlayerSeat.North,
            AnnouncementKind.Sequence,
            Suit.Hearts,
            [Rank.Seven, Rank.Eight, Rank.Nine],
            20);

        var bonuses = AnnouncementService.ResolveScoringBonuses(
            ContractType.Hearts,
            [northQueens, westAces, northTierce],
            Array.Empty<BeloteDeclaration>());

        // North/South wins the sequence competition (20).
        // West/East wins the carré competition (100).
        Assert.That(bonuses.Sum(bonus => bonus.Points), Is.EqualTo(120));
        Assert.That(bonuses.Single(bonus => bonus.Points == 100).Cards, Is.EqualTo(westAces.Cards));

        Assert.That(
            bonuses.Any(bonus =>
                bonus.AwardedToSeat == PlayerSeat.West &&
                bonus.Points == 100),
            Is.True);

        Assert.That(
            bonuses.Any(bonus =>
                bonus.AwardedToSeat == PlayerSeat.North &&
                bonus.Points == 20),
            Is.True);
    }

    [Test]
    public void NoTrumpDoesNotAwardSequenceOrBeloteBonuses()
    {
        var tierce = Claim(
            PlayerSeat.North,
            AnnouncementKind.Sequence,
            Suit.Hearts,
            [Rank.Seven, Rank.Eight, Rank.Nine],
            20);

        var belote = new BeloteDeclaration(
            PlayerSeat.North,
            Suit.Hearts);

        var bonuses = AnnouncementService.ResolveScoringBonuses(
            ContractType.NoTrump,
            [tierce],
            [belote]);

        Assert.That(bonuses, Is.Empty);
    }

    [Test]
    public void NoTrumpOffersOnlyFourAcesWorthFourHundred()
    {
        var state = PlayingState(ContractType.NoTrump, PlayerSeat.East,
            Aces().Concat([new Card(Suit.Hearts, Rank.Seven), new Card(Suit.Hearts, Rank.Eight),
                new Card(Suit.Hearts, Rank.Nine), new Card(Suit.Clubs, Rank.King)]).ToArray());
        var service = new AnnouncementService();

        var available = service.GetAvailableAnnouncements(state, PlayerSeat.East);

        Assert.That(available, Has.Count.EqualTo(1));
        Assert.That(available[0].Kind, Is.EqualTo(AnnouncementKind.FourOfAKind));
        Assert.That(available[0].Rank, Is.EqualTo(Rank.Ace));
        Assert.That(available[0].Points, Is.EqualTo(400));

        var claim = service.DeclareFourOfAKind(state, PlayerSeat.East, Rank.Ace);
        Assert.That(claim.Points, Is.EqualTo(400));
        Assert.That(() => service.DeclareSequence(state, PlayerSeat.East, Suit.Hearts, Rank.Seven),
            Throws.InvalidOperationException);
        // The 400 is still added by the scoring rules from the played cards, not as a bonus.
        Assert.That(AnnouncementService.ResolveScoringBonuses(ContractType.NoTrump, [claim], []), Is.Empty);
    }

    [Test]
    public void NoTrumpRefusesOtherFourOfAKinds()
    {
        var kings = Enum.GetValues<Suit>().Select(suit => new Card(suit, Rank.King)).ToArray();
        var state = PlayingState(ContractType.NoTrump, PlayerSeat.East, kings);
        var service = new AnnouncementService();

        Assert.That(service.GetAvailableAnnouncements(state, PlayerSeat.East), Is.Empty);
        Assert.That(() => service.DeclareFourOfAKind(state, PlayerSeat.East, Rank.King),
            Throws.InvalidOperationException);
    }

    [Test]
    public void FourAcesStayWorthOneHundredInOtherContracts()
    {
        var state = PlayingState(ContractType.AllTrump, PlayerSeat.East, Aces());
        var available = new AnnouncementService().GetAvailableAnnouncements(state, PlayerSeat.East);

        Assert.That(available.Single().Points, Is.EqualTo(100));
    }

    private static Card[] Aces() => Enum.GetValues<Suit>().Select(suit => new Card(suit, Rank.Ace)).ToArray();

    private static GameState PlayingState(ContractType contract, PlayerSeat seat, Card[] hand)
    {
        var players = Enum.GetValues<PlayerSeat>()
            .Select(player => new GamePlayer(Guid.NewGuid(), player.ToString(), player))
            .ToArray();
        var state = new GameState(players, PlayerSeat.South, Array.Empty<Card>())
        {
            Contract = contract,
            Phase = GamePhase.Playing,
            CurrentPlayerSeat = seat
        };
        foreach (var card in hand) state.GetPlayer(seat).AddCard(card);
        return state;
    }

    private static AnnouncementClaim Claim(
        PlayerSeat seat,
        AnnouncementKind kind,
        Suit suit,
        Rank[] ranks,
        int points)
    {
        var cards = ranks
            .Select(rank => new Card(suit, rank))
            .ToArray();

        return new AnnouncementClaim(
            seat,
            kind,
            Array.AsReadOnly(cards),
            points);
    }

    private static AnnouncementClaim FourOfAKind(
        PlayerSeat seat,
        Rank rank)
    {
        var cards = Enum.GetValues<Suit>()
            .Select(suit => new Card(suit, rank))
            .ToArray();

        var points = rank switch
        {
            Rank.Jack => 200,
            Rank.Nine => 150,
            _ => 100
        };

        return new AnnouncementClaim(
            seat,
            AnnouncementKind.FourOfAKind,
            Array.AsReadOnly(cards),
            points);
    }
}
