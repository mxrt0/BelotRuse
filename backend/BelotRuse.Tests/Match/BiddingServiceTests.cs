using BelotRuse.Game.Match;
using BelotRuse.Game.Services;

namespace BelotRuse.Tests.Match;

public class BiddingServiceTests
{
    private readonly DealService _dealService = new();
    private readonly BiddingService _biddingService;

    public BiddingServiceTests()
    {
        _biddingService = new BiddingService(_dealService);
    }

    [Test]
    public void BidMustBeHigherThanCurrentBid()
    {
        var state = CreateInitialState();

        _biddingService.SubmitAction(
            state,
            PlayerSeat.East,
            BidAction.Bid(ContractType.Hearts));

        Assert.Throws<InvalidOperationException>(() =>
            _biddingService.SubmitAction(
                state,
                PlayerSeat.North,
                BidAction.Bid(ContractType.Diamonds)));

        Assert.That(state.CurrentPlayerSeat, Is.EqualTo(PlayerSeat.North));
        Assert.That(state.HighestBid, Is.EqualTo(ContractType.Hearts));
        Assert.That(state.LastBidActions[PlayerSeat.East], Is.EqualTo(BidAction.Bid(ContractType.Hearts)));
        Assert.That(state.LastBidActions.ContainsKey(PlayerSeat.North), Is.False);
    }

    [Test]
    public void ThreeConsecutivePassesAcceptContract()
    {
        var state = CreateInitialState();

        _biddingService.SubmitAction(
            state,
            PlayerSeat.East,
            BidAction.Bid(ContractType.Hearts));

        _biddingService.SubmitAction(
            state,
            PlayerSeat.North,
            BidAction.Pass());

        _biddingService.SubmitAction(
            state,
            PlayerSeat.West,
            BidAction.Pass());

        var result = _biddingService.SubmitAction(
            state,
            PlayerSeat.South,
            BidAction.Pass());

        Assert.That(result.Outcome, Is.EqualTo(BiddingOutcome.ContractAccepted));

        Assert.That(state.Phase, Is.EqualTo(GamePhase.Playing));
        Assert.That(state.Contract!.Value, Is.EqualTo(ContractType.Hearts));
        Assert.That(state.ContractOwnerSeat, Is.EqualTo(PlayerSeat.East));
        Assert.That(state.CurrentPlayerSeat, Is.EqualTo(PlayerSeat.East));

        Assert.That(
            state.Players,
            Is.All.Matches<GamePlayer>(player => player.Hand.Count == 8));
    }

    [Test]
    public void FourPassesWithoutBidRequireRedeal()
    {
        var state = CreateInitialState();

        _biddingService.SubmitAction(
            state,
            PlayerSeat.East,
            BidAction.Pass());

        _biddingService.SubmitAction(
            state,
            PlayerSeat.North,
            BidAction.Pass());

        _biddingService.SubmitAction(
            state,
            PlayerSeat.West,
            BidAction.Pass());

        var result = _biddingService.SubmitAction(
            state,
            PlayerSeat.South,
            BidAction.Pass());

        Assert.That(result.Outcome, Is.EqualTo(BiddingOutcome.RedealRequired));

        Assert.That(result.NextDealerSeat, Is.EqualTo(PlayerSeat.East));
        Assert.That(state.Phase, Is.EqualTo(GamePhase.Completed));

        Assert.That(
            state.Players,
            Is.All.Matches<GamePlayer>(player => player.Hand.Count == 0));

        var nextDeal = _dealService.CreateInitialDeal(
            state.Players,
            result.NextDealerSeat!.Value);

        Assert.That(nextDeal.DealerSeat, Is.EqualTo(PlayerSeat.East));
        Assert.That(nextDeal.CurrentPlayerSeat, Is.EqualTo(PlayerSeat.North));

        Assert.That(
            nextDeal.Players,
            Is.All.Matches<GamePlayer>(player => player.Hand.Count == 5));
    }

    [Test]
    public void ContraAndRecontraUpdateMultiplier()
    {
        var state = CreateInitialState();

        _biddingService.SubmitAction(
            state,
            PlayerSeat.East,
            BidAction.Bid(ContractType.Hearts));

        _biddingService.SubmitAction(
            state,
            PlayerSeat.North,
            BidAction.Contra());

        Assert.That(state.ContractMultiplier, Is.EqualTo(2));
        Assert.That(state.ContraSeat, Is.EqualTo(PlayerSeat.North));

        _biddingService.SubmitAction(
            state,
            PlayerSeat.West,
            BidAction.Recontra());

        Assert.That(state.ContractMultiplier, Is.EqualTo(4));
        Assert.That(state.RecontraSeat, Is.EqualTo(PlayerSeat.West));
        Assert.That(state.CloneForSimulation().ContraSeat, Is.EqualTo(PlayerSeat.North));
        Assert.That(state.CloneForSimulation().RecontraSeat, Is.EqualTo(PlayerSeat.West));
        Assert.That(state.CurrentPlayerSeat, Is.EqualTo(PlayerSeat.South));
    }

    [Test]
    public void HigherBidCancelsContra()
    {
        var state = CreateInitialState();

        _biddingService.SubmitAction(
            state,
            PlayerSeat.East,
            BidAction.Bid(ContractType.Hearts));

        _biddingService.SubmitAction(
            state,
            PlayerSeat.North,
            BidAction.Contra());

        _biddingService.SubmitAction(
            state,
            PlayerSeat.West,
            BidAction.Bid(ContractType.Spades));

        Assert.That(state.HighestBid, Is.EqualTo(ContractType.Spades));
        Assert.That(state.HighestBidderSeat, Is.EqualTo(PlayerSeat.West));
        Assert.That(state.ContractMultiplier, Is.EqualTo(1));
        Assert.That(state.ContraSeat, Is.Null);
        Assert.That(state.RecontraSeat, Is.Null);
    }

    [Test]
    public void PlayerCannotContraTheirOwnTeamsBid()
    {
        var state = CreateInitialState();

        _biddingService.SubmitAction(
            state,
            PlayerSeat.East,
            BidAction.Bid(ContractType.Hearts));

        _biddingService.SubmitAction(
            state,
            PlayerSeat.North,
            BidAction.Pass());

        Assert.Throws<InvalidOperationException>(() =>
            _biddingService.SubmitAction(
                state,
                PlayerSeat.West,
                BidAction.Contra()));

        Assert.That(state.CurrentPlayerSeat, Is.EqualTo(PlayerSeat.West));
    }

    private GameState CreateInitialState()
    {
        var players = new[]
        {
            new GamePlayer(Guid.NewGuid(), "North", PlayerSeat.North),
            new GamePlayer(Guid.NewGuid(), "West", PlayerSeat.West),
            new GamePlayer(Guid.NewGuid(), "South", PlayerSeat.South),
            new GamePlayer(Guid.NewGuid(), "East", PlayerSeat.East)
        };

        return _dealService.CreateInitialDeal(
            players,
            PlayerSeat.South);
    }
}
