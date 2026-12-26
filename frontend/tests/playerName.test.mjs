import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanName, nameChangeDate, nameChangeDays, nameLength, nameLimit, nameMin } from "../src/services/playerName.ts";

test("the name limits and their message are the server's", () => {
    const rules = readFileSync(new URL("../../backend/BelotRuse.Api/Accounts/NameRules.cs", import.meta.url), "utf8");
    const number = name => Number(rules.match(new RegExp(`const int ${name} = (\\d+);`))[1]);
    assert.deepEqual([nameMin, nameLimit, nameChangeDays], [number("Min"), number("Max"), number("ChangeDays")]);
    assert.equal(nameLength, rules.match(/WrongLength = "([^"]+)"/)[1]);
});

test("spaces around a name go and those inside become one", () => {
    assert.equal(cleanName("  Иван   Петров "), "Иван Петров");
    assert.equal(cleanName("   "), "");
});

test("the next change is a date in Sofia", () => {
    assert.equal(nameChangeDate("2030-01-24T23:30:00Z"), "25 януари");
});
