import { test } from "node:test";
import assert from "node:assert/strict";
import { handLayout } from "../src/services/handLayout.ts";

test("one and two remaining cards stay together at the center", () => {
    assert.deepEqual(handLayout(0, 1), { angle: 0, offset: 0 });
    assert.equal(handLayout(1, 2).offset - handLayout(0, 2).offset, 30);
});

test("a full hand stays symmetric and within the phone fan width", () => {
    const first = handLayout(0, 8);
    const last = handLayout(7, 8);
    assert.equal(first.angle, -last.angle);
    assert.equal(first.offset, -last.offset);
    assert.equal(last.offset - first.offset, 128);
});
