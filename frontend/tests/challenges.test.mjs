import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { challengeNote, challengeTexts } from "../src/services/challenges.ts";

const cSharp = readFileSync(new URL("../../backend/BelotRuse.Api/Accounts/Challenges.cs", import.meta.url), "utf8");
const rules = [...cSharp.matchAll(/new\("([\w-]+)", (null|MatchRecord\.\w+), (\d+),/g)].map(match => ({ id: match[1], target: Number(match[3]) }));

test("every goal the server sets has its words, and no others", () => {
    assert.ok(rules.length >= 10);
    assert.deepEqual(Object.keys(challengeTexts).sort(), rules.map(rule => rule.id).sort());
});

test("a number in the text is the server's", () => {
    const number = name => cSharp.match(new RegExp(`const int ${name} = (\\d+)`))[1];
    for (const { id, target } of rules.filter(rule => rule.target > 1)) assert.match(challengeTexts[id], new RegExp(`(^|\\D)${target}(\\D|$)`), id);
    assert.match(challengeTexts["belote-points"], new RegExp(`поне ${number("BelotePoints")} точки`));
    assert.match(challengeTexts["poker-final"], new RegExp(`поне ${number("FinalTable")} играчи`));
});

test("the note says what happens to the streak", () => {
    const note = you => challengeNote({ id: "any-win", game: null, target: 1, serverTime: "", endsAt: "", you });
    assert.match(note(null), /ботове/);
    assert.match(note({ progress: 0, completed: false, streak: 0, bestStreak: 5 }), /ботове/);
    assert.match(note({ progress: 0, completed: false, streak: 1, bestStreak: 5 }), /^1 ден поред\. Изпълни го днес/);
    assert.match(note({ progress: 1, completed: true, streak: 4, bestStreak: 5 }), /^4 дни поред/);
    assert.match(note({ progress: 1, completed: true, streak: 1, bestStreak: 1 }), /^Готово за днес/);
});
