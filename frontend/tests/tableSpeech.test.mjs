import assert from "node:assert/strict";
import test from "node:test";
import { beloteSpeech } from "../src/services/tableSpeech.ts";
import { wrapFocus } from "../src/services/dialogFocus.ts";

const players = [["North", "Ана"], ["West", "Борис"], ["South", "Вера"], ["East", "Георги"]].map(([seat, displayName]) => ({ seat, displayName }));
const table = (phase, currentPlayerSeat, rest = {}) => ({
    yourSeat: "South", room: { players }, game: { phase, currentPlayerSeat }, bidding: null, currentTrick: null, completedTricks: [], ...rest
});
const card = (rank, suit) => ({ rank, suit });

test("a screen reader hears the last bid and whose turn it is", () => {
    const bidding = { lastActions: { West: { kind: "Bid", contract: "Hearts" }, North: { kind: "Pass", contract: null } } };
    assert.equal(beloteSpeech(table("Bidding", "South", { bidding })), "Борис: Купа. Твой ред е.");
    assert.equal(beloteSpeech(table("Bidding", "West", { bidding })), "Ана: Пас. На ход е Борис.");
});

test("it hears the last card, who took the trick and the contract before the first card", () => {
    const plays = [{ seat: "North", card: card("Ace", "Spades") }, { seat: "West", card: card("Ten", "Spades") }];
    assert.equal(beloteSpeech(table("Playing", "South", { currentTrick: { plays, winnerSeat: null } })), "Борис: Десетка Пика. Твой ред е.");
    assert.equal(beloteSpeech(table("Playing", "North", { currentTrick: { plays: [], winnerSeat: null }, completedTricks: [{ plays, winnerSeat: "North" }] })),
        "Борис: Десетка Пика. Ана взема ръката. На ход е Ана.");
    assert.equal(beloteSpeech(table("Playing", "East", { bidding: { contract: "AllTrump" } })), "Играе се Всичко коз. На ход е Георги.");
});

test("spectators are never told it is their turn, and results speak for themselves", () => {
    assert.equal(beloteSpeech(table("Playing", "South", { isSpectator: true })), "На ход е Вера.");
    assert.equal(beloteSpeech(table("Scoring", "South")), "");
});

test("Tab goes around inside a dialog", () => {
    const items = ["first", "middle", "last"];
    assert.equal(wrapFocus(items, "last", false), "first");
    assert.equal(wrapFocus(items, "first", true), "last");
    assert.equal(wrapFocus(items, "middle", false), null);
    assert.equal(wrapFocus(items, "somewhere behind", false), "first");
    assert.equal(wrapFocus([], null, false), null);
});
