import { test } from "node:test";
import assert from "node:assert/strict";
import { handLayout } from "../src/services/handLayout.ts";

test("one and two remaining cards stay together at the center", () => {
    assert.deepEqual(handLayout(0, 1), { angle: 0, position: 0, maxSpan: 0 });
    assert.equal(handLayout(1, 2).maxSpan, 30);
});

test("a full hand spreads symmetrically across its available width", () => {
    const first = handLayout(0, 8);
    const last = handLayout(7, 8);
    assert.equal(first.angle, -last.angle);
    assert.equal(first.position, -0.5);
    assert.equal(last.position, 0.5);
    assert.equal(last.maxSpan, 238);
});
