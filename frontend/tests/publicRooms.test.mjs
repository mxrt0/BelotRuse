import { test } from "node:test";
import assert from "node:assert/strict";
import { joinBlocker, roomTitle, seatsLabel } from "../src/services/publicRooms.ts";

test("an unnamed room is called after its host", () => {
    assert.equal(roomTitle({ name: null, hostName: "Иван" }), "Стаята на Иван");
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
