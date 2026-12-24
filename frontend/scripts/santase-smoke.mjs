import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { HubConnectionBuilder, LogLevel } from "@microsoft/signalr";

const base = (process.env.SMOKE_BASE_URL ?? "http://127.0.0.1:8080").replace(/\/$/, "");
const connections = [];
async function client() {
    const hub = new HubConnectionBuilder().withUrl(`${base}/hubs/santase`).configureLogging(LogLevel.Error).build();
    connections.push(hub);
    await hub.start();
    return hub;
}

// Plays the first legal card for whoever is on turn.
async function playOne(hubs) {
    for (const hub of hubs) {
        const view = await hub.invoke("SyncRoom");
        const card = view.deal?.legal?.plays[0];
        if (view.phase === "Playing" && card) {
            await hub.invoke("Act", "Play", card.suit, card.rank);
            return true;
        }
    }
    return false;
}

try {
    // Two people at a private table that the host then lists.
    const host = await client();
    const session = await host.invoke("CreateRoom", "Santase host");
    const code = session.snapshot.code;
    assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/);
    const visitor = await client();
    const listed = async () => (await visitor.invoke("ListPublicRooms")).find(room => room.code === code);
    assert.equal(await listed(), undefined);
    await host.invoke("SetListing", true, "Smoke 66");
    assert.deepEqual(await listed(), {
        code, name: "Smoke 66", hostName: "Santase host", humans: 1, bots: 0, maxPlayers: 2, inGame: false, joinable: true,
        players: [{ name: "Santase host", isHost: true, isBot: false }]
    });

    let guest = await client();
    const joined = await guest.invoke("JoinRoom", code, "Santase guest");
    assert.equal(joined.snapshot.yourSeat, 1);
    await assert.rejects(() => guest.invoke("SetTurnTimer", 15), /домакинът/);
    await host.invoke("SetTurnTimer", 15);
    await host.invoke("StartGame");
    assert.equal((await listed()).inGame, true);

    const hostView = await host.invoke("SyncRoom");
    const guestView = await guest.invoke("SyncRoom");
    assert.equal(hostView.phase, "Playing");
    assert.equal(hostView.turnSeconds, 15);
    assert.equal(hostView.deal.yourHand.length, 6);
    assert.equal(hostView.deal.talonCount, 12);
    assert.ok(hostView.deal.yourHand.every(card => !guestView.deal.yourHand.some(other => other.suit === card.suit && other.rank === card.rank)));
    assert.equal(hostView.players.find(player => player.seat === 1).points, null, "the opponent's count stays hidden");

    // A spectator sees the table but no hand.
    const watcher = await client();
    const watched = await watcher.invoke("Spectate", code);
    assert.equal(watched.isSpectator, true);
    assert.equal(watched.deal.yourHand.length, 0);
    // Table chat: the spectator reads what a player writes but can't write.
    const heard = new Promise(resolve => watcher.on("ChatMessage", resolve));
    await guest.invoke("SendChat", "Хайде!");
    assert.equal((await heard).text, "Хайде!");
    await assert.rejects(() => watcher.invoke("SendChat", "здрасти"), /Зрителите могат само да четат чата/);

    // A dropped guest comes back with their token and the same hand.
    await guest.stop();
    guest = await client();
    const rejoined = await guest.invoke("RejoinRoom", code, joined.token);
    assert.deepEqual(rejoined.snapshot.deal.yourHand, guestView.deal.yourHand);

    // Play the deal out, then both ask for the next one.
    for (let move = 0; move < 40 && (await host.invoke("SyncRoom")).phase === "Playing"; move++)
        assert.ok(await playOne([host, guest]), "someone is always on turn");
    const over = await host.invoke("SyncRoom");
    assert.equal(over.phase, "DealOver");
    assert.ok(over.deal.result.gamePoints >= 1 && over.deal.result.gamePoints <= 3);
    assert.equal(over.score[over.deal.result.winner], over.deal.result.gamePoints);
    await host.invoke("NextDeal");
    await guest.invoke("NextDeal");
    const next = await host.invoke("SyncRoom");
    assert.equal(next.phase, "Playing");
    assert.equal(next.deal.dealer, 1 - over.deal.result.winner, "the loser deals next");

    // A table against a Hard bot: the bot answers on its own.
    const solo = await client();
    await solo.invoke("CreateRoom", "Solo");
    await solo.invoke("SetBot", true, "Hard");
    await solo.invoke("StartGame");
    let tricks = 0;
    for (let wait = 0; wait < 120 && tricks < 3; wait++) {
        const view = await solo.invoke("SyncRoom");
        tricks = view.deal.trickCount;
        const card = view.deal.legal?.plays[0];
        if (card) await solo.invoke("Act", "Play", card.suit, card.rank);
        else await delay(250);
    }
    assert.ok(tricks >= 3, "the bot keeps the game moving");

    // Quick match: two people waiting get a table together.
    const first = await client();
    const second = await client();
    const found = [first, second].map(hub => new Promise(resolve => hub.on("MatchFound", resolve)));
    await first.invoke("FindMatch", "Quick one", null);
    await second.invoke("FindMatch", "Quick two", null);
    const [a, b] = await Promise.race([Promise.all(found), delay(10_000).then(() => { throw new Error("No quick match."); })]);
    assert.equal(a.snapshot.code, b.snapshot.code);
    assert.equal(a.snapshot.isQuick, true);
    assert.notEqual(a.snapshot.yourSeat, b.snapshot.yourSeat);

    console.log("Santase smoke passed.");
} finally {
    await Promise.allSettled(connections.map(hub => hub.stop()));
}
