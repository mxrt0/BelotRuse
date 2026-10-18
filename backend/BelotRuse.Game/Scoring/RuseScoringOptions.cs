namespace BelotRoom.Game.Scoring;

public sealed record RuseScoringOptions
{
    public int LastTrickBonus { get; init; } = 10;

    public int CapotBonus { get; init; } = 90;

    // Ruse interpretation: 260 + 180 = 440,
    // which records as 44 points before multipliers.
    public int NoTrumpCapotBonus { get; init; } = 180;

    public int FourAcesNoTrumpBonus { get; init; } = 400;

    public int FailedContractKertik { get; init; } = 10;

    public int FailedNoTrumpKertik { get; init; } = 20;

    public int RawPointsPerMatchPoint { get; init; } = 10;
}