import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { playerHash, playerIdFromHash, visibilityChoices } from "../src/services/players.ts";
import { routeFor } from "../src/services/routes.ts";

const read = path => readFileSync(new URL(`../../backend/BelotRuse.Api/Accounts/${path}`, import.meta.url), "utf8");

test("the choices are the server's, also in the database", () => {
    const rules = [...read("Profile.cs").matchAll(/public const string (?:Players|Friends|Nobody) = "(\w+)"/g)].map(match => match[1]);
    assert.deepEqual(visibilityChoices.map(choice => choice.id), rules);
    const check = read("Migrations/018_public_profiles.sql").match(/visibility in \(([^)]+)\)/)[1];
    assert.deepEqual(check.replaceAll("'", "").split(", "), rules);
});

test("a player's page has its own address", () => {
    const id = "0b9f6c1e-8a2d-4f3b-9c5e-1d2e3f4a5b6c";
    assert.equal(routeFor(playerHash(id)), "player");
    assert.equal(playerIdFromHash(playerHash(id)), id);
    for (const hash of ["#/player", "#/player?id=", "#/player?id=abc", `#/player?id=${id}/../x`]) assert.equal(playerIdFromHash(hash), null, hash);
});
