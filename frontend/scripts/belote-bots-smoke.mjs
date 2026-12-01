import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { HubConnectionBuilder, LogLevel } from "@microsoft/signalr";

const base = (process.env.SMOKE_BASE_URL ?? "http://127.0.0.1:8080").replace(/\/$/, "");
const connect = () => new HubConnectionBuilder().withUrl(`${base}/hubs/belot`).configureLogging(LogLevel.Error).build();

// Takes this connection's turn if it is due; returns the fresh state.
async function act(connection) {
    const state = await connection.invoke("SyncRoom");
    if (state.game?.currentPlayerSeat !== state.yourSeat) return state;
    if (state.game.phase === "Cutting") await connection.invoke("CutDeck", 16);
    else if (state.game.phase === "Bidding") {
        const contract = state.legalActions.availableContracts.includes("AllTrump") ? "AllTrump" : null;
        await connection.invoke("SubmitBid", { action: contract ? "Bid" : "Pass", contract });
    } else if (state.game.phase === "Playing") {
        const card = state.legalActions.playableCards[0];
        await connection.invoke("PlayCard", {
            ...card,
            announceBelote: state.legalActions.beloteCards.some(item => item.suit === card.suit && item.rank === card.rank)
        });
    }
    return state;
}

async function playUntil(connections, done, message) {
    const deadline = performance.now() + 120000;
    while (performance.now() < deadline) {
        let state = null;
        for (const connection of connections) {
            try {
                const seen = await act(connection);
                state ??= seen;
            } catch { /* the turn moved on between sync and action */ }
        }
        if (state && done(state)) return state;
        await delay(750);
    }
    assert.fail(message);
}

function assertCompleteDeal(state) {
    assert.equal(state.game.phase, "Scoring", "The bots should complete a live deal");
    assert.equal(state.completedTricks.length, 8);
    assert.equal(new Set(state.completedTricks.flatMap(trick => trick.plays.map(play => `${play.card.suit}:${play.card.rank}`))).size, 32);
    assert.ok(state.lastDealScore);
    const line = state.dealHistory?.at(-1);
    assert.ok(line, "The scoresheet should record the deal");
    assert.equal(line.northSouthTotal, state.matchScore.northSouthScore);
    assert.equal(line.westEastTotal, state.matchScore.westEastScore);
}

const host = connect();
const guest = connect();
const newcomer = connect();
const botCalls = [];
host.on("PlayerCalled", call => { if (call.seat !== "North") botCalls.push(call); });
try {
    await Promise.all([host.start(), guest.start(), newcomer.start()]);

    // One human and three bots finish a deal.
    await host.invoke("CreateRoom", "Bot smoke host");
    await host.invoke("FillWithBots");
    let state = await host.invoke("SyncRoom");
    assert.equal(state.room.players.filter(player => player.isBot).length, 3);
    assert.equal(state.room.canStart, true);
    await host.invoke("StartGame");
    state = await playUntil([host], current => current.game.phase === "Scoring", "The bots should complete a live deal");
    assertCompleteDeal(state);
    assert.ok(botCalls.some(call => ["Bid", "Pass", "Contra", "Recontra"].includes(call.kind)),
        "Bots should take their own bidding turns");
    assert.ok(state.room.players.filter(player => player.isBot).every(player => !player.isHost));
    await host.invoke("LeaveRoom");

    // A player who leaves mid-deal is replaced by a bot, and a newcomer can take the seat back.
    const room = await host.invoke("CreateRoom", "Bot smoke host");
    await guest.invoke("JoinRoom", room.room.code, "Bot smoke guest");
    await host.invoke("FillWithBots");
    await host.invoke("StartGame");
    await playUntil([host, guest], current => current.game.phase === "Playing", "The deal should reach play");
    const guestView = await guest.invoke("SyncRoom");
    await guest.invoke("LeaveRoom");
    state = await host.invoke("SyncRoom");
    assert.equal(state.game.phase, "Playing", "The game should continue after a player leaves");
    assert.ok(state.room.players.find(player => player.seat === guestView.yourSeat).isBot, "A bot should take the empty seat");

    await newcomer.invoke("JoinRoom", room.room.code, "Bot smoke newcomer");
    const newcomerView = await newcomer.invoke("SyncRoom");
    assert.equal(newcomerView.yourSeat, guestView.yourSeat, "The newcomer should sit in the bot's seat");
    assert.ok(newcomerView.game.yourHand.length > 0, "The newcomer should receive the seat's cards");

    state = await playUntil([host, newcomer], current => current.game.phase === "Scoring", "The deal should finish after the takeover");
    assertCompleteDeal(state);
    await newcomer.invoke("LeaveRoom");
    await host.invoke("LeaveRoom");
    console.log("Passed live Belote deals with bots, including a mid-deal leave and seat takeover.");
} finally {
    await Promise.all([host.stop(), guest.stop(), newcomer.stop()]);
}
