import { test } from "node:test";
import assert from "node:assert/strict";
import { addCallout } from "../src/services/callouts.ts";

const call = (id, seat, kind, extra = {}) => ({ id, roomCode: "ROOM", seat, kind, text: kind, ...extra });
const ids = list => list.map(item => item.id);

test("a bid hides the same player's emote and shows on its own", () => {
    const shown = addCallout([call("e", "North", "Reaction", { reaction: "Laugh" })], call("b", "North", "Bid", { contract: "Hearts" }));
    assert.deepEqual(ids(shown), ["b"]);
    for (const kind of ["Pass", "Contra", "Recontra"])
        assert.deepEqual(ids(addCallout([call("q", "North", "Reaction", { reaction: "WellPlayed" })], call("x", "North", kind))), ["x"]);
});

test("other players' emotes stay, and an emote after a bid still shows beside it", () => {
    const shown = addCallout([call("e", "East", "Reaction")], call("b", "North", "Pass"));
    assert.deepEqual(ids(shown), ["e", "b"]);
    assert.deepEqual(ids(addCallout([call("b", "North", "Pass")], call("e", "North", "Reaction"))), ["b", "e"]);
});

test("a call replaces the same player's previous call of its sort; announcements gather", () => {
    assert.deepEqual(ids(addCallout([call("b1", "North", "Bid")], call("b2", "North", "Pass"))), ["b2"]);
    assert.deepEqual(ids(addCallout([call("r1", "North", "Reaction")], call("r2", "North", "Reaction"))), ["r2"]);
    assert.deepEqual(ids(addCallout([call("s", "North", "Sequence")], call("c", "North", "FourOfAKind"))), ["s", "c"]);
    assert.deepEqual(ids(addCallout([call("e", "North", "Reaction")], call("s", "North", "Sequence"))), ["e", "s"],
        "only bids hide an emote");
});
