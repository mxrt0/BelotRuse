import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { HubConnectionBuilder, LogLevel } from "@microsoft/signalr";

const base = (process.env.SMOKE_BASE_URL ?? "http://127.0.0.1:8080").replace(/\/$/, "");
const host = new HubConnectionBuilder().withUrl(`${base}/hubs/belot`).configureLogging(LogLevel.Error).build();
const botCalls = [];
host.on("PlayerCalled", call => { if (call.seat !== "North") botCalls.push(call); });
try {
    await host.start();
    await host.invoke("CreateRoom", "Bot smoke host");
    await host.invoke("FillWithBots");
    let state = await host.invoke("SyncRoom");
    assert.equal(state.room.players.filter(player => player.isBot).length, 3);
    assert.equal(state.room.canStart, true);
    await host.invoke("StartGame");
    const deadline = performance.now() + 120000;
    while (performance.now() < deadline) {
        state = await host.invoke("SyncRoom");
        if (state.game.phase === "Scoring") break;
        if (state.game.currentPlayerSeat === state.yourSeat) {
            if (state.game.phase === "Cutting") await host.invoke("CutDeck", 16);
            else if (state.game.phase === "Bidding") {
                const contract = state.legalActions.availableContracts.includes("AllTrump") ? "AllTrump" : null;
                await host.invoke("SubmitBid", { action: contract ? "Bid" : "Pass", contract });
            } else if (state.game.phase === "Playing") {
                const card = state.legalActions.playableCards[0];
                await host.invoke("PlayCard", {
                    ...card,
                    announceBelote: state.legalActions.beloteCards.some(item => item.suit === card.suit && item.rank === card.rank)
                });
            }
        }
        await delay(750);
    }
    assert.equal(state.game.phase, "Scoring", "The bots should complete a live deal");
    assert.equal(state.completedTricks.length, 8);
    assert.equal(new Set(state.completedTricks.flatMap(trick => trick.plays.map(play => `${play.card.suit}:${play.card.rank}`))).size, 32);
    assert.ok(state.lastDealScore);
    assert.ok(botCalls.some(call => ["Bid", "Pass", "Contra", "Recontra"].includes(call.kind)),
        "Bots should take their own bidding turns");
    assert.ok(state.room.players.filter(player => player.isBot).every(player => !player.isHost));
    await host.invoke("LeaveRoom");
    console.log("Passed a complete live Belote deal with one human and three bidding, declaring, legally playing bots.");
} finally {
    await host.stop();
}
