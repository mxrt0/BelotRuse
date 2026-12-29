import assert from "node:assert/strict";
import { test } from "node:test";
import { closestAchievements } from "../src/services/achievements.ts";
import { finishedMatch, tableKind } from "../src/services/matchEnd.ts";

const end = "2030-01-01T12:00:00Z";
const match = (more = {}) => ({ game: "belote", finishedAt: "2030-01-01T12:00:01Z", hasBots: false, place: 1, scores: [160, 90], players: [], ratingChange: 18, ...more });

test("the rating change comes from the game that just ended", () => {
    assert.equal(finishedMatch([match()], { game: "belote", scores: [160, 90], endedAt: end }, true)?.ratingChange, 18);
});
test("another game, another score or an older match isn't taken for it", () => {
    for (const other of [match({ game: "santase" }), match({ scores: [151, 90] }), match({ scores: null }), match({ finishedAt: "2030-01-01T11:50:00Z" })])
        assert.equal(finishedMatch([other], { game: "belote", scores: [160, 90], endedAt: end }, true), null);
});
test("a reload long after the end still finds it", () => {
    assert.equal(finishedMatch([match({ finishedAt: "2030-01-01T11:50:00Z" })], { game: "belote", scores: [160, 90], endedAt: end }, false)?.ratingChange, 18);
});
test("poker has no score to compare", () => {
    const poker = match({ game: "poker", scores: null });
    assert.equal(finishedMatch([match(), poker], { game: "poker", scores: null, endedAt: end }, true), poker);
});
test("cups and leagues come before quick games, and the rest are people's own tables", () => {
    assert.deepEqual([tableKind(true, null), tableKind(true, "belote-2030-01-06"), tableKind(false, null)], ["quick", "cup", "table"]);
});
test("the closest achievements are started, unearned, countable and of this game or any", () => {
    const item = (id, game, progress, target, earnedAt = null) => ({ id, game, progress, target, earnedAt });
    const list = [item("regular", null, 40, 100), item("belote-10", "belote", 9, 10), item("belote-100", "belote", 9, 100), item("santase-10", "santase", 9, 10),
        item("first-win", null, 1, 1, end), item("belote-capot", "belote", 0, 1), item("streak", null, 0, 5)];
    assert.deepEqual(closestAchievements(list, "belote", 2).map(found => found.id), ["belote-10", "regular"]);
});
