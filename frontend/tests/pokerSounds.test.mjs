import { test } from "node:test";
import assert from "node:assert/strict";
import { pokerSoundEvents } from "../src/services/pokerSounds.ts";

const card = (rank, suit = "Hearts") => ({ rank, suit });

function player(seat, change = {}) {
    return {
        seat, name: `P${seat}`, isHost: seat === 0, connected: true, chips: 1000, bet: 0, folded: false, inHand: true,
        cardCount: 2, cards: [], lastAction: "", won: 0, handName: null, bestHand: [], combinationCards: [], isBot: seat !== 0,
        ...change
    };
}

function snapshot(change = {}, players = [player(0), player(1), player(2)]) {
    return {
        version: 10, code: "ABCDEF", yourSeat: 0, phase: "Preflop", startingChips: 1000, smallBlind: 10, bigBlind: 20,
        blindLevel: 1, nextBlindUtc: null, nextSmallBlind: 20, players, board: [], dealerSeat: 0, actorSeat: 1, pot: 30,
        handNumber: 1, toCall: 20, canRaise: true, minimumRaiseTo: 40, maximumRaiseTo: 1000,
        serverTimeUtc: "2026-12-08T10:00:00Z", deadlineUtc: null, potResults: [], ...change
    };
}

const kinds = events => events.map(event => event.kind);

test("the first snapshot, a repeat and an older snapshot stay silent", () => {
    const current = snapshot();
    assert.deepEqual(pokerSoundEvents(null, current), []);
    assert.deepEqual(pokerSoundEvents(current, current), []);
    assert.deepEqual(pokerSoundEvents(current, snapshot({ version: 9 })), []);
    assert.deepEqual(pokerSoundEvents(current, snapshot({ version: 11, code: "XYZXYZ" })), []);
});

test("a new hand deals without treating the posted blinds as bets", () => {
    const before = snapshot({ phase: "Results", handNumber: 1, actorSeat: null });
    const after = snapshot({ version: 11, handNumber: 2, actorSeat: 2 },
        [player(0, { chips: 990, bet: 10 }), player(1, { chips: 980, bet: 20 }), player(2)]);
    assert.deepEqual(kinds(pokerSoundEvents(before, after)), ["deal"]);
});

test("the flop lands three cards, even when it arrives with the call that closed the street", () => {
    const before = snapshot({ actorSeat: 0 }, [player(0, { chips: 990, bet: 10 }), player(1, { chips: 980, bet: 20 }), player(2, { chips: 980, bet: 20 })]);
    const after = snapshot({ version: 11, phase: "Flop", actorSeat: 1, board: [card("Two"), card("Five"), card("King")] },
        [player(0, { chips: 980, lastAction: "Call" }), player(1, { chips: 980 }), player(2, { chips: 980 })]);
    const events = pokerSoundEvents(before, after);
    assert.deepEqual(kinds(events), ["chips", "board"]);
    assert.deepEqual(events[0], { kind: "chips", seat: 0 });
    assert.equal(events[1].count, 3);
});

test("raises, all-ins, checks and folds each make their own sound", () => {
    const flop = { phase: "Flop", board: [card("Two"), card("Five"), card("King")] };
    const start = snapshot({ ...flop, actorSeat: 1 });

    const raise = snapshot({ ...flop, version: 11, actorSeat: 2 }, [player(0), player(1, { chips: 900, bet: 100, lastAction: "Raise" }), player(2)]);
    assert.deepEqual(pokerSoundEvents(start, raise), [{ kind: "chips", seat: 1 }]);

    const allIn = snapshot({ ...flop, version: 11, actorSeat: 2 }, [player(0), player(1, { chips: 0, bet: 1000, lastAction: "All-in" }), player(2)]);
    assert.deepEqual(pokerSoundEvents(start, allIn), [{ kind: "allIn", seat: 1 }]);

    const check = snapshot({ ...flop, version: 11, actorSeat: 2 }, [player(0), player(1, { lastAction: "Check" }), player(2)]);
    assert.deepEqual(pokerSoundEvents(start, check), [{ kind: "check", seat: 1 }]);

    const fold = snapshot({ ...flop, version: 11, actorSeat: 2 }, [player(0), player(1, { folded: true, lastAction: "Fold" }), player(2)]);
    assert.deepEqual(pokerSoundEvents(start, fold), [{ kind: "fold", seat: 1 }]);
});

test("an old check from an earlier street does not knock again when the next card comes", () => {
    const flop = [card("Two"), card("Five"), card("King")];
    const before = snapshot({ phase: "Flop", actorSeat: 2, board: flop }, [player(0), player(1, { lastAction: "Check" }), player(2)]);
    const after = snapshot({ version: 11, phase: "Turn", actorSeat: 1, board: [...flop, card("Ace")] },
        [player(0), player(1, { lastAction: "Check" }), player(2, { lastAction: "Check" })]);
    assert.deepEqual(kinds(pokerSoundEvents(before, after)), ["check", "board"]);
    assert.equal(pokerSoundEvents(before, after)[0].seat, 2);
});

test("becoming the actor chimes once", () => {
    const before = snapshot({ actorSeat: 2 });
    const after = snapshot({ version: 11, actorSeat: 0 }, [player(0), player(1), player(2, { chips: 980, lastAction: "Call" })]);
    assert.deepEqual(kinds(pokerSoundEvents(before, after)), ["chips", "yourTurn"]);
    assert.deepEqual(pokerSoundEvents(after, { ...after, version: 12 }), []);
});

test("the result rakes the pot, with a win sound only for your own pots", () => {
    const before = snapshot({ phase: "River", actorSeat: 1 });
    const won = snapshot({ version: 11, phase: "Results", actorSeat: null, potResults: [{ amount: 60, winnerSeats: [0] }] });
    const lost = snapshot({ version: 11, phase: "Results", actorSeat: null, potResults: [{ amount: 60, winnerSeats: [2] }] });
    assert.deepEqual(kinds(pokerSoundEvents(before, won)), ["win"]);
    assert.deepEqual(kinds(pokerSoundEvents(before, lost)), ["collect"]);
});
