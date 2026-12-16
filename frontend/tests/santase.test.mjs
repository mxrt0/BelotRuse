import assert from "node:assert/strict";
import test from "node:test";
import { callText, resultText, secondsLeft, sortSantaseHand } from "../src/services/santase.ts";

const card = (suit, rank) => ({ suit, rank });

test("the hand groups suits, strongest first, with trumps at the right end", () => {
    const hand = [card("Hearts", "Nine"), card("Spades", "King"), card("Hearts", "Ace"), card("Clubs", "Ten"), card("Spades", "Ten"), card("Hearts", "Ten")];
    assert.deepEqual(sortSantaseHand(hand, "Spades"), [
        card("Hearts", "Ace"), card("Hearts", "Ten"), card("Hearts", "Nine"),
        card("Clubs", "Ten"),
        card("Spades", "Ten"), card("Spades", "King")
    ]);
});

test("table calls read like players say them", () => {
    assert.equal(callText({ kind: "Marriage", points: 40 }), "Четирийсет");
    assert.equal(callText({ kind: "Marriage", points: 20 }), "Двайсет");
    assert.equal(callText({ kind: "Close", points: 0 }), "Затварям");
    assert.equal(callText({ kind: "Declare", points: 0 }), "Шейсет и шест");
});

test("deal results name the winner and the game points", () => {
    const names = ["Ани", "Боби"];
    assert.equal(resultText({ winner: 0, gamePoints: 2, reason: "Declared", points: [70, 20] }, names), "Ани обяви 66 и взе 2 точки.");
    assert.equal(resultText({ winner: 1, gamePoints: 3, reason: "WrongDeclaration", points: [50, 40] }, names), "Ани обяви 66 без да ги има. Боби взема 3 точки.");
    assert.equal(resultText({ winner: 0, gamePoints: 1, reason: "ClosedOut", points: [68, 40] }, names, 0), "Ани затвори и стигна 66: 1 точка.");
    assert.equal(resultText({ winner: 1, gamePoints: 3, reason: "ClosedOut", points: [60, 40] }, names, 0), "Ани затвори, но не стигна 66. Боби взема 3 точки.");
    assert.equal(resultText({ winner: 1, gamePoints: 1, reason: "LastTrick", points: [55, 65] }, names), "Боби взе последната ръка: 1 точка.");
});

test("the countdown runs on the local clock from when the snapshot arrived", () => {
    const server = "2026-01-01T10:00:00.000Z";
    assert.equal(secondsLeft(null, server, 0, 0), null);
    assert.equal(secondsLeft("2026-01-01T10:00:10.000Z", server, 1000, 4000), 7);
    assert.equal(secondsLeft("2026-01-01T10:00:10.000Z", server, 0, 20000), 0);
});
