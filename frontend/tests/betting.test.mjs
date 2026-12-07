import { test } from "node:test";
import assert from "node:assert/strict";
import { betChips, clampBet, potBet, stepBet } from "../src/services/betting.ts";

const limits = { minimum: 50, maximum: 1990, smallBlind: 25 };

test("bet chips are round multiples of the small blind", () => {
    assert.deepEqual(betChips(5), [5, 10, 25, 50]);
    assert.deepEqual(betChips(25), [25, 50, 125, 250]);
    assert.deepEqual(betChips(0), [1, 2, 5, 10]);
});

test("bets stay legal and round, but the minimum and all-in are kept exactly", () => {
    assert.equal(clampBet(10, limits), 50);
    assert.equal(clampBet(137, limits), 125);
    assert.equal(clampBet(5000, limits), 1990);
    assert.equal(clampBet(1990, limits), 1990);
    assert.equal(clampBet(Number.NaN, limits), 50);
    assert.equal(clampBet(60, { minimum: 55, maximum: 900, smallBlind: 25 }), 55);
});

test("pot-sized bets call first and then raise by the pot", () => {
    // 150 in the pot, 50 to call, nothing of ours in yet: a pot raise goes to 50 + 200 = 250.
    assert.equal(potBet(1, 150, 50, 0, limits), 250);
    assert.equal(potBet(0.5, 150, 50, 0, limits), 150);
    assert.equal(potBet(1, 10_000, 0, 0, limits), 1990);
});

test("plus and minus move one small blind at a time", () => {
    assert.equal(stepBet(50, 1, limits), 75);
    assert.equal(stepBet(75, -1, limits), 50);
    assert.equal(stepBet(50, -1, limits), 50);
    assert.equal(stepBet(1975, 1, limits), 1990);
    assert.equal(stepBet(1990, -1, limits), 1975);
});
