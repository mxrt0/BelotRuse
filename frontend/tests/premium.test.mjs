import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tableEmojis, quickChats } from "../src/services/callouts.ts";
import { allowedTheme, cardBacks, felts, isPremiumTheme } from "../src/services/theme.ts";
import { displayPrice, historyLength, listPrices, premiumDate, priceIdFor, yearlySaving } from "../src/services/premium.ts";
import { routeFor } from "../src/services/routes.ts";

const reactions = readFileSync(new URL("../../backend/BelotRuse.Api/Rooms/TableReactions.cs", import.meta.url), "utf8");
const endpoints = readFileSync(new URL("../../backend/BelotRuse.Api/Accounts/AccountEndpoints.cs", import.meta.url), "utf8");

test("the premium emoji pack matches the server's premium list, and every reaction is allowed", () => {
    const premiumSet = reactions.match(/Premium = new HashSet<string>\(StringComparer\.Ordinal\) \{([^}]*)\}/);
    const allowed = reactions.match(/Allowed = new HashSet<string>\(StringComparer\.Ordinal\)\s*\{([^}]*)\}/);
    const ids = text => [...text.matchAll(/"([A-Za-z]+)"/g)].map(match => match[1]);
    assert.deepEqual(tableEmojis.filter(emoji => "premium" in emoji).map(emoji => emoji.id).sort(), ids(premiumSet[1]).sort());
    assert.deepEqual([...tableEmojis, ...quickChats].map(item => item.id).sort(), ids(allowed[1]).sort());
});

test("the history lengths match the server", () => {
    assert.equal(Number(endpoints.match(/const int RecentMatches = (\d+);/)[1]), historyLength.free);
    assert.equal(Number(endpoints.match(/const int PremiumRecentMatches = (\d+);/)[1]), historyLength.premium);
});

test("premium themes fall back to the defaults without premium", () => {
    assert.equal(isPremiumTheme("mahogany"), true);
    assert.equal(isPremiumTheme("onyx"), true);
    assert.equal(isPremiumTheme("green"), false);
    assert.deepEqual(allowedTheme("midnight", "royal", false), { felt: "green", cardBack: "blue" });
    assert.deepEqual(allowedTheme("midnight", "royal", true), { felt: "midnight", cardBack: "royal" });
    assert.deepEqual(allowedTheme("navy", "red", false), { felt: "navy", cardBack: "red" });
    assert.ok(felts.filter(felt => !isPremiumTheme(felt.id)).length >= 4 && cardBacks.filter(back => !isPremiumTheme(back.id)).length >= 4,
        "the free themes stay");
});

test("the public prices match the ones the setup guide puts in Paddle", () => {
    const guide = readFileSync(new URL("../../docs/deployment.md", import.meta.url), "utf8");
    const price = text => text.match(/€([\d.]+)/)[1].replace(".", ",") + " €";
    assert.equal(price(guide.match(/monthly \(€[\d.]+\)/)[0]), listPrices.monthly);
    assert.equal(price(guide.match(/yearly\s+\(€[\d.]+\)/)[0]), listPrices.yearly);
});

test("the premium page has a route and picks the plan's price", () => {
    assert.equal(routeFor("#/premium"), "premium");
    const billing = { monthlyPriceId: "pri_m", yearlyPriceId: "pri_y" };
    assert.equal(priceIdFor(billing, "monthly"), "pri_m");
    assert.equal(priceIdFor(billing, "yearly"), "pri_y");
    assert.equal(premiumDate("2030-01-06T12:00:00Z"), "6 януари 2030");
});

test("the yearly saving comes from the prices, and euros are written the Bulgarian way", () => {
    assert.equal(yearlySaving(), 44);
    assert.equal(yearlySaving({ monthly: "10,00 €", yearly: "120,00 €" }), 0);
    assert.equal(displayPrice("€2.99"), listPrices.monthly);
    assert.equal(displayPrice("$3.49"), "$3.49");
});
