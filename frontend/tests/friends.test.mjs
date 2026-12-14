import assert from "node:assert/strict";
import test from "node:test";
import { addCodeFromHash, cleanFriendCode, friendLink, groupFriends, presenceLabel, spacedCode } from "../src/services/friends.ts";
import { tableHash, wantsAutoJoin, watchCode, inviteCode } from "../src/services/invite.ts";
import { routeFor } from "../src/services/routes.ts";

test("friend codes forgive case, spaces and dashes but drop look-alikes", () => {
    assert.equal(cleanFriendCode("abcd-efgh"), "ABCDEFGH");
    assert.equal(cleanFriendCode("ab0o 1ixyz2345"), "ABXYZ234");
    assert.equal(spacedCode("ABCDEFGH"), "ABCD EFGH");
    assert.equal(spacedCode("ABC"), "ABC");
});

test("a shared friend link opens the friends page with the code", () => {
    const link = friendLink("ABCDEFGH", { origin: "https://belot.example", pathname: "/" });
    assert.equal(link, "https://belot.example/#/friends?add=ABCDEFGH");
    const hash = link.slice(link.indexOf("#"));
    assert.equal(routeFor(hash), "friends");
    assert.equal(addCodeFromHash(hash), "ABCDEFGH");
    assert.equal(addCodeFromHash("#/friends?add=SHORT"), null);
    assert.equal(addCodeFromHash("#/friends"), null);
});

test("invites join and the watch button spectates", () => {
    const join = tableHash("poker", "ABC234", "join");
    assert.equal(join, "#/poker?room=ABC234&join");
    assert.equal(inviteCode(join), "ABC234");
    assert.ok(wantsAutoJoin(join));
    assert.equal(routeFor(join), "poker");

    const watch = tableHash("belote", "XYZ789", "watch");
    assert.equal(watchCode(watch), "XYZ789");
    assert.ok(!wantsAutoJoin(watch));
    assert.equal(watchCode("#/belote?room=XYZ789"), null);
});

test("friends are grouped by presence and labelled in Bulgarian", () => {
    const person = (id, name) => ({ id, name, avatar: null, color: null, photo: null, rating: null });
    const friends = [person("a", "Яна"), person("b", "Борис"), person("c", "Ана"), person("d", "Веси")];
    const presence = {
        a: { id: "a", state: "playing", game: "belote", roomCode: "ABC234", started: true },
        b: { id: "b", state: "online", game: null, roomCode: null, started: false },
        d: { id: "d", state: "online", game: null, roomCode: null, started: false }
    };
    const groups = groupFriends(friends, presence);
    assert.deepEqual(groups.playing.map(friend => friend.name), ["Яна"]);
    assert.deepEqual(groups.online.map(friend => friend.name), ["Борис", "Веси"]);
    assert.deepEqual(groups.offline.map(friend => friend.name), ["Ана"]);

    assert.equal(presenceLabel(undefined), "Офлайн");
    assert.equal(presenceLabel(presence.b), "Онлайн");
    assert.equal(presenceLabel(presence.a), "Играе белот");
    assert.equal(presenceLabel({ ...presence.a, game: "poker", started: false }), "Чака на маса за покер");
});
