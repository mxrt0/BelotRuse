import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { achievementTexts, orderAchievements } from "../src/services/achievements.ts";

const cSharp = readFileSync(new URL("../../backend/BelotRuse.Api/Accounts/Achievements.cs", import.meta.url), "utf8");
const constants = Object.fromEntries([...cSharp.matchAll(/const string (\w+) = "([\w-]+)"/g)].map(match => [match[1], match[2]]));
const rules = [...cSharp.matchAll(/new\((?:"([\w-]+)"|(\w+)), (?:null|MatchRecord\.\w+), (\d+),/g)]
    .map(match => ({ id: match[1] ?? constants[match[2]], target: Number(match[3]) }));

test("every achievement the server counts has its words, and no others", () => {
    assert.ok(rules.length >= 19);
    assert.deepEqual(Object.keys(achievementTexts).sort(), rules.map(rule => rule.id).sort());
});

test("a number in the text is the server's target", () => {
    for (const { id, target } of rules.filter(rule => rule.target > 1))
        assert.match(achievementTexts[id].text, new RegExp(`(^|\\D)${target}(\\D|$)`), id);
});

test("the backfill of old games uses the same targets", () => {
    const sql = readFileSync(new URL("../../backend/BelotRuse.Api/Accounts/Migrations/015_achievements.sql", import.meta.url), "utf8");
    const filled = [...sql.matchAll(/\('([\w-]+)', (\d+), /g)];
    assert.ok(filled.length >= 12);
    for (const [, id, target] of filled) assert.equal(rules.find(rule => rule.id === id)?.target, Number(target), id);
});

test("earned ones come first, latest on top, then the closest to done", () => {
    const item = (id, progress, target, earnedAt = null) => ({ id, game: null, progress, target, earnedAt });
    const list = [item("regular", 10, 100), item("streak", 4, 5), item("first-game", 1, 1, "2030-01-01T00:00:00Z"),
        item("first-win", 1, 1, "2030-01-02T00:00:00Z"), item("from-a-newer-server", 1, 2)];
    assert.deepEqual(orderAchievements(list).map(entry => entry.id), ["first-win", "first-game", "streak", "regular"]);
});
