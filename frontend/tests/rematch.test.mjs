import assert from "node:assert/strict";
import { test } from "node:test";
import { rematchText } from "../src/services/rematch.ts";

test("the rematch count is shown only once someone asks and others have to agree", () => {
    assert.equal(rematchText({ agreed: [], needed: 3 }), "");
    assert.equal(rematchText({ agreed: ["0"], needed: 2 }), "1 от 2 иска реванш");
    assert.equal(rematchText({ agreed: ["0", "2"], needed: 3 }), "2 от 3 искат реванш");
    assert.equal(rematchText({ agreed: ["0"], needed: 1 }), "");
});
