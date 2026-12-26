import assert from "node:assert/strict";
import { test } from "node:test";
import { finishedMatch } from "../src/services/matchEnd.ts";

const end = "2030-01-01T12:00:00Z";
const match = (more = {}) => ({ game: "belote", finishedAt: "2030-01-01T12:00:01Z", hasBots: false, place: 1, scores: [160, 90], players: [], ratingChange: 18, ...more });

test("the rating change comes from the game that just ended", () => {
    assert.equal(finishedMatch([match()], "belote", [160, 90], end, true)?.ratingChange, 18);
});
test("another game, another score or an older match isn't taken for it", () => {
    for (const other of [match({ game: "santase" }), match({ scores: [151, 90] }), match({ scores: null }), match({ finishedAt: "2030-01-01T11:50:00Z" })])
        assert.equal(finishedMatch([other], "belote", [160, 90], end, true), null);
});
test("a reload long after the end still finds it", () => {
    assert.equal(finishedMatch([match({ finishedAt: "2030-01-01T11:50:00Z" })], "belote", [160, 90], end, false)?.ratingChange, 18);
});
