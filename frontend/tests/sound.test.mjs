import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { bidSoundFile } from "../src/services/sound.ts";

test("every bid action and contract has a recorded voice clip", () => {
    const files = [
        ...["Clubs", "Diamonds", "Hearts", "Spades", "NoTrump", "AllTrump"].map(contract => bidSoundFile("Bid", contract)),
        bidSoundFile("Pass"), bidSoundFile("Contra"), bidSoundFile("Recontra")
    ];
    assert.equal(new Set(files).size, 9);
    for (const file of files) {
        assert.ok(file, "missing clip");
        assert.ok(existsSync(new URL(`../public${file}`, import.meta.url)), `${file} is not in public/`);
    }
});

test("a bid without a known contract stays silent", () => {
    assert.equal(bidSoundFile("Bid"), undefined);
    assert.equal(bidSoundFile("Bid", "Trumps"), undefined);
});
