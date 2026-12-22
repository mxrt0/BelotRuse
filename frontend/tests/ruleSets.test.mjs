import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { capotChoices, defaultTableRules, differsFromPreset, houseRuleDefaults, houseRulesOf, noTrumpCapotPoints, ruleCalls, ruleSetHint, ruleSetOf, ruleSetScoring, tableRulesOf, withHouseRule } from "../src/services/ruleSets.ts";

const scoring = new URL("../../backend/BelotRuse.Game/Scoring/", import.meta.url);
const defaults = readFileSync(new URL("RuseScoringOptions.cs", scoring), "utf8");
const presets = readFileSync(new URL("RuleSets.cs", scoring), "utf8");

// C# property → the field the rules page and lobby show.
const fields = {
    CapotBonus: "capotBonus",
    NoTrumpCapotBonus: "noTrumpCapotBonus",
    FourAcesNoTrumpBonus: "fourAcesNoTrump",
    FailedContractKertik: "failedKertik",
    FailedNoTrumpKertik: "failedNoTrumpKertik",
    CapotKertik: "capotKertik",
    NoTrumpCapotKertik: "noTrumpCapotKertik",
};

function engineValues(overrides) {
    const values = {};
    for (const [property, field] of Object.entries(fields)) {
        const fallback = defaults.match(new RegExp(`int ${property} \\{ get; init; \\} = (\\d+);`));
        assert.ok(fallback, `RuseScoringOptions.${property} has a default`);
        const override = overrides.match(new RegExp(`\\b${property} = (\\d+)`));
        values[field] = Number((override ?? fallback)[1]);
    }
    return values;
}

test("the frontend's rule numbers match the engine presets", () => {
    const classicBlock = presets.match(/ClassicOptions = new\(\)\s*\{([^}]*)\}/);
    assert.ok(classicBlock, "RuleSets.cs defines ClassicOptions");
    assert.deepEqual(ruleSetScoring.ruse, engineValues(""));
    assert.deepEqual(ruleSetScoring.classic, engineValues(classicBlock[1]));
});

test("a No Trump capot is 44 under Ruse rules and 35 under Classic", () => {
    assert.equal(noTrumpCapotPoints("ruse"), 44);
    assert.equal(noTrumpCapotPoints("classic"), 35);
    assert.match(ruleSetHint("classic"), /35 на 0/);
    assert.match(ruleSetHint("ruse"), /400/);
});

test("rooms without a rule set play Ruse rules", () => {
    assert.equal(ruleSetOf(undefined), "ruse");
    assert.equal(ruleSetOf({}), "ruse");
    assert.equal(ruleSetOf({ ruleSet: null }), "ruse");
    assert.equal(ruleSetOf({ ruleSet: "classic" }), "classic");
});

test("house-rule defaults match the engine's presets", () => {
    const record = (name) => {
        const match = presets.match(new RegExp(`${name} = new\\(Kertik: (true|false), FourAcesInNoTrump: (true|false), NoTrumpCapot: HouseRules\\.(\\w+)\\)`));
        assert.ok(match, `RuleSets.cs defines ${name}`);
        const capot = Number(presets.match(new RegExp(`const int ${match[3]} = (\\d+);`))[1]);
        return { kertik: match[1] === "true", fourAces: match[2] === "true", noTrumpCapot: capot };
    };
    assert.deepEqual(houseRuleDefaults.ruse, record("RuseDefaults"));
    assert.deepEqual(houseRuleDefaults.classic, record("ClassicDefaults"));
    assert.deepEqual([...capotChoices], [noTrumpCapotPoints("ruse"), noTrumpCapotPoints("classic")]);
});

test("tables with changed rules are custom; older servers fall back to the preset", () => {
    assert.equal(tableRulesOf({ ruleSet: "classic" }), "classic");
    assert.equal(tableRulesOf({ ruleSet: "ruse", isCustomRules: true }), "custom");
    assert.deepEqual(houseRulesOf({ ruleSet: "classic" }), houseRuleDefaults.classic);
    const custom = { kertik: false, fourAces: true, noTrumpCapot: 44 };
    assert.deepEqual(houseRulesOf({ ruleSet: "ruse", houseRules: custom }), custom);
});

test("the create form's rules become the lobby's own calls, preset first", () => {
    assert.deepEqual(ruleCalls(defaultTableRules), []);
    const classic = { ruleSet: "classic", houseRules: houseRuleDefaults.classic };
    assert.deepEqual(ruleCalls(classic), [["SetRuleSet", "classic"]]);
    assert.equal(differsFromPreset(classic), false);
    const custom = { ruleSet: "classic", houseRules: withHouseRule(withHouseRule(houseRuleDefaults.classic, "kertik", 1), "capot", 44) };
    assert.equal(differsFromPreset(custom), true);
    assert.deepEqual(ruleCalls(custom), [["SetRuleSet", "classic"], ["SetHouseRule", "kertik", 1], ["SetHouseRule", "capot", 44]]);
});
