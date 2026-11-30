import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSettings } from "../src/services/settings.ts";

test("table settings default to sound and vibration on, descending sort", () => {
    assert.deepEqual(parseSettings(null), { sound: true, vibration: true, ascending: false });
});

test("stored settings keep valid choices and ignore bad values", () => {
    assert.deepEqual(parseSettings('{"sound":false,"vibration":"no","ascending":true,"extra":1}'),
        { sound: false, vibration: true, ascending: true });
    assert.deepEqual(parseSettings("not json"), { sound: true, vibration: true, ascending: false });
    assert.deepEqual(parseSettings("[]").sound, true);
});
