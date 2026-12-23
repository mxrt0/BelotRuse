import { test } from "node:test";
import assert from "node:assert/strict";

test("a failed config request is tried again instead of turning accounts off", async () => {
    let calls = 0;
    const original = globalThis.fetch;
    globalThis.fetch = async url => {
        if (String(url).endsWith("/health")) return { ok: true };
        calls++;
        if (calls === 1) throw new TypeError("Failed to fetch");
        return { ok: true, json: async () => ({ accounts: true }) };
    };
    try {
        const { loadConfig } = await import("../src/services/config.ts");
        assert.deepEqual(await loadConfig(), { accounts: true });
        await loadConfig();
        assert.equal(calls, 2, "a good answer is fetched once");
    } finally { globalThis.fetch = original; }
});
