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

/** The single rules a host can switch on top of a preset. Mirrors HouseRules in RuleSets.cs. */
export interface HouseRules {
    kertik: boolean;
    fourAces: boolean;
    noTrumpCapot: number;
}

export type HouseRule = "kertik" | "fourAces" | "capot";

export const capotChoices = [44, 35] as const;

export const houseRuleDefaults: Record<RuleSet, HouseRules> = {
    ruse: { kertik: true, fourAces: true, noTrumpCapot: 44 },
    classic: { kertik: false, fourAces: false, noTrumpCapot: 35 },
};

/** The table's house rules; older servers don't send them, so the preset's defaults stand. */
export function houseRulesOf(room: { ruleSet?: RuleSet | null; houseRules?: HouseRules | null } | null | undefined): HouseRules {
    return room?.houseRules ?? houseRuleDefaults[ruleSetOf(room)];
}

/** The rules picked before a table exists; applied through the lobby's own calls once it does. */
export interface NewTableRules {
    ruleSet: RuleSet;
    houseRules: HouseRules;
}

export const defaultTableRules: NewTableRules = { ruleSet: "ruse", houseRules: houseRuleDefaults.ruse };

/** One single rule changed; the capot is a number, the others are switches (0 or 1), as SetHouseRule takes them. */
export function withHouseRule(rules: HouseRules, rule: HouseRule, value: number): HouseRules {
    return rule === "capot" ? { ...rules, noTrumpCapot: value } : { ...rules, [rule]: value === 1 };
}

export function differsFromPreset({ ruleSet, houseRules }: NewTableRules): boolean {
    const preset = houseRuleDefaults[ruleSet];
    return houseRules.kertik !== preset.kertik || houseRules.fourAces !== preset.fourAces || houseRules.noTrumpCapot !== preset.noTrumpCapot;
}

/** The hub calls that turn a new table (Ruse by default) into the picked rules: the preset first, as it resets single rules. */
export function ruleCalls({ ruleSet, houseRules }: NewTableRules): (["SetRuleSet", RuleSet] | ["SetHouseRule", HouseRule, number])[] {
    const preset = houseRuleDefaults[ruleSet];
    return [
        ...(ruleSet !== "ruse" ? [["SetRuleSet", ruleSet] as ["SetRuleSet", RuleSet]] : []),
        ...(["kertik", "fourAces"] as const).filter(rule => houseRules[rule] !== preset[rule])
            .map(rule => ["SetHouseRule", rule, houseRules[rule] ? 1 : 0] as ["SetHouseRule", HouseRule, number]),
        ...(houseRules.noTrumpCapot !== preset.noTrumpCapot ? [["SetHouseRule", "capot", houseRules.noTrumpCapot] as ["SetHouseRule", HouseRule, number]] : [])
    ];
}

/** What a table plays as one word: its preset, or "custom" once the host changed a single rule. */
export type TableRules = RuleSet | "custom";

export function tableRulesOf(room: { ruleSet?: RuleSet | null; isCustomRules?: boolean } | null | undefined): TableRules {
    return room?.isCustomRules ? "custom" : ruleSetOf(room);
}

export const tableRulesNames: Record<TableRules, string> = { ...ruleSetNames, custom: "Персонализирани" };
/** The lobby's three choices, in order. */
export const tableRuleChoices: TableRules[] = ["ruse", "classic", "custom"];
