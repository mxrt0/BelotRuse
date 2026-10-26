using BelotRoom.Game.Match;
using BelotRoom.Game.Services;
using NUnit.Framework;

namespace BelotRoom.Game.Tests.Services;

[TestFixture]
public sealed class BiddingAvailabilityTests
{
    private DealService _dealService = null!;
    private BiddingService _service = null!;
    private GameState _state = null!;

    [SetUp]
    public void SetUp()
    {
        _dealService = new DealService();
        _service = new BiddingService(_dealService);

        GamePlayer[] players =
        [
            new(Guid.NewGuid(), "North", PlayerSeat.North),
            new(Guid.NewGuid(), "West", PlayerSeat.West),
            new(Guid.NewGuid(), "South", PlayerSeat.South),
            new(Guid.NewGuid(), "East", PlayerSeat.East)
        ];

        _state = _dealService.CreateInitialDeal(
            players,
            PlayerSeat.North);
    }

    [Test]
    public void InitialPlayerCanPassOrBidAnyContract()
    {
        var result = _service.GetAvailableBids(
            _state,
            PlayerSeat.West);

        Assert.Multiple(() =>
        {
            Assert.That(result.Actions, Does.Contain("Pass"));
            Assert.That(result.Actions, Does.Contain("Bid"));

            Assert.That(result.Actions, Does.Not.Contain("Contra"));
            Assert.That(result.Actions, Does.Not.Contain("Recontra"));

            Assert.That(result.Contracts, Has.Count.EqualTo(6));
        });
    }

    [Test]
    public void OtherPlayersHaveNoAvailableActions()
    {
        var result = _service.GetAvailableBids(
            _state,
            PlayerSeat.South);

        Assert.That(result.Actions, Is.Empty);
        Assert.That(result.Contracts, Is.Empty);
    }

    [Test]
    public void EqualOrLowerBidsAreNotAvailable()
    {
        _service.SubmitAction(
            _state,
            PlayerSeat.West,
            BidAction.Bid(ContractType.Hearts));

        var result = _service.GetAvailableBids(
            _state,
            PlayerSeat.South);

        Assert.That(result.Contracts, Does.Not.Contain("Clubs"));
        Assert.That(result.Contracts, Does.Not.Contain("Diamonds"));
        Assert.That(result.Contracts, Does.Not.Contain("Hearts"));

        Assert.That(result.Contracts, Does.Contain("NoTrump"));
        Assert.That(result.Contracts, Does.Contain("AllTrump"));
    }

    [Test]
    public void OpposingTeamCanContra()
    {
        _service.SubmitAction(
            _state,
            PlayerSeat.West,
            BidAction.Bid(ContractType.Hearts));

        var result = _service.GetAvailableBids(
            _state,
            PlayerSeat.South);

        Assert.That(result.Actions, Does.Contain("Contra"));
        Assert.That(result.Actions, Does.Not.Contain("Recontra"));
    }

    [Test]
    public void ContractOwnersPartnerCannotContra()
    {
        _service.SubmitAction(
            _state,
            PlayerSeat.West,
            BidAction.Bid(ContractType.Hearts));

        _service.SubmitAction(
            _state,
            PlayerSeat.South,
            BidAction.Pass());

        var result = _service.GetAvailableBids(
            _state,
            PlayerSeat.East);

        Assert.That(result.Actions, Does.Not.Contain("Contra"));
    }

    [Test]
    public void ContractOwnersTeamCanRecontraAfterContra()
    {
        _service.SubmitAction(
            _state,
            PlayerSeat.West,
            BidAction.Bid(ContractType.Hearts));

        _service.SubmitAction(
            _state,
            PlayerSeat.South,
            BidAction.Contra());

        var result = _service.GetAvailableBids(
            _state,
            PlayerSeat.East);

        Assert.That(result.Actions, Does.Contain("Recontra"));
        Assert.That(result.Actions, Does.Not.Contain("Contra"));
    }

    [Test]
    public void CheckingAvailableBidsDoesNotMutateState()
    {
        var originalTurn = _state.CurrentPlayerSeat;
        var originalPhase = _state.Phase;
        var originalBid = _state.HighestBid;
        var originalPasses = _state.ConsecutivePasses;
        var originalMultiplier = _state.ContractMultiplier;

        for (int i = 0; i < 10; i++)
        {
            _service.GetAvailableBids(
                _state,
                PlayerSeat.West);
        }

        Assert.Multiple(() =>
        {
            Assert.That(_state.CurrentPlayerSeat,
                Is.EqualTo(originalTurn));

            Assert.That(_state.Phase,
                Is.EqualTo(originalPhase));

            Assert.That(_state.HighestBid,
                Is.EqualTo(originalBid));

            Assert.That(_state.ConsecutivePasses,
                Is.EqualTo(originalPasses));

            Assert.That(_state.ContractMultiplier,
                Is.EqualTo(originalMultiplier));
        });
    }

    [Test]
    public void AvailableActionsAgreeWithActualValidation()
    {
        var result = _service.GetAvailableBids(
            _state,
            PlayerSeat.West);

        foreach (var contract in Enum.GetValues<ContractType>())
        {
            var isAvailable =
                result.Contracts.Contains(contract.ToString());

            var isValid = _service.CanSubmitAction(
                _state,
                PlayerSeat.West,
                BidAction.Bid(contract));

            Assert.That(isAvailable, Is.EqualTo(isValid));
        }
    }

    [Test]
    public void NullArgumentsAreRejected()
    {
        Assert.Throws<ArgumentNullException>(() =>
            _service.CanSubmitAction(
                null!,
                PlayerSeat.West,
                BidAction.Pass()));

        Assert.Throws<ArgumentNullException>(() =>
            _service.CanSubmitAction(
                _state,
                PlayerSeat.West,
                null!));
    }
}