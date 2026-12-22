import { test } from "node:test";
import assert from "node:assert/strict";
import { joinBlocker, roomTitle, seatsLabel } from "../src/services/publicRooms.ts";

test("an unnamed room is called after its host", () => {
    assert.equal(roomTitle({ name: null, hostName: "Иван" }), "Масата на Иван");
    assert.equal(roomTitle({ name: "Петъчна игра", hostName: "Иван" }), "Петъчна игра");
});

test("seats count everyone at the table and call out the bots", () => {
    assert.equal(seatsLabel({ humans: 2, bots: 0, maxPlayers: 4 }), "2/4");
    assert.equal(seatsLabel({ humans: 2, bots: 1, maxPlayers: 4 }), "3/4 · 1 бот");
    assert.equal(seatsLabel({ humans: 1, bots: 3, maxPlayers: 6 }), "4/6 · 3 бота");
});

test("the join button explains why it is off", () => {
    assert.equal(joinBlocker({ joinable: true, inGame: false }, true), null);
    assert.equal(joinBlocker({ joinable: true, inGame: true }, true), null);
    assert.equal(joinBlocker({ joinable: true, inGame: false }, false), "Въведете име, за да влезете");
    assert.equal(joinBlocker({ joinable: false, inGame: true }, true), "Играта тече");
    assert.equal(joinBlocker({ joinable: false, inGame: false }, true), "Стаята е пълна");
});

test("lobby filters: search by title, host or code, then the chosen chip", async () => {
    const { filterRooms } = await import("../src/services/publicRooms.ts");
    const room = (code, extra) => ({ code, name: null, hostName: "Иван", humans: 1, bots: 0, maxPlayers: 4, inGame: false, joinable: true, ruleSet: null, ...extra });
    const rooms = [
        room("AAAAAA", { name: "Вечерна маса" }),
        room("BBBBBB", { hostName: "Мария", inGame: true, joinable: false, ruleSet: "classic" }),
        room("CCCCCC", { inGame: true, joinable: true, ruleSet: "custom" })
    ];
    const codes = list => list.map(item => item.code);
    assert.deepEqual(codes(filterRooms(rooms, "", "all")), ["AAAAAA", "BBBBBB", "CCCCCC"]);
    assert.deepEqual(codes(filterRooms(rooms, "  вечерна ", "all")), ["AAAAAA"]);
    assert.deepEqual(codes(filterRooms(rooms, "мария", "all")), ["BBBBBB"]);
    assert.deepEqual(codes(filterRooms(rooms, "cccc", "all")), ["CCCCCC"]);
    assert.deepEqual(codes(filterRooms(rooms, "", "open")), ["AAAAAA", "CCCCCC"]);
    assert.deepEqual(codes(filterRooms(rooms, "", "playing")), ["BBBBBB", "CCCCCC"]);
    assert.deepEqual(codes(filterRooms(rooms, "", "ruse")), ["AAAAAA"]);
    assert.deepEqual(codes(filterRooms(rooms, "", "classic")), ["BBBBBB"]);
    assert.deepEqual(codes(filterRooms(rooms, "", "custom")), ["CCCCCC"]);
    assert.deepEqual(codes(filterRooms(rooms, "иван", "playing")), ["CCCCCC"]);
});

test("the join button says whether a free place or a bot's place is taken", async () => {
    const { freeSeats, joinLabel } = await import("../src/services/publicRooms.ts");
    const room = extra => ({ humans: 1, bots: 0, maxPlayers: 4, inGame: false, joinable: true, ...extra });
    assert.equal(freeSeats(room({ bots: 1 })), 2);
    assert.equal(joinLabel(room({})), "Влез в масата");
    assert.equal(joinLabel(room({ bots: 3 })), "Замени бот");
    assert.equal(joinLabel(room({ bots: 3, inGame: true })), "Замени бот");
    assert.equal(joinLabel(room({ humans: 4, joinable: false })), null);
});
