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

test("an account's saved settings apply over the browser's, ignoring bad or missing values", async () => {
    const { mergeSettings, isBlankRemote, toSavedSettings } = await import("../src/services/settings.ts");
    const local = { sound: true, vibration: true, ascending: false, avatar: "fox", color: null, felt: "green", cardBack: "blue" };
    assert.equal(isBlankRemote({}), true);
    assert.equal(isBlankRemote(null), true);
    assert.deepEqual(mergeSettings(local, {}), local);
    assert.deepEqual(mergeSettings(local, { sound: false, avatar: "owl", color: "teal", felt: "nope", cardBack: null, extra: 1 }),
        { ...local, sound: false, avatar: "owl", color: "teal" });
    assert.deepEqual(mergeSettings(local, { ascending: "yes", avatar: "robot" }), local);
    assert.deepEqual(toSavedSettings(local), { sound: true, vibration: true, ascending: false, avatar: "fox", felt: "green", cardBack: "blue" });
});

test("account config and errors are read safely", async () => {
    const { parseAccountConfig, authErrorText, validEmail } = await import("../src/services/accountText.ts");
    assert.equal(parseAccountConfig({ accounts: false, supabaseUrl: null, publishableKey: null }), null);
    assert.equal(parseAccountConfig({ accounts: true, supabaseUrl: "http://x.supabase.co", publishableKey: "k" }), null);
    assert.equal(parseAccountConfig({ accounts: true, supabaseUrl: "https://x.supabase.co", publishableKey: "" }), null);
    assert.equal(parseAccountConfig("<!doctype html>"), null);
    assert.deepEqual(parseAccountConfig({ accounts: true, supabaseUrl: "https://x.supabase.co", publishableKey: "k" }),
        { supabaseUrl: "https://x.supabase.co", publishableKey: "k" });
    assert.equal(authErrorText({ code: "invalid_credentials" }), "Грешен имейл или парола.");
    assert.match(authErrorText({ code: "user_already_exists" }), /Вече има профил/);
    assert.match(authErrorText({ name: "AuthRetryableFetchError" }), /Няма връзка/);
    assert.match(authErrorText({ code: "something_new" }), /Нещо се обърка/);
    assert.equal(validEmail(" a@b.bg "), true);
    assert.equal(validEmail("a@b"), false);
});

test("profile photos are cut from the centre of the picture", async () => {
    const { squareCrop } = await import("../src/services/photo.ts");
    assert.deepEqual(squareCrop(400, 300), { x: 50, y: 0, size: 300 });
    assert.deepEqual(squareCrop(300, 500), { x: 0, y: 100, size: 300 });
    assert.deepEqual(squareCrop(256, 256), { x: 0, y: 0, size: 256 });
});

test("only server-built photo addresses become image sources", async () => {
    const { photoSource } = await import("../src/services/apiBase.ts");
    assert.equal(photoSource("/api/avatars/abc?v=1"), "/api/avatars/abc?v=1");
    assert.equal(photoSource("https://evil.example/x.png"), undefined);
    assert.equal(photoSource("javascript:alert(1)"), undefined);
    assert.equal(photoSource(null), undefined);
});
