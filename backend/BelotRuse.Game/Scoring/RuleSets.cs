namespace BelotRuse.Game.Scoring;

/// <summary>Which scoring rules a table plays. Bidding, play and announcements outside No Trump are the same in both.</summary>
public enum BeloteRuleSet
{
    /// <summary>Ruse rules: kertik penalties, a 44 capot and 400 for four aces in No Trump.</summary>
    Ruse,

    /// <summary>The usual Bulgarian rules: no kertik, no four aces in No Trump, and a No Trump capot is +90 (35 points).</summary>
    Classic
}

public static class RuleSets
{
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
