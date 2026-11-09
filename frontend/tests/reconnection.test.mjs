import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { clearSession, loadSession, saveSession } from "../src/services/session.ts";
import { isSessionRejected, retryDelay } from "../src/services/connection.ts";

let stored;
beforeEach(() => {
    stored = new Map();
    Object.defineProperty(globalThis, "sessionStorage", {
        configurable: true,
        value: {
            getItem: key => stored.get(key) ?? null,
            setItem: (key, value) => stored.set(key, value),
            removeItem: key => stored.delete(key)
        }
    });
    clearSession();
});

test("session credentials survive a reload and legacy sessions migrate", () => {
    const session = { roomCode: "ABC123", reconnectToken: "private-token" };
    stored.set("belotroom_session", JSON.stringify(session));
    assert.deepEqual(loadSession(), session);
    assert.equal(stored.has("belotroom_session"), false);
    assert.deepEqual(JSON.parse(stored.get("belotruse_session")), session);
});

test("malformed or empty saved credentials cannot be restored", () => {
    for (const value of ["{", "null", '{"roomCode":42}', '{"roomCode":"","reconnectToken":""}']) {
        stored.set("belotruse_session", value);
        assert.equal(loadSession(), null);
    }
});

test("blocked storage preserves in-tab reconnection and permits leaving", () => {
    Object.defineProperty(globalThis, "sessionStorage", {
        configurable: true,
        get() { throw new Error("Storage blocked"); }
    });
    const session = { roomCode: "ABC123", reconnectToken: "private-token" };
    saveSession(session);
    assert.deepEqual(loadSession(), session);
    clearSession();
    assert.equal(loadSession(), null);
});

test("network errors and unrelated hub failures must retain session credentials", () => {
    for (const message of ["Connection closed.", "Failed to fetch", "Room not found.",
        "HubException: Temporary server failure."]) {
        assert.equal(isSessionRejected(new Error(message)), false);
    }
});

test("only definitive server rejections expire a saved session", () => {
    for (const message of ["Room not found.", "Invalid reconnect credentials.",
        "Room code and reconnect token are required."]) {
        assert.equal(isSessionRejected(new Error(`HubException: ${message}`)), true);
    }
});

test("reconnection backoff stays bounded without ending retries", () => {
    assert.deepEqual([0, 1, 2, 3, 4, 5, 100].map(retryDelay), [1000, 2000, 4000, 8000, 16000, 30000, 30000]);
});
