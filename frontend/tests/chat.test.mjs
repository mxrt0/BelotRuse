import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { chatLogSize, chatMaxLength, groupChat, mergeChat, seatNotices } from "../src/services/chat.ts";

const at = minutes => new Date(Date.UTC(2030, 0, 1, 12, minutes)).toISOString();
const message = (id, seat, minutes, text = "здрасти") => ({ id, seat, name: seat === "North" ? "Ана" : "Борис", text, sentUtc: at(minutes) });

test("the limits match the server", async () => {
    const source = await readFile(new URL("../../backend/BelotRuse.Api/Rooms/TableChat.cs", import.meta.url), "utf8");
    assert.match(source, new RegExp(`MaxLength = ${chatMaxLength};`));
    assert.match(source, new RegExp(`LogSize = ${chatLogSize};`));
});

test("a sender's messages run together, and the time shows only after a five-minute gap", () => {
    const items = groupChat([message(1, "North", 0), message(2, "North", 1), message(3, "South", 2), message(4, "South", 9)], [], "South");
    assert.deepEqual(items.map(item => [item.seat, item.messages.length, item.time !== null, item.mine]),
        [["North", 2, true, false], ["South", 1, false, true], ["South", 1, true, true]]);
});

test("notices sit between messages by time and break a run", () => {
    const notice = { kind: "notice", key: "n1", text: "Ана седна на масата.", at: Date.parse(at(1)) };
    const items = groupChat([message(1, "North", 0), message(2, "North", 2)], [notice], null);
    assert.deepEqual(items.map(item => item.kind), ["run", "notice", "run"]);
});

test("merging keeps each message once, in order, and only the newest fifty", () => {
    const first = Array.from({ length: 49 }, (_, i) => message(i + 1, "North", 0));
    const merged = mergeChat(first, [message(49, "North", 0, "again"), message(51, "South", 1), message(50, "South", 1)]);
    assert.equal(merged.length, 50);
    assert.deepEqual(merged.slice(-3).map(item => item.id), [49, 50, 51]);
    assert.equal(merged[0].id, 2);
});

test("seat changes become short lines", () => {
    const before = [{ seat: "North", name: "Ана", isBot: false }, { seat: "East", name: null, isBot: false }, { seat: "West", name: "Иво", isBot: false }];
    const after = [{ seat: "North", name: "Бот Ана", isBot: true }, { seat: "East", name: "Борис", isBot: false }, { seat: "West", name: null, isBot: false }];
    assert.deepEqual(seatNotices(before, after), ["Ана напусна. Бот зае мястото.", "Борис седна на масата.", "Иво напусна масата."]);
    assert.deepEqual(seatNotices(after, after), []);
});
