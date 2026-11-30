import { test } from "node:test";
import assert from "node:assert/strict";
import { hashRoute, inviteCode, inviteLink } from "../src/services/invite.ts";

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

test("invite links point at the Belote route on the current site", () => {
    assert.equal(inviteLink("AX7GPM", { origin: "https://belot.example", pathname: "/" }),
        "https://belot.example/#/belote?room=AX7GPM");
});
