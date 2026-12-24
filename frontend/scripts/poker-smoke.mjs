import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { HubConnectionBuilder, LogLevel } from "@microsoft/signalr";

const base = (process.env.SMOKE_BASE_URL ?? "http://127.0.0.1:8080").replace(/\/$/, "");
const connections = [];
function client() {
    const hub = new HubConnectionBuilder().withUrl(`${base}/hubs/poker`).configureLogging(LogLevel.Error).build();
    connections.push(hub);
    return hub;
}

try {
    let host = client();
    await host.start();
    const session = await host.invoke("CreateRoom", "Poker host");
    const players = new Map([[0, host]]);
    const sessions = new Map([[0, session]]);

    // Rooms start private: a visitor's public list must not show it until the host lists it.
    const visitor = client();
    await visitor.start();
    const listed = async () => (await visitor.invoke("ListPublicRooms")).find(room => room.code === session.snapshot.code);
    assert.match(session.snapshot.code, /^[A-HJ-NP-Z2-9]{6}$/);
    assert.equal(await listed(), undefined);
    await host.invoke("SetListing", true, "Smoke poker");
    assert.deepEqual(await listed(), {
        code: session.snapshot.code, name: "Smoke poker", hostName: "Poker host",
        humans: 1, bots: 0, maxPlayers: 6, inGame: false, joinable: true,
        players: [{ name: "Poker host", isHost: true, isBot: false }]
    });
    for (let index = 1; index < 6; index++) {
        const guest = client();
        await guest.start();
        const joined = await guest.invoke("JoinRoom", session.snapshot.code, `Poker ${index}`);
        players.set(joined.snapshot.yourSeat, guest);
        sessions.set(joined.snapshot.yourSeat, joined);
    }
    await assert.rejects(() => players.get(1).invoke("Configure", 500, 5), /Only the host/);
    await host.invoke("Configure", 500, 5);
    // Table chat: a seat writes and the host hears it; an over-long line is refused.
    const heard = new Promise(resolve => host.on("ChatMessage", resolve));
    await players.get(1).invoke("SendChat", "Успех на всички");
    assert.deepEqual([(await heard).seat, (await host.invoke("GetChat")).length], ["1", 1]);
    await assert.rejects(() => players.get(2).invoke("SendChat", "я".repeat(201)), /до 200 знака/);
    assert.equal((await players.get(1).invoke("SyncRoom")).startingChips, 500);
    await host.invoke("StartGame");
    assert.equal((await listed()).inGame, true);
    assert.equal((await listed()).joinable, false);
    await host.invoke("SetListing", false, null);
    assert.equal(await listed(), undefined);
    const before = await players.get(1).invoke("SyncRoom");
    assert.equal(before.players.reduce((sum, player) => sum + player.chips + player.bet, 0), 3000);
    assert.equal(before.players.find(player => player.seat === 1).cards.length, 2);
    assert.ok(before.players.filter(player => player.seat !== 1).every(player => player.cards.length === 0));
    assert.ok(before.players.every(player => player.bestHand.length === 0 && player.combinationCards.length === 0));
    assert.equal(before.blindLevel, 1);
    assert.equal(before.nextSmallBlind, 10);
    // With more than two players, blinds rise on knockouts, not on a timer.
    assert.equal(before.nextBlindUtc, null);
    await assert.rejects(() => players.get(1).invoke("Act", "Fold", 0), /It is not your turn/);
    const restored = client();
    await restored.start();
    const rejoined = await restored.invoke("RejoinRoom", session.snapshot.code, sessions.get(1).token);
    assert.deepEqual(rejoined.snapshot.players.find(player => player.seat === 1).cards,
        before.players.find(player => player.seat === 1).cards);
    await assert.rejects(() => players.get(1).invoke("SyncRoom"), /You are not in a poker room/);
    players.set(1, restored);
    await host.stop();
    host = client();
    await host.start();
    const returnedHost = await host.invoke("RejoinRoom", session.snapshot.code, session.token);
    assert.equal(returnedHost.snapshot.players.find(player => player.seat === 0).isHost, true);
    players.set(0, host);

    // Walk every street once before exercising the all-in payout.
    let state = await host.invoke("SyncRoom");
    const visited = new Set();
    while (!["Results", "Complete"].includes(state.phase)) {
        visited.add(state.phase);
        const hub = players.get(state.actorSeat);
        const own = await hub.invoke("SyncRoom");
        await hub.invoke("Act", own.toCall ? "Call" : "Check", 0);
        state = await host.invoke("SyncRoom");
    }
    assert.deepEqual([...visited], ["Preflop", "Flop", "Turn", "River"]);
    assert.equal(state.board.length, 5);
    assert.equal(state.players.reduce((sum, player) => sum + player.chips, 0), 3000);
    assert.ok(state.players.some(player => player.won > 0));
    assert.equal(state.potResults.reduce((sum, pot) => sum + pot.amount, 0), state.pot);
    assert.ok(state.players.every(player => player.cards.length === 2));
    assert.ok(state.players.every(player => player.bestHand.length === 5));
    assert.ok(state.players.every(player => player.combinationCards.length >= 1 &&
        player.combinationCards.every(card => player.bestHand.some(best => best.rank === card.rank && best.suit === card.suit))));

    const deadline = performance.now() + 10000;
    while (state.handNumber === 1 && performance.now() < deadline) {
        await delay(250);
        state = await host.invoke("SyncRoom");
    }
    assert.equal(state.handNumber, 2);
    assert.equal(state.dealerSeat, 1);
    while (!["Results", "Complete"].includes(state.phase)) {
        const hub = players.get(state.actorSeat);
        const own = await hub.invoke("SyncRoom");
        await hub.invoke("Act", own.canRaise ? "Raise" : own.toCall ? "Call" : "Check", own.canRaise ? own.maximumRaiseTo : 0);
        state = await host.invoke("SyncRoom");
    }
    assert.equal(state.players.reduce((sum, player) => sum + player.chips, 0), 3000);
    assert.equal(state.board.length, 5);
    assert.ok(state.players.some(player => player.won > 0));
    const survivors = state.players.filter(player => player.chips > 0).length;
    if (state.phase === "Results" && survivors >= 2 && survivors < 6) {
        // Someone was knocked out by the all-ins, so the next hand doubles the blinds per knockout.
        const nextDeadline = performance.now() + 10000;
        while (state.handNumber === 2 && performance.now() < nextDeadline) {
            await delay(250);
            state = await host.invoke("SyncRoom");
        }
        assert.equal(state.handNumber, 3);
        assert.equal(state.smallBlind, Math.min(5 * 2 ** (6 - survivors), 1500));
        assert.equal(state.blindLevel, 1 + (6 - survivors));
        // Two left: the heads-up timer starts, unless posting the blinds already ended the game.
        if (state.phase !== "Complete") assert.equal(state.nextBlindUtc === null, survivors > 2);
    }
    if (state.phase === "Complete") {
        await host.invoke("ReturnToLobby");
        assert.equal((await host.invoke("SyncRoom")).phase, "Lobby");
    }
    const lobbyHost = client();
    await lobbyHost.start();
    const lobby = await lobbyHost.invoke("CreateRoom", "Lobby recovery");
    const offline = client();
    await offline.start();
    const offlineSession = await offline.invoke("JoinRoom", lobby.snapshot.code, "Disconnected player");
    await offline.stop();
    let lobbyState = await lobbyHost.invoke("SyncRoom");
    const disconnectDeadline = performance.now() + 3000;
    while (lobbyState.players.find(player => player.seat === 1)?.connected && performance.now() < disconnectDeadline) {
        await delay(100);
        lobbyState = await lobbyHost.invoke("SyncRoom");
    }
    await lobbyHost.invoke("RemovePlayer", 1);
    assert.equal((await lobbyHost.invoke("SyncRoom")).players.length, 1);
    const removed = client();
    await removed.start();
    await assert.rejects(() => removed.invoke("RejoinRoom", lobby.snapshot.code, offlineSession.token), /Invalid poker session/);
    await lobbyHost.invoke("LeaveRoom");

    // One human plays a full hand against bots driven by the server timer.
    const botHost = client();
    await botHost.start();
    const botRoom = await botHost.invoke("CreateRoom", "Bot table host");
    await botHost.invoke("SetBot", 3, true);
    assert.equal((await botHost.invoke("SyncRoom")).players.find(player => player.seat === 3)?.isBot, true);
    await botHost.invoke("SetBot", 3, false);
    assert.equal((await botHost.invoke("SyncRoom")).players.length, 1);
    await botHost.invoke("FillWithBots");
    let botState = await botHost.invoke("SyncRoom");
    assert.equal(botState.players.length, 6);
    assert.equal(botState.players.filter(player => player.isBot).length, 5);
    await botHost.invoke("StartGame");
    botState = await botHost.invoke("SyncRoom");
    const botChips = botState.startingChips * 6;
    let botMoves = 0;
    const botDeadline = performance.now() + 120000;
    // Poll gently: the hub allows 240 calls a minute per connection.
    while (botState.handNumber === 1 && botState.phase !== "Complete" && performance.now() < botDeadline) {
        assert.ok(botState.players.filter(player => player.seat !== botState.yourSeat).every(player =>
            player.cards.length === 0 || ["Results", "Complete"].includes(botState.phase)));
        const actor = botState.actorSeat;
        if (actor === botState.yourSeat) await botHost.invoke("Act", botState.toCall ? "Call" : "Check", 0);
        else await delay(600);
        botState = await botHost.invoke("SyncRoom");
        if (actor !== null && actor !== botState.yourSeat && botState.actorSeat !== actor) botMoves++;
    }
    assert.ok(botMoves > 0, "Bots never acted.");
    assert.ok(botState.handNumber >= 2 || botState.phase === "Complete", "The bot hand did not finish.");
    assert.equal(botState.players.reduce((sum, player) => sum + player.chips, 0) +
        (["Results", "Complete"].includes(botState.phase) ? 0 : botState.pot), botChips);
    await botHost.invoke("LeaveRoom");
    const afterBots = client();
    await afterBots.start();
    await assert.rejects(() => afterBots.invoke("RejoinRoom", botRoom.snapshot.code, botRoom.token), /Poker room not found/);
    // Ante: everyone pays the same entry bet, preflop opens unbet, and the bots play it out.
    const anteHost = client();
    await anteHost.start();
    await anteHost.invoke("CreateRoom", "Ante host");
    await anteHost.invoke("SetVariant", "Ante");
    let anteState = await anteHost.invoke("SyncRoom");
    assert.deepEqual([anteState.variant, anteState.startingChips, anteState.smallBlind], ["Ante", 200, 5]);
    await anteHost.invoke("FillWithBots");
    await anteHost.invoke("StartGame");
    anteState = await anteHost.invoke("SyncRoom");
    assert.equal(anteState.pot, 30);
    assert.deepEqual(anteState.players.map(player => [player.chips, player.lastAction]), Array(6).fill([195, "Ante"]));
    assert.equal(anteState.players.reduce((sum, player) => sum + player.chips, 0) + anteState.pot, 1200);
    const anteDeadline = performance.now() + 60000;
    while (anteState.handNumber === 1 && anteState.phase !== "Complete" && performance.now() < anteDeadline) {
        if (anteState.actorSeat === anteState.yourSeat) {
            if (!anteState.toCall) assert.equal(anteState.minimumRaiseTo, 10);
            await anteHost.invoke("Act", anteState.toCall ? "Call" : "Check", 0);
        } else await delay(600);
        anteState = await anteHost.invoke("SyncRoom");
    }
    assert.ok(anteState.handNumber >= 2 || anteState.phase === "Complete", "The ante hand did not finish.");
    await anteHost.invoke("LeaveRoom");
    console.log("Passed six-player poker rooms, chip settings, private cards, session takeover, host refresh, all betting streets, showdown, automatic next hand, all-ins, blinds rising on knockouts, chip conservation, disconnected lobby-seat recovery, a full hand against bots that closes the room when only bots remain, and an Ante hand.");
} finally {
    await Promise.allSettled(connections.map(hub => hub.stop()));
}
