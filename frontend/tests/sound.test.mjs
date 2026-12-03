import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { announcementSoundFile, bidSoundFile, createVoiceQueue } from "../src/services/sound.ts";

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

test("declarations speak терца, 50, 100, каре and белот from bundled clips", () => {
    assert.equal(announcementSoundFile("Sequence", 3), "/sounds/tierce.mp3");
    assert.equal(announcementSoundFile("Sequence", 4), "/sounds/fifty.mp3");
    assert.equal(announcementSoundFile("Sequence", 5), "/sounds/hundred.mp3");
    assert.equal(announcementSoundFile("Sequence", 8), "/sounds/hundred.mp3");
    assert.equal(announcementSoundFile("FourOfAKind"), "/sounds/carre.mp3");
    assert.equal(announcementSoundFile("Belote"), "/sounds/belote.mp3");
    assert.equal(announcementSoundFile("Sequence", 2), undefined);
    assert.equal(announcementSoundFile("Sequence"), undefined);
    for (const file of ["tierce", "fifty", "hundred", "carre", "belote"])
        assert.ok(existsSync(new URL(`../public/sounds/${file}.mp3`, import.meta.url)), `${file}.mp3 is not in public/`);
});

test("the voice queue plays clips one at a time, in order", async () => {
    const log = [];
    let playing = 0;
    const queue = createVoiceQueue(async file => {
        playing++;
        assert.equal(playing, 1, "clips must not overlap");
        log.push(`start ${file}`);
        await new Promise(resolve => setTimeout(resolve, 15));
        log.push(`end ${file}`);
        playing--;
    }, 5);
    queue.enqueue("tierce");
    queue.enqueue("belote");
    queue.enqueue("pass");
    await new Promise(resolve => setTimeout(resolve, 150));
    assert.deepEqual(log, ["start tierce", "end tierce", "start belote", "end belote", "start pass", "end pass"]);
    assert.equal(queue.pending, 0);
});

test("a failed clip does not stall the queue, and a long backlog keeps only the newest", async () => {
    const played = [];
    let release;
    const queue = createVoiceQueue(async file => {
        played.push(file);
        if (file === "first") await new Promise(resolve => { release = resolve; });
        if (file === "broken") throw new Error("decode failed");
    }, 0, 3);
    queue.enqueue("first");
    for (const file of ["a", "b", "broken", "c"]) queue.enqueue(file);
    release();
    await new Promise(resolve => setTimeout(resolve, 50));
    assert.deepEqual(played, ["first", "b", "broken", "c"]);
});
