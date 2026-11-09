import { test } from "node:test";
import assert from "node:assert/strict";
import { CUT_DURATION, FLIGHT_DURATION, planDeal } from "../src/services/dealing.ts";

const seats = ["North", "West", "South", "East"];
const players = count => seats.map(seat => ({ seat, displayName: seat, cardCount: count }));
const counts = count => Object.fromEntries(seats.map(seat => [seat, count]));

test("opening deal follows the dealer in three-card then two-card packets", () => {
    const flights = planDeal(counts(0), players(5), "North");
    assert.equal(flights.length, 20);
    assert.deepEqual(flights.map(flight => flight.seat), [
        ...["West", "South", "East", "North"].flatMap(seat => Array(3).fill(seat)),
        ...["West", "South", "East", "North"].flatMap(seat => Array(2).fill(seat))
    ]);
    for (const seat of seats) assert.deepEqual(flights.filter(f => f.seat === seat).map(f => f.handIndex), [0, 1, 2, 3, 4]);
    // The cut and initial deal must finish before the server's three-second bidding grace ends.
    assert.ok(CUT_DURATION + flights.at(-1).delay + FLIGHT_DURATION + 60 < 3000);
});

test("contract completion deals only the remaining cards without replaying the cut", () => {
    const flights = planDeal(counts(5), players(8), "East");
    assert.equal(flights.length, 12);
    assert.equal(flights[0].delay, 0);
    assert.equal(flights[0].seat, "North");
    for (const seat of seats) assert.deepEqual(flights.filter(f => f.seat === seat).map(f => f.handIndex), [5, 6, 7]);
    assert.deepEqual(planDeal(counts(8), players(8), "East"), []);
});
