import assert from "node:assert/strict";
import test from "node:test";
import { loadWithReload, reloadFlag } from "../src/services/lazyPage.ts";

function memory() {
    const items = new Map();
    return { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, value), removeItem: key => items.delete(key), items };
}

const chunkError = () => new TypeError("Failed to fetch dynamically imported module: /assets/BeloteApp-abc.js");

test("a loaded page clears the reload note", async () => {
    const storage = memory();
    storage.setItem(reloadFlag, "1");
    let reloads = 0;
    const module = await loadWithReload(async () => ({ default: "page" }), { storage, reload: () => reloads++ });
    assert.equal(module.default, "page");
    assert.equal(reloads, 0);
    assert.equal(storage.getItem(reloadFlag), null);
});

test("a missing chunk reloads the page once", async () => {
    const storage = memory();
    let reloads = 0;
    const pending = loadWithReload(async () => { throw chunkError(); }, { storage, reload: () => reloads++ });
    const settled = await Promise.race([pending.then(() => "settled", () => "failed"), new Promise(resolve => setTimeout(() => resolve("waiting"), 20))]);
    assert.equal(settled, "waiting");
    assert.equal(reloads, 1);
    assert.equal(storage.getItem(reloadFlag), "1");
});

test("a second missing chunk after the reload is an error, not another reload", async () => {
    const storage = memory();
    storage.setItem(reloadFlag, "1");
    let reloads = 0;
    await assert.rejects(loadWithReload(async () => { throw chunkError(); }, { storage, reload: () => reloads++ }), TypeError);
    assert.equal(reloads, 0);
});

test("other errors are passed on without a reload", async () => {
    const storage = memory();
    let reloads = 0;
    await assert.rejects(loadWithReload(async () => { throw new Error("boom"); }, { storage, reload: () => reloads++ }), /boom/);
    assert.equal(reloads, 0);
    assert.equal(storage.getItem(reloadFlag), null);
});
