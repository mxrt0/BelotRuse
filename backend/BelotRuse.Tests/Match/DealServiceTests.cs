using BelotRoom.Game.Match;
using BelotRoom.Game.Services;

namespace BelotRoom.Game.Tests.Match;

public class DealServiceTests
{
    private readonly DealService _dealService = new();

    [Test]
    public void CreateInitialDeal_GivesFiveCardsToEachPlayer()
    {
        var players = CreatePlayers();

        var state = _dealService.CreateInitialDeal(
            players,
            PlayerSeat.South);

        Assert.That(state.Phase, Is.EqualTo(GamePhase.Bidding));
        Assert.That(state.Contract, Is.Null);
        Assert.That(state.UndealtCardCount, Is.EqualTo(12));
        Assert.That(state.CurrentPlayerSeat, Is.EqualTo(PlayerSeat.East));

        Assert.That(
            state.Players,
            Is.All.Matches<GamePlayer>(player => player.Hand.Count == 5));
    }

    [Test]
    public void CompleteBiddingAndDealRemaining_GivesEightCardsToEachPlayer()
    {
        var players = CreatePlayers();

        var state = _dealService.CreateInitialDeal(
            players,
            PlayerSeat.South);

        _dealService.CompleteBiddingAndDealRemaining(
            state,
            ContractType.Hearts);

        Assert.That(state.Phase, Is.EqualTo(GamePhase.Playing));
        Assert.That(state.Contract, Is.EqualTo(ContractType.Hearts));
        Assert.That(state.UndealtCardCount, Is.EqualTo(0));

        Assert.That(
            state.Players,
            Is.All.Matches<GamePlayer>(player => player.Hand.Count == 8));
    }

    [Test]
    public void CompleteDeal_DistributesAll32UniqueCards()
    {
        var state = _dealService.CreateInitialDeal(
            CreatePlayers(),
            PlayerSeat.South);

        _dealService.CompleteBiddingAndDealRemaining(
            state,
            ContractType.Spades);

        var allCards = state.Players
            .SelectMany(player => player.Hand)
            .ToList();

        Assert.That(allCards.Count, Is.EqualTo(32));
        Assert.That(allCards.Distinct().Count(), Is.EqualTo(32));
    }

    [Test]
    public void CompleteBidding_CannotRunTwice()
    {
        var state = _dealService.CreateInitialDeal(
            CreatePlayers(),
            PlayerSeat.South);

        _dealService.CompleteBiddingAndDealRemaining(
            state,
            ContractType.Clubs);

        Assert.Throws<InvalidOperationException>(
            () => _dealService.CompleteBiddingAndDealRemaining(
                state,
                ContractType.Hearts));
    }

    private static List<GamePlayer> CreatePlayers()
    {
        return new List<GamePlayer>
        {
            new(Guid.NewGuid(), "Player North", PlayerSeat.North),
            new(Guid.NewGuid(), "Player West", PlayerSeat.West),
            new(Guid.NewGuid(), "Player South", PlayerSeat.South),
            new(Guid.NewGuid(), "Player East", PlayerSeat.East)
        };
    }
}