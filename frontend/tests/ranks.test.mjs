import assert from "node:assert/strict";
import test from "node:test";
import { nextRank, rankFor, ratingChangeLabel, startingRating } from "../src/services/ranks.ts";

test("ratings map to the five ranks at their boundaries", () => {
    assert.equal(rankFor(640).name, "Новак");
    assert.equal(rankFor(899).name, "Новак");
    assert.equal(rankFor(900).name, "Картоиграч");
    assert.equal(rankFor(startingRating).name, "Картоиграч");
    assert.equal(rankFor(1100).name, "Белотаджия");
    assert.equal(rankFor(1300).name, "Майстор");
    assert.equal(rankFor(1500).name, "Гросмайстор");
    assert.equal(rankFor(2400).name, "Гросмайстор");
});

test("progress points at the next rank and stops at the top", () => {
    assert.deepEqual(nextRank(1000), { rank: rankFor(1100), missing: 100, progress: 0.5 });
    assert.equal(nextRank(1299).missing, 1);
    assert.equal(nextRank(1500), null);
    assert.ok(nextRank(500).progress >= 0);
});

test("rating changes read naturally", () => {
    assert.equal(ratingChangeLabel(18), "+18");
    assert.equal(ratingChangeLabel(-7), "−7");
    assert.equal(ratingChangeLabel(0), "±0");
});
