import assert from "node:assert/strict";
import test from "node:test";
import { secondsUntilBots } from "../src/services/quickMatch.ts";
import { wantsQuickMatch } from "../src/services/invite.ts";

const status = { waiting: 2, botsAtUtc: "2030-01-01T00:00:20Z", serverTimeUtc: "2030-01-01T00:00:05Z" };

test("the bot countdown runs on the local clock, whatever the server's clock says", () => {
    assert.equal(secondsUntilBots(status, 1000, 1000), 15);
    assert.equal(secondsUntilBots(status, 1000, 5400), 11);
    assert.equal(secondsUntilBots(status, 1000, 16000), 0);
    assert.equal(secondsUntilBots(status, 1000, 60000), 0);
});

test("only a quick flag in the hash asks for a quick match", () => {
    assert.equal(wantsQuickMatch("#/belote?quick"), true);
    assert.equal(wantsQuickMatch("#/belote?room=ABC234&quick=1"), true);
    assert.equal(wantsQuickMatch("#/belote"), false);
    assert.equal(wantsQuickMatch("#/belote?room=ABC234"), false);
});
