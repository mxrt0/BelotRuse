namespace BelotRoom.Game.Match;

public enum BiddingOutcome
{
    InProgress,
    ContractAccepted,
    RedealRequired
}

public sealed record BiddingResult(
    BiddingOutcome Outcome,
    PlayerSeat? NextDealerSeat = null);