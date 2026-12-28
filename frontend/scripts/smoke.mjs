import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { HubConnectionBuilder, LogLevel } from "@microsoft/signalr";

const base = (process.env.SMOKE_BASE_URL ?? "http://127.0.0.1:8080").replace(/\/$/, "");
const connections = [];
function client() {
    const connection = new HubConnectionBuilder().withUrl(`${base}/hubs/belot`)
        .configureLogging(LogLevel.Error).build();
    connections.push(connection);
    return connection;
}

try {
    const health = await fetch(`${base}/health`, { signal: AbortSignal.timeout(10000) });
    assert.equal(health.status, 200);
    // Without Supabase settings the site runs guest-only, and unknown API paths never fall through to the app page.
    const config = await (await fetch(`${base}/api/config`, { signal: AbortSignal.timeout(10000) })).json();
    if (!process.env.SMOKE_EXPECT_ACCOUNTS) assert.deepEqual(config, { accounts: false, supabaseUrl: null, publishableKey: null, sentryDsn: null, umamiWebsiteId: null, umamiScriptUrl: null, devAccounts: false, pushKey: null });
    assert.equal((await fetch(`${base}/api/nothing-here`, { signal: AbortSignal.timeout(10000) })).status, 404);
    const page = await fetch(base, { signal: AbortSignal.timeout(10000) });
    assert.equal(page.status, 200);
    assert.equal(page.headers.get("x-content-type-options"), "nosniff");
    assert.match(page.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/);
    // Without Sentry or Umami settings the page may only load scripts from itself.
    if (!process.env.SMOKE_EXPECT_ACCOUNTS) assert.match(page.headers.get("content-security-policy") ?? "", /script-src 'self';/);
    const pageHtml = await page.text();
    assert.match(pageHtml, /Kartarena/);
    assert.equal(page.headers.get("cache-control"), "no-cache", "pages are checked again on every visit");
    // Built files go out precompressed (Brotli, else gzip), and hashed assets are kept for a year.
    const entry = pageHtml.match(/<script type="module"[^>]*src="([^"]+)"/)[1];
    for (const [accept, encoding] of [["br, gzip", "br"], ["gzip", "gzip"]]) {
        const script = await fetch(`${base}${entry}`, { headers: { "Accept-Encoding": accept }, signal: AbortSignal.timeout(10000) });
        assert.equal(script.headers.get("content-encoding"), encoding);
        assert.equal(script.headers.get("content-type"), "text/javascript");
        assert.equal(script.headers.get("cache-control"), "public, max-age=31536000, immutable");
        assert.match(await script.text(), /createRoot|jsx/, "the body decodes to the script");
    }
    // The pre-rendered rules pages are plain HTML; the address without a slash is sent to the folder.
    // The English page brings its own texts, in front of the app.
    const english = await (await fetch(`${base}/en/`, { signal: AbortSignal.timeout(10000) })).text();
    assert.match(english, /<html lang="en">/);
    const texts = await fetch(`${base}${english.match(/<script defer src="([^"]+)"/)[1]}`, { signal: AbortSignal.timeout(10000) });
    assert.match(await texts.text(), /^globalThis\.kartarenaEnglish=/);
    const rules = await fetch(`${base}/pravila/belot`, { signal: AbortSignal.timeout(10000) });
    assert.equal(rules.status, 200);
    assert.match(rules.url, /\/pravila\/belot\/$/);
    const rulesHtml = await rules.text();
    assert.match(rulesHtml, /<title>Правила на белот/);
    assert.doesNotMatch(rulesHtml, /<script/);
    assert.equal((await fetch(`${base}/pravila/poker/`, { signal: AbortSignal.timeout(10000) })).status, 200);
    const englishRules = await fetch(`${base}/en/rules/belote`, { signal: AbortSignal.timeout(10000) });
    assert.match(englishRules.url, /\/en\/rules\/belote\/$/);
    assert.match(await englishRules.text(), /<title>Belote rules/);
    assert.match((await fetch(`${base}/en`, { signal: AbortSignal.timeout(10000) })).url, /\/en\/$/);
    assert.equal((await fetch(`${base}/pravila/santase/`, { signal: AbortSignal.timeout(10000) })).status, 200);

    const players = new Map();
    const tokens = new Map();
    const host = client();
    await host.start();
    const session = await host.invoke("CreateRoom", "Smoke North");
    players.set("North", host);

    // "Влез с код" and "Маси": a code names its game, an unknown one is 404, and private rooms stay off the list.
    const lookup = await fetch(`${base}/api/rooms/${session.room.code.toLowerCase()}`, { signal: AbortSignal.timeout(10000) });
    assert.deepEqual(await lookup.json(), { game: "belote" });
    assert.equal((await fetch(`${base}/api/rooms/ZZZZZ2`, { signal: AbortSignal.timeout(10000) })).status, 404);
    const tables = await (await fetch(`${base}/api/rooms/public`, { signal: AbortSignal.timeout(10000) })).json();
    assert.deepEqual(Object.keys(tables).sort(), ["belote", "poker", "santase"]);
    assert.ok(!tables.belote.some(room => room.code === session.room.code));

    // Rooms start private: a visitor's public list must not show it until the host lists it.
    const visitor = client();
    await visitor.start();
    const listed = async () => (await visitor.invoke("ListPublicRooms")).find(room => room.code === session.room.code);
    assert.equal(session.room.isPublic, false);
    assert.equal(await listed(), undefined);
    await host.invoke("SetListing", true, "Smoke table");
    assert.deepEqual(await listed(), {
        code: session.room.code, name: "Smoke table", hostName: "Smoke North",
        humans: 1, bots: 0, maxPlayers: 4, inGame: false, joinable: true, ruleSet: "ruse",
        players: [{ name: "Smoke North", isHost: true, isBot: false, avatar: "fox", color: "gold" }]
    });
    // The host picks the rules in the lobby; the listing shows them. The rest of the run plays Ruse rules.
    await host.invoke("SetRuleSet", "classic");
    assert.equal((await listed()).ruleSet, "classic");
    await host.invoke("SetRuleSet", "ruse");
    assert.equal((await host.invoke("SyncRoom")).room.ruleSet, "ruse");
    for (const seat of ["West", "South", "East"]) {
        const connection = client();
        await connection.start();
        const joined = await connection.invoke("JoinRoom", session.room.code, `Smoke ${seat}`);
        tokens.set(seat, joined.reconnectToken);
        players.set(seat, connection);
    }
    assert.equal((await listed()).joinable, false);
    await host.invoke("SetListing", false, null);
    assert.equal(await listed(), undefined);
    await host.invoke("StartGame");
    const cutting = await host.invoke("SyncRoom");
    assert.equal(cutting.game.phase, "Cutting");
    await players.get(cutting.game.currentPlayerSeat).invoke("CutDeck", 16);
    const bidding = await host.invoke("SyncRoom");
    const firstBidder = bidding.game.currentPlayerSeat;
    await players.get(firstBidder).invoke("SubmitBid", { action: "Bid", contract: "Clubs" });
    for (let i = 0; i < 3; i++) {
        const state = await host.invoke("SyncRoom");
        await players.get(state.game.currentPlayerSeat).invoke("SubmitBid", { action: "Pass" });
    }
    const before = await players.get("West").invoke("SyncRoom");
    assert.equal(before.game.phase, "Playing");
    assert.equal(before.game.currentPlayerSeat, firstBidder);
    assert.equal(before.game.yourHand.length, 8);
    // A spectator follows the same table but never receives a hand or any action.
    const watcher = client();
    await watcher.start();
    const watched = await watcher.invoke("Spectate", session.room.code);
    assert.equal(watched.isSpectator, true);
    assert.equal(watched.game.phase, "Playing");
    assert.deepEqual(watched.game.yourHand, []);
    assert.equal(watched.legalActions, null);
    assert.equal((await host.invoke("SyncRoom")).room.spectatorCount, 1);
    await assert.rejects(() => watcher.invoke("SendReaction", "Smile"));
    // Table chat: a seat writes, the spectator reads it live and from the log, and the game's version stays put.
    const version = (await host.invoke("SyncRoom")).version;
    const heard = new Promise(resolve => watcher.on("ChatMessage", resolve));
    await players.get("South").invoke("SendChat", "  Добър   ден!  ");
    const line = await heard;
    assert.deepEqual([line.seat, line.name, line.text], ["South", "Smoke South", "Добър ден!"]);
    assert.deepEqual((await watcher.invoke("GetChat")).map(message => message.text), ["Добър ден!"]);
    await assert.rejects(() => watcher.invoke("SendChat", "здрасти"), /Зрителите могат само да четат чата/);
    await assert.rejects(() => players.get("East").invoke("SendChat", "я".repeat(201)), /до 200 знака/);
    assert.equal((await host.invoke("SyncRoom")).version, version);
    await watcher.invoke("LeaveRoom");
    assert.equal((await host.invoke("SyncRoom")).room.spectatorCount, 0);
    const west = players.get("West");
    // Each seat receives its own credentials from its join response.
    const restored = client();
    await restored.start();
    const after = await restored.invoke("RejoinRoom", session.room.code, tokens.get("West"));
    assert.deepEqual(after.game.yourHand, before.game.yourHand);
    assert.equal(after.game.actionDeadlineUtc, before.game.actionDeadlineUtc);
    assert.deepEqual(after.bidding.lastActions, before.bidding.lastActions);
    await assert.rejects(() => west.invoke("SyncRoom"));
    await west.stop();
    players.set("West", restored);

    for (let i = 0; i < 32; i++) {
        const state = await host.invoke("SyncRoom");
        const player = players.get(state.game.currentPlayerSeat);
        const own = await player.invoke("SyncRoom");
        assert.ok(own.legalActions.playableCards.length > 0);
        await player.invoke("PlayCard", { ...own.legalActions.playableCards[0], announceBelote: false });
    }
    const result = await host.invoke("SyncRoom");
    assert.equal(result.game.phase, "Scoring");
    assert.equal(result.completedTricks.length, 8);
    assert.ok(result.lastDealScore);
    // "Последна ръка": the finished deal's calls and tricks, the same for every seat.
    const review = await host.invoke("GetLastDeal");
    assert.equal(review.number, 1);
    assert.deepEqual(review.tricks, result.completedTricks);
    assert.equal(review.contract, result.dealHistory[0].contract);
    assert.ok(review.bids.some(bid => bid.kind === "Bid" && bid.contract === review.contract && bid.seat === review.callerSeat));
    assert.deepEqual(await players.get("West").invoke("GetLastDeal"), review);
    assert.ok(result.game.nextDealAtUtc, "The server should schedule the next deal");
    const nextDealDelay = Date.parse(result.game.nextDealAtUtc) - Date.parse(result.game.serverTimeUtc);
    assert.ok(nextDealDelay > 0, "The completed deal should remain visible before the next cut");
    const deadline = performance.now() + nextDealDelay + 5000;
    let nextDeal = result;
    while (nextDeal.game.phase === "Scoring" && performance.now() < deadline) {
        await delay(250);
        nextDeal = await host.invoke("SyncRoom");
    }
    assert.equal(nextDeal.game.phase, "Cutting", "The server should start the next deal automatically");
    assert.notEqual(nextDeal.game.dealerSeat, result.game.dealerSeat);
    assert.equal(nextDeal.completedTricks.length, 0);
    assert.deepEqual(nextDeal.matchScore, result.matchScore);
    // Four people looking for a quick match are seated together and their game starts at once.
    const seekers = await Promise.all(["Quick A", "Quick B", "Quick C", "Quick D"].map(async name => {
        const connection = client();
        const found = new Promise(resolve => connection.on("MatchFound", resolve));
        await connection.start();
        const status = await connection.invoke("FindMatch", name, null);
        assert.ok(status.waiting >= 1);
        return { connection, found };
    }));
    const sessions = await Promise.all(seekers.map(({ found }) => Promise.race([found, delay(5000).then(() => null)])));
    assert.ok(sessions.every(Boolean), "Every quick-match seeker should be seated");
    assert.equal(new Set(sessions.map(found => found.room.code)).size, 1);
    assert.equal(new Set(sessions.map(found => found.reconnectToken)).size, 4);
    const quickTable = await seekers[2].connection.invoke("SyncRoom");
    assert.equal(quickTable.room.isQuick, true);
    assert.equal(quickTable.game.phase, "Cutting");
    for (const { connection } of seekers) await connection.invoke("LeaveRoom");
    // So does the daily challenge.
    assert.equal((await fetch(`${base}/api/challenge`, { signal: AbortSignal.timeout(10000) })).status, 404);
    // Weekly cups need accounts: a guest-only server reports none and turns a guest away.
    const cups = await (await fetch(`${base}/api/cups`, { signal: AbortSignal.timeout(10000) })).json();
    assert.equal(cups.enabled, false);
    assert.equal((await fetch(`${base}/api/cups/trophies`, { signal: AbortSignal.timeout(10000) })).status, 401);
    await assert.rejects(() => seekers[0].connection.invoke("FindCupMatch", "Cup guest", null), /Влез в профила си/);
    // Premium selling stays off without Paddle keys: no token is handed out and the webhook isn't there.
    const billing = await (await fetch(`${base}/api/billing`, { signal: AbortSignal.timeout(10000) })).json();
    assert.equal(billing.enabled, false);
    assert.equal(billing.clientToken, null);
    assert.equal((await fetch(`${base}/api/billing/paddle`, { method: "POST", body: "{}", signal: AbortSignal.timeout(10000) })).status, 404);
    assert.doesNotMatch(page.headers.get("content-security-policy") ?? "", /paddle/);
    const noisy = client();
    await noisy.start();
    await noisy.invoke("CreateRoom", "Rate limit check");
    for (let i = 0; i < 239; i++) await noisy.invoke("SyncRoom");
    await assert.rejects(() => noisy.invoke("SyncRoom"), /Too many requests/);
    await noisy.invoke("LeaveRoom");
    assert.equal((await host.invoke("SyncRoom")).room.code, session.room.code);
    await host.invoke("LeaveRoom");
    // Without accounts the friends hub starts but greets nobody.
    const social = new HubConnectionBuilder().withUrl(`${base}/hubs/social`).configureLogging(LogLevel.Warning).build();
    connections.push(social);
    await social.start();
    assert.equal(await social.invoke("Hello", "not-a-token"), false);
    assert.deepEqual(await social.invoke("Statuses"), []);
    assert.equal(await social.invoke("Invite", "00000000-0000-4000-8000-000000000001"), "notSignedIn");
    console.log("Passed health, account config, security headers, compressed and cached files, four-player deal, session takeover, private hand, spectator, quick match, cups for guests, billing off, room directory, bidding history, scoring, last-deal review, next-deal, request-budget and friends-hub smoke checks.");
} finally {
    await Promise.allSettled(connections.map(connection => connection.stop()));
}
