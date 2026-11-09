namespace BelotRuse.Game.Match;

public enum BidActionType
{
    Pass,
    Bid,
    Contra,
    Recontra
}

public sealed record BidAction(
    BidActionType Type,
    ContractType? Contract = null)
{
    public static BidAction Pass() =>
        new(BidActionType.Pass);

    public static BidAction Bid(ContractType contract) =>
        new(BidActionType.Bid, contract);

    public static BidAction Contra() =>
        new(BidActionType.Contra);

    public static BidAction Recontra() =>
        new(BidActionType.Recontra);
}