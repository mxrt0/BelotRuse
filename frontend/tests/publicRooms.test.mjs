import { test } from "node:test";
import assert from "node:assert/strict";
import { roomTitle } from "../src/services/publicRooms.ts";

test("an unnamed room is called after its host", () => {
    assert.equal(roomTitle({ name: null, hostName: "Иван" }), "Масата на Иван");
    assert.equal(roomTitle({ name: "Петъчна игра", hostName: "Иван" }), "Петъчна игра");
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

test("a card shows everyone at the table, then the open places", async () => {
    const { filterRooms, seatsOf } = await import("../src/services/publicRooms.ts");
    const room = { code: "AAAAAA", name: "Маса", hostName: "Иван", humans: 2, bots: 1, maxPlayers: 4, inGame: false, joinable: true,
        players: [{ name: "Иван", isHost: true, isBot: false }, { name: "Мария", isHost: false, isBot: false }, { name: "Бот Х", isHost: false, isBot: true }] };
    assert.deepEqual(seatsOf(room).map(seat => seat?.name ?? null), ["Иван", "Мария", "Бот Х", null]);
    assert.deepEqual(seatsOf({ ...room, players: undefined }).map(seat => seat?.name ?? null), ["Иван", "Играч", "Бот", null], "an older server");
    assert.equal(filterRooms([room], "мари", "all").length, 1, "found by any player's name");
    assert.equal(filterRooms([room], "бот", "all").length, 0);
});

test("sorting by fullness puts tables closest to starting first and full ones last", async () => {
    const { sortRooms } = await import("../src/services/publicRooms.ts");
    const room = (code, humans, joinable = true) => ({ code, name: null, hostName: "Иван", humans, bots: 0, maxPlayers: 4, inGame: false, joinable });
    const rooms = [room("AAAAAA", 1), room("BBBBBB", 4, false), room("CCCCCC", 3)];
    assert.deepEqual(sortRooms(rooms, "fullest").map(item => item.code), ["CCCCCC", "AAAAAA", "BBBBBB"]);
    assert.deepEqual(sortRooms(rooms, "newest"), rooms);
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
