import { test } from "node:test";
import assert from "node:assert/strict";
import { matchDetails, resultLabel, scoreLine, shortDate, uncountedNote, winRate } from "../src/services/stats.ts";

const belote = {
    game: "belote", finishedAt: "2026-12-13T18:00:00Z", hasBots: false, place: 2, scores: [151, 92],
    players: [
        { name: "Иван", team: 0, place: 1, isBot: false, isYou: false },
        { name: "Мария", team: 0, place: 1, isBot: false, isYou: false },
        { name: "Аз", team: 1, place: 2, isBot: false, isYou: true },
        { name: "Петър", team: 1, place: 2, isBot: false, isYou: false }
    ]
};

test("win rate is a whole percent and empty before any counted game", () => {
    assert.equal(winRate({ played: 0, wins: 0 }), null);
    assert.equal(winRate({ played: 3, wins: 2 }), 67);
    assert.equal(winRate({ played: 4, wins: 4 }), 100);
});

test("Belote rows name the partner, the opponents and the score from the player's side", () => {
    assert.equal(resultLabel(belote), "Загуба");
    assert.equal(matchDetails(belote), "с Петър · срещу Иван и Мария");
    assert.equal(scoreLine(belote), "92 : 151");
});

test("poker rows show the finishing place and the field", () => {
    const poker = { ...belote, game: "poker", place: 2, scores: null,
        players: belote.players.map((player, index) => ({ ...player, team: null, place: index + 1 })) };
    assert.equal(resultLabel(poker), "2-ро място");
    assert.equal(resultLabel({ ...poker, place: 1 }), "1-во място");
    assert.equal(matchDetails(poker), "от 4 играчи");
    assert.equal(scoreLine(poker), null);
});

test("dates are short and gain the year only when it differs", () => {
    const now = new Date(2026, 11, 13);
    assert.equal(shortDate(new Date(2026, 11, 3, 12).toISOString(), now), "3 дек");
    assert.equal(shortDate(new Date(2025, 0, 9, 12).toISOString(), now), "9 яну 2025");
});

test("Santase rows name the opponent and put the player's score first", () => {
    const santase = { game: "santase", finishedAt: "2026-12-13T18:00:00Z", hasBots: false, place: 1, scores: [7, 11],
        players: [
            { name: "Аз", team: null, place: 1, isBot: false, isYou: true },
            { name: "Иван", team: null, place: 2, isBot: false, isYou: false }
        ] };
    assert.equal(resultLabel(santase), "Победа");
    assert.equal(matchDetails(santase), "срещу Иван");
    assert.equal(scoreLine(santase), "11 : 7");
    assert.equal(scoreLine({ ...santase, place: 2 }), "7 : 11");
    assert.equal(resultLabel({ ...santase, place: 2, left: true }), "Напусна");
    assert.equal(scoreLine({ ...santase, scores: [3, 5] }), null, "ended by leaving");
    assert.equal(uncountedNote(santase), "");
    assert.equal(uncountedNote({ ...santase, counted: false }), "не се брои");
    assert.equal(uncountedNote({ ...santase, hasBots: true, counted: false }), "с ботове");
});
