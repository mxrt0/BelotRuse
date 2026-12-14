// The two Belote rule sets a host can pick. Numbers mirror BelotRuse.Game/Scoring/RuleSets.cs;
// tests/ruleSets.test.mjs reads that file so the two can't drift apart.
export type RuleSet = "ruse" | "classic";

export const ruleSets: RuleSet[] = ["ruse", "classic"];

export const ruleSetNames: Record<RuleSet, string> = { ruse: "Русенски", classic: "Класически" };

export interface RuleSetScoring {
    capotBonus: number;
    noTrumpCapotBonus: number;
    fourAcesNoTrump: number;
    failedKertik: number;
    failedNoTrumpKertik: number;
    capotKertik: number;
    noTrumpCapotKertik: number;
}

export const ruleSetScoring: Record<RuleSet, RuleSetScoring> = {
    ruse: { capotBonus: 90, noTrumpCapotBonus: 180, fourAcesNoTrump: 400, failedKertik: 10, failedNoTrumpKertik: 20, capotKertik: 10, noTrumpCapotKertik: 20 },
    classic: { capotBonus: 90, noTrumpCapotBonus: 90, fourAcesNoTrump: 0, failedKertik: 0, failedNoTrumpKertik: 0, capotKertik: 0, noTrumpCapotKertik: 0 },
};

/** A No Trump capot in game points: 260 doubled card points plus the bonus, divided by 10. */
export function noTrumpCapotPoints(ruleSet: RuleSet): number {
    return (260 + ruleSetScoring[ruleSet].noTrumpCapotBonus) / 10;
}

/** One line under the lobby switch that says what the choice changes. */
export function ruleSetHint(ruleSet: RuleSet): string {
    return ruleSet === "classic"
        ? `Без кертик и без четири аса в Без коз. Капо в Без коз е ${noTrumpCapotPoints("classic")} на 0.`
        : `С кертик, ${ruleSetScoring.ruse.fourAcesNoTrump} за четири аса в Без коз и капо ${noTrumpCapotPoints("ruse")} на 0.`;
}

/** Older servers don't send the field; they only played Ruse rules. */
export function ruleSetOf(value: { ruleSet?: RuleSet | null } | null | undefined): RuleSet {
    return value?.ruleSet === "classic" ? "classic" : "ruse";
}
