import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { isAppleTouch } from "../src/services/install.ts";
import { pushKeyOf, pushTexts, toBase64Url } from "../src/services/push.ts";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

/** Runs public/sw.js with a stand-in for the browser, and returns what it showed and opened. */
function worker() {
    const listeners = {}, shown = [], opened = [];
    vm.runInNewContext(read("../public/sw.js"), { self: {
        addEventListener: (name, listener) => { listeners[name] = listener; },
        registration: { showNotification: (title, options) => { shown.push({ title, ...options }); } },
        clients: { openWindow: url => { opened.push(url); } }
    } });
    return { listeners, shown, opened };
}

test("the service worker shows what the server sent, and something even without it", () => {
    const { listeners, shown } = worker();
    assert.deepEqual(Object.keys(listeners).sort(), ["notificationclick", "push"], "it never handles page loads");
    const data = { title: "Ана", body: "Ново съобщение", url: "/#/friends?chat=1", tag: "t" };
    listeners.push({ data: { json: () => data }, waitUntil: () => {} });
    listeners.push({ data: { json: () => { throw new Error("not JSON"); } }, waitUntil: () => {} });
    assert.equal(shown[0].title, "Ана");
    assert.equal(shown[0].data.url, data.url);
    assert.equal(shown[1].title, "Kartarena");
});

test("a tapped notification opens only this site's pages", () => {
    const { listeners, opened } = worker();
    for (const url of ["/#/belote?room=ABCDEF&join", "/en/#/cups", "/en//evil.example/#/", "https://evil.example/", "//evil.example/#/", "javascript:alert(1)", undefined])
        listeners.notificationclick({ notification: { close: () => {}, data: { url } }, waitUntil: () => {} });
    assert.deepEqual(opened, ["/#/belote?room=ABCDEF&join", "/en/#/cups", "/", "/", "/", "/", "/"]);
});

test("notifications stay hidden until the server has a key", () => {
    assert.equal(pushKeyOf({ accounts: true }), null);
    assert.equal(pushKeyOf({ pushKey: "" }), null);
    assert.equal(pushKeyOf(null), null);
    const key = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
    assert.equal(pushKeyOf({ pushKey: key }), key);
    assert.equal(toBase64Url(new Uint8Array([251, 255, 191]).buffer), "-_-_");
});

test("the switches are the ones the server knows", () => {
    const record = read("../../backend/BelotRuse.Api/Social/PushStore.cs").match(/record PushChoices\(([^)]+)\)/)[1];
    assert.deepEqual(pushTexts.map(item => item.id), [...record.matchAll(/bool (\w+)/g)].map(match => match[1].toLowerCase()));
});

test("iPhones and iPads are told apart from Macs", () => {
    assert.equal(isAppleTouch("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", 5), true);
    assert.equal(isAppleTouch("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5), true);
    assert.equal(isAppleTouch("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0), false);
    assert.equal(isAppleTouch("Mozilla/5.0 (Linux; Android 15)", 5), false);
});
