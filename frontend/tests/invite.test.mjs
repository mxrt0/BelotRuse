import { test } from "node:test";
import assert from "node:assert/strict";
import { hashRoute, inviteCode } from "../src/services/invite.ts";
import { tableLink } from "../src/services/tableLink.ts";

test("invite hashes keep their route and expose the room code", () => {
    assert.equal(hashRoute("#/belote?room=AX7GPM"), "#/belote");
    assert.equal(hashRoute("#/poker"), "#/poker");
    assert.equal(inviteCode("#/belote?room=ax7gpm"), "AX7GPM");
});

test("missing or malformed room codes are ignored", () => {
    assert.equal(inviteCode("#/belote"), null);
    assert.equal(inviteCode("#/belote?room="), null);
    assert.equal(inviteCode("#/belote?room=ABC"), null);
    assert.equal(inviteCode("#/belote?room=AB0O1I"), null);
    assert.equal(inviteCode("#/belote?room=<script>"), null);
});

test("a link says what the game page should do at once", () => {
    assert.deepEqual(tableLink("#/belote?room=AX7GPM&join"), { mode: "join", code: "AX7GPM" });
    assert.deepEqual(tableLink("#/poker?watch=AX7GPM"), { mode: "watch", code: "AX7GPM" });
    assert.deepEqual(tableLink("#/santase?cup"), { mode: "cup" });
    assert.deepEqual(tableLink("#/belote?quick"), { mode: "quick" });
    assert.equal(tableLink("#/belote?league=ABCDEFGH").mode, "league");
    assert.equal(tableLink("#/belote?room=AX7GPM"), null, "a shared link only fills in the code");
    assert.equal(tableLink("#/belote?room=bad&join"), null);
    assert.equal(tableLink("#/belote"), null);
});
