import assert from "node:assert/strict";
import test from "node:test";
import { clearMutes, isBlockedSeat, isMuted, markBlocked, setBlockedSeats, setMuted } from "../src/services/mutes.ts";

test("a mute hides one person's reactions at one table", () => {
    setMuted("belote", "ROOMA", "North", "Иван", true);
    assert.equal(isMuted("belote", "ROOMA", "North", "Иван"), true);
    assert.equal(isMuted("belote", "ROOMA", "East", "Мария"), false, "other seats are untouched");
    assert.equal(isMuted("belote", "ROOMB", "North", "Иван"), false, "other tables are untouched");
    assert.equal(isMuted("santase", "ROOMA", "North", "Иван"), false, "other games are untouched");
    setMuted("belote", "ROOMA", "North", "Иван", false);
    assert.equal(isMuted("belote", "ROOMA", "North", "Иван"), false);
});

test("a mute does not follow the seat to someone new", () => {
    setMuted("belote", "ROOMC", "West", "Петър", true);
    assert.equal(isMuted("belote", "ROOMC", "West", "Гост"), false);
});

test("blocked seats from the server are muted whoever the name", () => {
    setBlockedSeats("santase", "ROOMD", [1]);
    assert.equal(isMuted("santase", "ROOMD", "1", "Някой"), true);
    assert.equal(isBlockedSeat("santase", "ROOMD", "1"), true);
    setBlockedSeats("santase", "ROOMD", []);
    assert.equal(isMuted("santase", "ROOMD", "1", "Някой"), false, "an unblock clears it");
});

test("blocking at the table hides the player before the next snapshot", () => {
    markBlocked("belote", "ROOME", "South");
    assert.equal(isMuted("belote", "ROOME", "South", undefined), true);
});

test("leaving the table forgets its mutes", () => {
    setMuted("belote", "ROOMF", "North", "Иван", true);
    clearMutes("belote", "ROOMF");
    assert.equal(isMuted("belote", "ROOMF", "North", "Иван"), false);
    assert.equal(isMuted("belote", null, "North", "Иван"), false, "no room means nothing is muted");
});
