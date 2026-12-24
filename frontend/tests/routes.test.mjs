import assert from "node:assert/strict";
import test from "node:test";
import { routeFor } from "../src/services/routes.ts";

test("every page has its own hash, and unknown hashes open the home page", () => {
    assert.equal(routeFor(""), "dashboard");
    assert.equal(routeFor("#/"), "dashboard");
    assert.equal(routeFor("#/nowhere"), "dashboard");
    assert.equal(routeFor("#/belote?room=ABC234"), "belote");
    assert.equal(routeFor("#/rules"), "belote/rules");
    assert.equal(routeFor("#/santase?room=ABC234&join"), "santase");
    assert.equal(routeFor("#/santase/rules"), "santase/rules");
    assert.equal(routeFor("#/privacy"), "privacy");
    assert.equal(routeFor("#/terms"), "terms");
    assert.equal(routeFor("#/refunds"), "refunds");
    assert.equal(routeFor("#/cookies"), "cookies");
});
