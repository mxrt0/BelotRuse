import test from "node:test";
import assert from "node:assert/strict";
import { achievements } from "../src/services/achievements.ts";

const stats = (belote, poker, santase) => ({ belote, poker, santase, recent: [] });
const find = (list, id) => list.find(item => item.id === id);

test("a new player has every goal at zero", () => {
    assert.ok(achievements(stats({ played: 0, wins: 0 }, { played: 0, wins: 0 }), 0).every(item => item.value === 0 && item.goal > 0));
});

test("goals count wins and games from the real stats and stop at the target", () => {
    const list = achievements(stats({ played: 60, wins: 30 }, { played: 10, wins: 4 }, { played: 5, wins: 2 }), 3);
    assert.deepEqual([find(list, "first-win").value, find(list, "belote").value, find(list, "poker").value, find(list, "santase").value], [1, 25, 4, 2]);
    assert.equal(find(list, "regular").value, 75);
    assert.equal(find(list, "cup").value, 1);
});
