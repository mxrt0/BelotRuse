import test from "node:test";
import assert from "node:assert/strict";
import { cardScore, handAt, leaderOf, lesson, orderFrom } from "../src/services/beloteLesson.ts";
import { routeFor } from "../src/services/routes.ts";
import { tableLink } from "../src/services/tableLink.ts";

// The cards, winners and final score are checked against the engine in C# (BeloteLessonTests); this covers the reading.
test("the lesson has its own page and ends at a table with bots", () => {
    assert.equal(routeFor("#/belote/learn"), "belote/learn");
    assert.deepEqual(tableLink("#/belote?bots"), { mode: "bots" });
    assert.equal(tableLink("#/santase?bots"), null, "only Belote has it");
});

test("the hand grows after the bidding and shrinks with each card", () => {
    const bid = lesson.steps.findIndex(step => step.type === "bid");
    assert.equal(handAt(bid, []).length, 5);
    assert.equal(handAt(bid + 1, []).length, 8);
    assert.equal(handAt(bid + 2, ["HJ"]).length, 7);
});

test("whoever wins a trick leads the next, and play goes counter-clockwise", () => {
    const ruff = lesson.steps.findIndex(step => step.announce === "Белот");
    assert.equal(leaderOf(ruff), "West");
    assert.deepEqual(orderFrom("West"), ["West", "South", "East", "North"]);
});

test("the running points end at the lesson's total, whichever cards were chosen", () => {
    for (const played of [["HJ", "H9", "SA", "C7", "HK", "D9", "D8", "HQ"], ["H9", "HJ", "SA", "C7", "HQ", "D8", "D9", "HK"]])
        assert.deepEqual(cardScore(lesson.steps.length, played), lesson.score.cards);
});

test("every question explains each wrong answer", () => {
    for (const step of lesson.steps) {
        if (step.type === "pick") assert.deepEqual(Object.keys(step.wrong).sort(), step.cards.filter(card => card !== step.answer).sort());
        if (step.type === "choice") assert.equal(step.options.filter(option => option.right).length, 1);
        if (step.type === "choice") assert.ok(step.options.every(option => option.right || option.wrong));
        if (step.type === "bid") assert.deepEqual(Object.keys(step.wrong).sort(), ["AllTrump", "Clubs", "Diamonds", "NoTrump", "Pass", "Spades"]);
    }
});
