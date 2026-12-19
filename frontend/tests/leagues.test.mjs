import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { leagueCodeOf, leagueFromHash, leagueLimits, leagueLink, leagueMatchFromHash, seasonName } from "../src/services/leagues.ts";
import { routeFor } from "../src/services/routes.ts";

const rules = readFileSync(new URL("../../backend/BelotRuse.Api/Leagues/League.cs", import.meta.url), "utf8");
const constant = name => Number(rules.match(new RegExp(`const int ${name} = (\\d+);`))[1]);

test("the league limits match the server", () => {
    assert.equal(leagueLimits.maxMembers, constant("MaxMembers"));
    assert.equal(leagueLimits.maxOwned, constant("MaxOwned"));
    assert.equal(leagueLimits.maxJoined, constant("MaxJoined"));
    assert.equal(leagueLimits.nameMin, constant("MinNameLength"));
});

test("a season id names its league; a cup id names none", () => {
    assert.equal(leagueCodeOf("league-ABCDEFGH-2030-01"), "ABCDEFGH");
    assert.equal(leagueCodeOf("belote-2030-01-06"), null);
    assert.equal(leagueCodeOf("league-abc"), null);
    assert.equal(leagueCodeOf(null), null);
});

test("league links open the league; ?league starts a search", () => {
    assert.equal(routeFor("#/leagues?code=ABCDEFGH"), "leagues");
    assert.equal(leagueFromHash("#/leagues?code=abcdefgh"), "ABCDEFGH");
    assert.equal(leagueFromHash("#/leagues?code=ABC"), null);
    assert.equal(leagueMatchFromHash("#/belote?league=ABCDEFGH"), "ABCDEFGH");
    assert.equal(leagueMatchFromHash("#/belote?cup"), null);
    assert.equal(leagueLink("ABCDEFGH", { origin: "https://example.test", pathname: "/" }), "https://example.test/#/leagues?code=ABCDEFGH");
});

test("a season is named by its month in Sofia", () => {
    // 1 January 2030 00:00 in Sofia is 31 December 22:00 UTC.
    assert.equal(seasonName("2029-12-31T22:00:00Z"), "Януари 2030");
});
