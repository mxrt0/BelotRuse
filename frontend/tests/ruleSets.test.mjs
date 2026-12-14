import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { noTrumpCapotPoints, ruleSetHint, ruleSetOf, ruleSetScoring } from "../src/services/ruleSets.ts";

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
