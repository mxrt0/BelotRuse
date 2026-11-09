
using BelotRuse.Game.Match;

namespace BelotRuse.Game.Services;

public sealed class BiddingService
{
    private readonly DealService _dealService;

    public BiddingService(DealService dealService)
    {
        _dealService = dealService
            ?? throw new ArgumentNullException(nameof(dealService));
    }

    // --------------------------------------------------
    // Execute a bidding action
    // --------------------------------------------------

    public BiddingResult SubmitAction(
        GameState state,
        PlayerSeat actingSeat,
        BidAction action)
    {
        ValidateAction(state, actingSeat, action);

        switch (action.Type)
        {
            case BidActionType.Pass:
                state.ConsecutivePasses++;

                if (state.HighestBid is not null &&
                    state.ConsecutivePasses == 3)
                {
                    _dealService.CompleteBiddingAndDealRemaining(
                        state,
                        state.HighestBid.Value);

                    state.RecordBidAction(actingSeat, action);
                    return new BiddingResult(
                        BiddingOutcome.ContractAccepted);
                }

                if (state.HighestBid is null &&
                    state.ConsecutivePasses == 4)
                {
                    var nextDealerSeat =
                        state.DealerSeat.NextCounterClockwise();

                    state.DiscardDeal();
                    state.Phase = GamePhase.Completed;

                    state.RecordBidAction(actingSeat, action);
                    return new BiddingResult(
                        BiddingOutcome.RedealRequired,
                        nextDealerSeat);
                }

                break;

            case BidActionType.Bid:
                state.HighestBid = action.Contract!.Value;
                state.HighestBidderSeat = actingSeat;
                state.ContractMultiplier = 1;
                state.ContraSeat = null;
                state.RecontraSeat = null;
                state.ConsecutivePasses = 0;
                break;

            case BidActionType.Contra:
                state.ContractMultiplier = 2;
                state.ContraSeat = actingSeat;
                state.ConsecutivePasses = 0;
                break;

            case BidActionType.Recontra:
                state.ContractMultiplier = 4;
                state.RecontraSeat = actingSeat;
                state.ConsecutivePasses = 0;
                break;

            default:
                throw new ArgumentOutOfRangeException(
                    nameof(action.Type));
        }

        state.RecordBidAction(actingSeat, action);
        state.CurrentPlayerSeat =
            state.CurrentPlayerSeat.NextCounterClockwise();

        return new BiddingResult(BiddingOutcome.InProgress);
    }

    // --------------------------------------------------
    // Read-only bidding validation
    // --------------------------------------------------

    public bool CanSubmitAction(
        GameState state,
        PlayerSeat actingSeat,
        BidAction action)
    {
        ArgumentNullException.ThrowIfNull(state);
        ArgumentNullException.ThrowIfNull(action);

        try
        {
            ValidateAction(state, actingSeat, action);
            return true;
        }
        catch (ArgumentException)
        {
            return false;
        }
        catch (InvalidOperationException)
        {
            return false;
        }
    }

    public (
        IReadOnlyList<string> Actions,
        IReadOnlyList<string> Contracts
    ) GetAvailableBids(
        GameState state,
        PlayerSeat actingSeat)
    {
        ArgumentNullException.ThrowIfNull(state);

        if (state.Phase != GamePhase.Bidding ||
            state.CurrentPlayerSeat != actingSeat)
        {
            return ([], []);
        }

        var actions = new List<string>();
        var contracts = new List<string>();

        if (CanSubmitAction(
            state,
            actingSeat,
            BidAction.Pass()))
        {
            actions.Add(nameof(BidActionType.Pass));
        }

        if (CanSubmitAction(
            state,
            actingSeat,
            BidAction.Contra()))
        {
            actions.Add(nameof(BidActionType.Contra));
        }

        if (CanSubmitAction(
            state,
            actingSeat,
            BidAction.Recontra()))
        {
            actions.Add(nameof(BidActionType.Recontra));
        }

        foreach (var contract in Enum.GetValues<ContractType>())
        {
            if (CanSubmitAction(
                state,
                actingSeat,
                BidAction.Bid(contract)))
            {
                contracts.Add(contract.ToString());
            }
        }

        if (contracts.Count > 0)
        {
            actions.Add(nameof(BidActionType.Bid));
        }

        return (actions, contracts);
    }

    // --------------------------------------------------
    // Shared validation - DOES NOT mutate GameState
    // --------------------------------------------------

    private static void ValidateAction(
        GameState state,
        PlayerSeat actingSeat,
        BidAction action)
    {
        ArgumentNullException.ThrowIfNull(state);
        ArgumentNullException.ThrowIfNull(action);

        if (state.Phase != GamePhase.Bidding)
        {
            throw new InvalidOperationException(
                "The game is not in the bidding phase.");
        }

        if (actingSeat != state.CurrentPlayerSeat)
        {
            throw new InvalidOperationException(
                "It is not this player's turn.");
        }

        ValidateActionShape(action);

        switch (action.Type)
        {
            case BidActionType.Pass:
                // Passing is always allowed during your bidding turn.
                break;

            case BidActionType.Bid:
                {
                    var proposedContract = action.Contract!.Value;

                    if (state.HighestBid is not null &&
                        (int)proposedContract <= (int)state.HighestBid.Value)
                    {
                        throw new InvalidOperationException(
                            "A new bid must be higher than the current bid.");
                    }

                    break;
                }

            case BidActionType.Contra:
                {
                    if (state.HighestBid is null ||
                        state.HighestBidderSeat is null)
                    {
                        throw new InvalidOperationException(
                            "Contra requires an existing contract bid.");
                    }

                    if (state.ContractMultiplier != 1)
                    {
                        throw new InvalidOperationException(
                            "The contract has already been countered.");
                    }

                    if (AreTeammates(
                        actingSeat,
                        state.HighestBidderSeat.Value))
                    {
                        throw new InvalidOperationException(
                            "You cannot contra your own team's contract.");
                    }

                    break;
                }

            case BidActionType.Recontra:
                {
                    if (state.HighestBid is null ||
                        state.HighestBidderSeat is null)
                    {
                        throw new InvalidOperationException(
                            "Recontra requires an existing contract bid.");
                    }

                    if (state.ContractMultiplier != 2)
                    {
                        throw new InvalidOperationException(
                            "Recontra requires a previous contra.");
                    }

                    if (!AreTeammates(
                        actingSeat,
                        state.HighestBidderSeat.Value))
                    {
                        throw new InvalidOperationException(
                            "Only the contract owner's team can recontra.");
                    }

                    break;
                }

            default:
                throw new ArgumentOutOfRangeException(
                    nameof(action.Type));
        }
    }

    // --------------------------------------------------
    // Action format validation
    // --------------------------------------------------

    private static void ValidateActionShape(BidAction action)
    {
        if (!Enum.IsDefined(action.Type))
        {
            throw new ArgumentOutOfRangeException(nameof(action.Type));
        }

        if (action.Type == BidActionType.Bid)
        {
            if (action.Contract is null)
            {
                throw new ArgumentException(
                    "A bid must specify a contract.",
                    nameof(action));
            }

            if (!Enum.IsDefined(action.Contract.Value))
            {
                throw new ArgumentOutOfRangeException(
                    nameof(action.Contract));
            }
        }
        else if (action.Contract is not null)
        {
            throw new ArgumentException(
                "Only a bid action can specify a contract.",
                nameof(action));
        }
    }

    private static bool AreTeammates(
        PlayerSeat first,
        PlayerSeat second)
    {
        return first == second ||
               first.GetPartner() == second;
    }
}
