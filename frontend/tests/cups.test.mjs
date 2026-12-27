import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cupDateLabel, cupHoursLabel, cupHref, cupPoints, cupPrizeDays, cupStartLabel, countdown, clockOffset, ordinal, shareText } from "../src/services/cups.ts";
import { wantsCupMatch, wantsQuickMatch } from "../src/services/invite.ts";
import { routeFor } from "../src/services/routes.ts";

const cSharp = readFileSync(new URL("../../backend/BelotRuse.Api/Cups/CupSchedule.cs", import.meta.url), "utf8");

test("cup points and prize days match the server", () => {
    assert.equal(Number(cSharp.match(/const int Win = (\d+);/)[1]), cupPoints.win);
    assert.equal(Number(cSharp.match(/const int StreakWin = (\d+);/)[1]), cupPoints.streakWin);
    const prizes = cSharp.match(/1 => (\d+), 2 or 3 => (\d+)/);
    assert.deepEqual([Number(prizes[1]), Number(prizes[2]), Number(prizes[2])], [...cupPrizeDays]);
});

test("countdowns show days, hours or minutes and seconds", () => {
    const now = Date.UTC(2030, 0, 6, 12);
    assert.equal(countdown(now + (2 * 86_400 + 4 * 3600 + 59) * 1000, now), "2 д 4 ч");
    assert.equal(countdown(now + (3 * 3600 + 5 * 60) * 1000, now), "3 ч 05 мин");
    assert.equal(countdown(now + (12 * 60 + 9) * 1000, now), "12:09");
    assert.equal(countdown(now, now), "");
    assert.equal(countdown(now - 1000, now), "");
    assert.equal(clockOffset("2030-01-06T12:00:05Z", now), 5000);
});

test("cup times are shown in Bulgarian time", () => {
    const winter = { id: "belote-2030-01-06", startsAt: "2030-01-06T18:00:00Z", endsAt: "2030-01-06T19:30:00Z" };
    assert.equal(cupStartLabel(winter), "неделя, 20:00");
    assert.equal(cupHoursLabel(winter), "20:00–21:30");
    assert.equal(cupDateLabel(winter.startsAt), "6 януари 2030");
    const summer = { id: "belote-2030-06-30", startsAt: "2030-06-30T17:00:00Z", endsAt: "2030-06-30T18:30:00Z" };
    assert.equal(cupStartLabel(summer), "неделя, 20:00");
});

test("places are written as Bulgarian ordinals", () => {
    assert.deepEqual([1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 14, 20, 21, 22, 23, 101].map(ordinal),
        ["1-ви", "2-ри", "3-ти", "4-ти", "5-и", "7-ми", "8-ми", "10-и", "11-и", "12-и", "14-и", "20-и", "21-ви", "22-ри", "23-ти", "101-ви"]);
});

test("a shared result names the place, the cup and the site", () => {
    assert.equal(shareText("belote", { place: 1, points: 14 }, "Карти"),
        "1-во място в неделния турнир по белот на Карти с 14 точки. Ела в следващия!");
    assert.match(shareText("santase", { place: 9, points: 4 }, "Карти"), /^9\. място в съботния турнир по сантасе/);
});

test("the cups page has a route and each game a cup link", () => {
    assert.equal(routeFor("#/cups"), "cups");
    assert.equal(cupHref("santase"), "#/santase?cup");
    assert.equal(wantsCupMatch("#/belote?cup"), true);
    assert.equal(wantsCupMatch("#/belote?quick"), false);
    assert.equal(wantsQuickMatch("#/belote?cup"), false);
    assert.equal(wantsCupMatch("#/belote"), false);
});
