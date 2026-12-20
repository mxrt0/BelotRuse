import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { mergeMessages, messageMaxLength, messageRetentionDays, messageTime, receiveMessage, unreadTotal } from "../src/services/messages.ts";

const message = (id, fromId, toId, text = "здрасти") => ({ id, fromId, toId, text, sentUtc: new Date(Date.UTC(2030, 0, 1, 12, id)).toISOString(), read: false });

test("the limits match the server", async () => {
    const source = await readFile(new URL("../../backend/BelotRuse.Api/Social/DirectMessages.cs", import.meta.url), "utf8");
    assert.match(source, new RegExp(`MaxLength = ${messageMaxLength};`));
    assert.match(source, new RegExp(`Retention = TimeSpan.FromDays\\(${messageRetentionDays}\\)`));
    const sql = await readFile(new URL("../../backend/BelotRuse.Api/Accounts/Migrations/013_messages.sql", import.meta.url), "utf8");
    assert.match(sql, new RegExp(`between 1 and ${messageMaxLength}`));
});

test("merging keeps each message once, oldest first", () => {
    const merged = mergeMessages([message(2, "a", "b"), message(1, "b", "a")], [message(3, "a", "b"), message(2, "a", "b")]);
    assert.deepEqual(merged.map(item => item.id), [1, 2, 3]);
});

test("a friend's message is unread unless their conversation is open; your own never is", () => {
    let list = receiveMessage([], message(1, "boris", "me"), "me", null);
    list = receiveMessage(list, message(2, "vera", "me"), "me", null);
    list = receiveMessage(list, message(3, "boris", "me"), "me", null);
    assert.deepEqual(list.map(item => [item.friendId, item.unread]), [["boris", 2], ["vera", 1]]);
    list = receiveMessage(list, message(4, "me", "vera"), "me", null);
    list = receiveMessage(list, message(5, "vera", "me"), "me", "vera");
    assert.deepEqual(list.map(item => [item.friendId, item.unread]), [["vera", 1], ["boris", 2]]);
    assert.equal(unreadTotal(list), 3);
});

test("times read as today, yesterday or a date", () => {
    const now = new Date(2030, 0, 10, 18, 0);
    assert.match(messageTime(new Date(2030, 0, 10, 9, 5).toISOString(), now), /09:05/);
    assert.equal(messageTime(new Date(2030, 0, 9, 23, 0).toISOString(), now), "вчера");
    assert.equal(messageTime(new Date(2030, 0, 2, 8, 0).toISOString(), now), "02.01.");
});
