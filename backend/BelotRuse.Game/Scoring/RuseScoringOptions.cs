namespace BelotRuse.Game.Scoring;

public sealed record RuseScoringOptions
{
    public int LastTrickBonus { get; init; } = 10;

    // Added after the ordinary points have been calculated.
    public int CapotBonus { get; init; } = 90;

    // Ruse rule: No Trump capot totals 44 before contra/recontra.
    public int NoTrumpCapotBonus { get; init; } = 180;

    public int FourAcesNoTrumpBonus { get; init; } = 400;

    // Whether four aces may be declared in No Trump at all (Ruse only).
    public bool FourAcesInNoTrump { get; init; } = true;

    // Penalty for a failed contract.
    public int FailedContractKertik { get; init; } = 10;
    public int FailedNoTrumpKertik { get; init; } = 20;

    // Additional capot penalty under the Ruse interpretation.
    // Configurable in case your table treats it differently.
    public int CapotKertik { get; init; } = 10;
    public int NoTrumpCapotKertik { get; init; } = 20;

    public int RawPointsPerMatchPoint { get; init; } = 10;
    public int WinningScore { get; init; } = 151;

    public bool OnlyMadeDealCanFinish { get; init; }

    // Standard Belot.BG rule: a capot does not end the match.
    public bool NoExitOnCapot { get; init; } = true;
}