import assert from "node:assert/strict";
import test from "node:test";
import { waitUntilAwake } from "../src/services/wakeup.ts";

const instant = () => Promise.resolve();
const never = () => new Promise(() => {});

test("an awake server is used at once, without the waking screen", async () => {
    let waking = 0;
    const woken = await waitUntilAwake(() => Promise.resolve(true), () => waking++, { wait: never });
    assert.equal(woken, false);
    assert.equal(waking, 0);
});

test("a sleeping server shows the waking screen and is probed until it answers", async () => {
    const answers = [false, false, true];
    let probes = 0, waking = 0;
    const woken = await waitUntilAwake(() => Promise.resolve(answers[probes++]), () => waking++, { wait: instant });
    assert.equal(woken, true);
    assert.equal(waking, 1);
    assert.equal(probes, 3);
});

test("a slow first answer counts as waking even when it succeeds", async () => {
    let release;
    const slow = new Promise(resolve => { release = resolve; });
    let waking = 0;
    const done = waitUntilAwake(() => slow, () => { waking++; release(true); }, { wait: instant });
    assert.equal(await done, true);
    assert.equal(waking, 1);
});
