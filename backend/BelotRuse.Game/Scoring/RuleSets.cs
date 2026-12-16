namespace BelotRuse.Game.Scoring;

/// <summary>Which scoring rules a table plays. Bidding, play and announcements outside No Trump are the same in both.</summary>
public enum BeloteRuleSet
{
    /// <summary>Ruse rules: kertik penalties, a 44 capot and 400 for four aces in No Trump.</summary>
    Ruse,

    /// <summary>The usual Bulgarian rules: no kertik, no four aces in No Trump, and a No Trump capot is +90 (35 points).</summary>
    Classic
}

/// <summary>
/// The rules a host can switch one by one on top of a preset ("домашни правила").
/// <paramref name="NoTrumpCapot"/> is the capot's match points in No Trump: 44 (Ruse) or 35 (Classic).
/// </summary>
public sealed record HouseRules(bool Kertik, bool FourAcesInNoTrump, int NoTrumpCapot)
{
    public const int RuseCapot = 44;
    public const int ClassicCapot = 35;

    public static bool ValidCapot(int points) => points is RuseCapot or ClassicCapot;
}

public static class RuleSets
{
    private static readonly HouseRules RuseDefaults = new(Kertik: true, FourAcesInNoTrump: true, NoTrumpCapot: HouseRules.RuseCapot);
    private static readonly HouseRules ClassicDefaults = new(Kertik: false, FourAcesInNoTrump: false, NoTrumpCapot: HouseRules.ClassicCapot);

    /// <summary>The house rules a preset starts from.</summary>
    public static HouseRules Defaults(BeloteRuleSet ruleSet) => ruleSet == BeloteRuleSet.Classic ? ClassicDefaults : RuseDefaults;

    /// <summary>
    /// Applies house rules to a set of Ruse options (the configured ones, so appsettings overrides still count).
    /// Kertik off zeroes every kertik; four aces off removes the No Trump four-aces bonus; a 35 capot is +90 instead of +180.
    /// </summary>
    public static RuseScoringOptions Build(HouseRules rules, RuseScoringOptions ruse)
    {
        ArgumentNullException.ThrowIfNull(rules);
        ArgumentNullException.ThrowIfNull(ruse);
        var options = ruse;
        if (!rules.Kertik)
        {
            options = options with { FailedContractKertik = 0, FailedNoTrumpKertik = 0, CapotKertik = 0, NoTrumpCapotKertik = 0 };
        }
        if (!rules.FourAcesInNoTrump)
        {
            options = options with { FourAcesNoTrumpBonus = 0, FourAcesInNoTrump = false };
        }
        if (rules.NoTrumpCapot == HouseRules.ClassicCapot)
        {
            options = options with { NoTrumpCapotBonus = ClassicOptions.NoTrumpCapotBonus };
        }
        return options;
    }

    private static readonly RuseScoringOptions RuseOptions = new();

    private static readonly RuseScoringOptions ClassicOptions = new()
    {
        NoTrumpCapotBonus = 90,
        FourAcesNoTrumpBonus = 0,
        FourAcesInNoTrump = false,
        FailedContractKertik = 0,
        FailedNoTrumpKertik = 0,
        CapotKertik = 0,
        NoTrumpCapotKertik = 0
    };

    /// <summary>The scoring values of a rule set. The returned options are shared; treat them as read-only.</summary>
    public static RuseScoringOptions Options(BeloteRuleSet ruleSet) => ruleSet switch
    {
        BeloteRuleSet.Classic => ClassicOptions,
        _ => RuseOptions
    };

    /// <summary>The wire name of a rule set: "ruse" or "classic".</summary>
    public static string Name(BeloteRuleSet ruleSet) => ruleSet == BeloteRuleSet.Classic ? "classic" : "ruse";

    public static bool TryParse(string? name, out BeloteRuleSet ruleSet)
    {
        ruleSet = name switch
        {
            "ruse" => BeloteRuleSet.Ruse,
            "classic" => BeloteRuleSet.Classic,
            _ => (BeloteRuleSet)(-1)
        };
        return Enum.IsDefined(ruleSet);
    }
}
