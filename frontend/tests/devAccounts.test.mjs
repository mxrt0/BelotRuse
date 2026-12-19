import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { devNameMax, devToken, parseAccountConfig, wantsDevAccounts } from "../src/services/accountText.ts";

test("a test-account token is dev. plus the trimmed name in base64url, as the server reads it", () => {
    assert.equal(devToken(" Ана "), "dev." + Buffer.from("Ана", "utf8").toString("base64url"));
    assert.match(devToken("Ivan Петров?>"), /^dev\.[A-Za-z0-9_-]+$/);
});

test("test accounts come only from the config flag, and never as real accounts", () => {
    const config = { accounts: false, supabaseUrl: null, publishableKey: null, devAccounts: true };
    assert.equal(wantsDevAccounts(config), true);
    assert.equal(parseAccountConfig(config), null);
    assert.equal(wantsDevAccounts({ accounts: false }), false);
    assert.equal(wantsDevAccounts(null), false);
});

test("the name limit matches the server", () => {
    const csharp = readFileSync(new URL("../../backend/BelotRuse.Api/Accounts/DevAccounts.cs", import.meta.url), "utf8");
    assert.equal(Number(csharp.match(/MaxName = (\d+);/)[1]), devNameMax);
});
