import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSettings } from "../src/services/settings.ts";

test("table settings default to sound and vibration on, descending sort", () => {
    assert.deepEqual(parseSettings(null), { sound: true, vibration: true, ascending: false, avatar: null, color: null, felt: "green", cardBack: "blue" });
});

test("stored settings keep valid choices and ignore bad values", () => {
    assert.deepEqual(parseSettings('{"sound":false,"vibration":"no","ascending":true,"extra":1}'),
        { sound: false, vibration: true, ascending: true, avatar: null, color: null, felt: "green", cardBack: "blue" });
    assert.deepEqual(parseSettings("not json"), { sound: true, vibration: true, ascending: false, avatar: null, color: null, felt: "green", cardBack: "blue" });
    assert.deepEqual(parseSettings("[]").sound, true);
});

test("a chosen look is kept only when it is on the fixed lists", () => {
    assert.deepEqual(parseSettings('{"avatar":"owl","color":"teal"}').avatar, "owl");
    assert.deepEqual(parseSettings('{"avatar":"owl","color":"teal"}').color, "teal");
    const tampered = parseSettings('{"avatar":"robot","color":"#ff0000"}');
    assert.equal(tampered.avatar, null);
    assert.equal(tampered.color, null);
});

test("table themes keep known ids and fall back to the classic table", () => {
    const chosen = parseSettings('{"felt":"burgundy","cardBack":"gold"}');
    assert.equal(chosen.felt, "burgundy");
    assert.equal(chosen.cardBack, "gold");
    const unknown = parseSettings('{"felt":"neon","cardBack":42}');
    assert.equal(unknown.felt, "green");
    assert.equal(unknown.cardBack, "blue");
});
