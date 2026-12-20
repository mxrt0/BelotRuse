import test from "node:test";
import assert from "node:assert/strict";
import { findRoom, loadPublicTables } from "../src/services/roomLookup.ts";
import { wantsCreate, withoutCreate } from "../src/services/invite.ts";
import { createHash, createLabels, siteNav } from "../src/services/siteNav.ts";

const answer = (status, body) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test("a code lookup names the game, or says why there is none", async () => {
    assert.deepEqual(await findRoom("ABC234", answer(200, { game: "santase" })), { game: "santase", error: null });
    assert.match((await findRoom("ABC234", answer(404))).error, /Няма маса/);
    assert.match((await findRoom("ABC234", answer(429))).error, /Изчакайте/);
    assert.equal((await findRoom("ABC234", answer(200, { game: "chess" }))).game, null);
    assert.match((await findRoom("ABC234", async () => { throw new Error("offline"); })).error, /връзка/);
});

test("the public tables list fills missing games and fails softly", async () => {
    assert.deepEqual(await loadPublicTables(answer(200, { belote: [{ code: "ABC234" }] })),
        { belote: [{ code: "ABC234" }], poker: [], santase: [] });
    assert.equal(await loadPublicTables(answer(503)), null);
});

test("a create link runs once and keeps the other parameters", () => {
    assert.equal(createHash("poker"), "#/poker?create");
    assert.ok(wantsCreate("#/poker?create"));
    assert.ok(!wantsCreate("#/poker"));
    assert.equal(withoutCreate("#/poker?create"), "#/poker");
    assert.equal(withoutCreate("#/belote?room=ABC234&create"), "#/belote?room=ABC234");
});

test("every game has its own create label and a topbar section", () => {
    for (const game of ["belote", "poker", "santase"]) {
        assert.ok(createLabels[game].startsWith("Създай"));
        assert.ok(siteNav.some(item => item.id === game && item.hash === `#/${game}`));
    }
    assert.equal(new Set(Object.values(createLabels)).size, 3);
});
