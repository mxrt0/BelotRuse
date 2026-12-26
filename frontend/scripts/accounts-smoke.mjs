// Signed-in features against a server with test accounts on (DevAccounts:Enabled, never in Production):
// profiles, friends and messages, premium, a private league and a cup, with two accounts playing Santase against each other.
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { HubConnectionBuilder, LogLevel } from "@microsoft/signalr";

const base = (process.env.SMOKE_BASE_URL ?? "http://127.0.0.1:8080").replace(/\/$/, "");
const token = name => "dev." + Buffer.from(name, "utf8").toString("base64url");
const connections = [];
// Fresh names each run, so the script can run again against the same server.
const run = Math.random().toString(36).slice(2, 6);
const ana = `Ана ${run}`;
const boyan = `Боян ${run}`;

async function api(path, name, init = {}) {
    const response = await fetch(`${base}${path}`, {
        ...init,
        headers: {
            ...(name ? { Authorization: `Bearer ${token(name)}` } : {}),
            ...(init.body ? { "Content-Type": "application/json" } : {})
        }
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
}

async function social(name) {
    const hub = new HubConnectionBuilder().withUrl(`${base}/hubs/social`).configureLogging(LogLevel.Error).build();
    connections.push(hub);
    await hub.start();
    assert.equal(await hub.invoke("Hello", token(name)), true);
    return hub;
}

async function santase() {
    const hub = new HubConnectionBuilder().withUrl(`${base}/hubs/santase`).configureLogging(LogLevel.Error).build();
    connections.push(hub);
    await hub.start();
    return hub;
}

// Both players wait in a queue (cup or league) and must land at the same table.
async function pair(join) {
    const hubs = [await santase(), await santase()];
    const found = hubs.map(hub => new Promise(resolve => hub.on("MatchFound", resolve)));
    await join(hubs[0], ana);
    await join(hubs[1], boyan);
    const [a, b] = await Promise.race([Promise.all(found), delay(10_000).then(() => { throw new Error("No match found."); })]);
    assert.equal(a.snapshot.code, b.snapshot.code);
    // Like the app: after joining, each client links its seat to its account (photo, premium).
    await hubs[0].invoke("ShowPhoto", token(ana));
    await hubs[1].invoke("ShowPhoto", token(boyan));
    return hubs;
}

// Plays a whole match from the snapshots the server pushes (polling would hit the hub rate limit):
// the first legal card for whoever is on turn, and both ask for each next deal.
async function playOut(hubs) {
    const latest = await Promise.all(hubs.map(hub => hub.invoke("SyncRoom")));
    hubs.forEach((hub, index) => hub.on("SantaseChanged", view => { latest[index] = view; }));
    const handled = new Set();
    for (let wait = 0; wait < 6000; wait++) {
        if (latest[0].phase === "Complete" && latest[1].phase === "Complete") return latest;
        for (const [index, view] of latest.entries()) {
            if (handled.has(view)) continue;
            const card = view.phase === "Playing" ? view.deal?.legal?.plays?.[0] : null;
            // A long match can pass the hub's 240 calls a minute on one connection: wait for the bucket to refill.
            if (card) {
                handled.add(view);
                await hubs[index].invoke("Act", "Play", card.suit, card.rank).catch(async error => {
                    if (!/Too many requests/.test(error.message)) throw error;
                    handled.delete(view);
                    await delay(5000);
                });
            }
            else if (view.phase === "DealOver") { handled.add(view); await hubs[index].invoke("NextDeal").catch(() => {}); }
        }
        await delay(20);
    }
    throw new Error("The match did not finish.");
}

// The recorder writes finished matches in the background; wait until a check holds.
async function eventually(check, what) {
    for (let attempt = 0; attempt < 40; attempt++) {
        if (await check()) return;
        await delay(250);
    }
    throw new Error(`Timed out waiting for ${what}.`);
}

try {
    const config = await api("/api/config");
    assert.equal(config.body.devAccounts, true, "the server must run with DevAccounts:Enabled");
    assert.equal(config.body.accounts, false, "test accounts never come with Supabase");
    const page = await fetch(`${base}/`);
    assert.ok(!(page.headers.get("content-security-policy") ?? "").includes("supabase"));

    // Tokens: none or a broken one is refused; a test token is an account.
    assert.equal((await api("/api/profile")).status, 401);
    assert.equal((await fetch(`${base}/api/profile`, { headers: { Authorization: "Bearer dev.!!!" } })).status, 401);
    for (const name of [ana, boyan]) {
        const profile = await api("/api/profile", name);
        assert.equal(profile.status, 200);
        assert.equal((await api("/api/profile", name, { method: "PUT", body: JSON.stringify({ displayName: name, settings: profile.body.settings }) })).status, 200);
        assert.equal((await api("/api/profile", name)).body.displayName, name);
    }

    // Names: a set one changes only through its own address, unique and once a month; the table shows the account's, not the browser's.
    const rename = (who, name) => api("/api/profile/name", who, { method: "PUT", body: JSON.stringify({ name }) });
    assert.deepEqual([(await rename(ana, "Admin")).body.problem, (await rename(ana, "Ан")).body.problem], ["notAllowed", "length"]);
    assert.deepEqual([(await rename(ana, boyan.toUpperCase())).status, (await api("/api/profile", ana)).body.displayName], [409, ana]);
    const renamer = `Вики ${run}`;
    await api("/api/profile", renamer, { method: "PUT", body: JSON.stringify({ displayName: renamer, settings: {} }) });
    const newName = `Вяра ${run}`;
    const renamed = await rename(renamer, newName);
    assert.equal(renamed.body.displayName, newName);
    assert.ok(new Date(renamed.body.nameChangeAt) - Date.now() > 29 * 86_400_000);
    assert.equal((await rename(renamer, renamer)).body.problem, "tooSoon");
    const table = await santase();
    await table.invoke("CreateRoom", "Somebody else");
    await table.invoke("ShowPhoto", token(renamer));
    assert.equal((await table.invoke("SyncRoom")).players[0].name, newName);
    await table.invoke("LeaveRoom");

    // Friends by code.
    const anaFriends = (await api("/api/friends", ana)).body;
    assert.match(anaFriends.code, /^[A-Z2-9]{8}$/);
    assert.equal((await api("/api/friends", boyan, { method: "POST", body: JSON.stringify({ code: anaFriends.code }) })).status, 200);
    const incoming = (await api("/api/friends", ana)).body.incoming;
    assert.deepEqual(incoming.map(person => person.name), [boyan]);
    assert.ok((await api(`/api/friends/${incoming[0].id}/accept`, ana, { method: "POST" })).status < 300);
    assert.deepEqual((await api("/api/friends", boyan)).body.friends.map(person => person.name), [ana]);
    const anaId = (await api("/api/friends", boyan)).body.friends[0].id;
    const boyanId = incoming[0].id;

    // Friend messages: delivered live, counted as unread until read, and kept for both.
    const anaSocial = await social(ana);
    const boyanSocial = await social(boyan);
    const delivered = new Promise(resolve => boyanSocial.on("DirectMessage", resolve));
    const sent = await anaSocial.invoke("SendMessage", boyanId, "  Ще играеш ли довечера?  ");
    assert.equal(sent.text, "Ще играеш ли довечера?");
    assert.equal((await delivered).id, sent.id);
    const inbox = (await api("/api/messages", boyan)).body;
    assert.deepEqual(inbox.map(item => [item.friendId, item.unread]), [[anaId, 1]]);
    assert.equal((await api(`/api/messages/${anaId}/read`, boyan, { method: "POST" })).status, 204);
    assert.equal((await api("/api/messages", boyan)).body[0].unread, 0);
    assert.deepEqual((await api(`/api/messages/${boyanId}`, ana)).body.map(message => message.text), ["Ще играеш ли довечера?"]);
    await assert.rejects(() => anaSocial.invoke("SendMessage", boyanId, "я".repeat(501)), /до 500 знака/);

    // Leagues need premium; the test endpoint grants it like a cup prize.
    const league = { name: `Лига ${run}`, game: "santase" };
    assert.equal((await api("/api/leagues", ana, { method: "POST", body: JSON.stringify(league) })).status, 403);
    assert.equal((await api("/api/dev/premium", ana, { method: "POST", body: JSON.stringify({ days: 30 }) })).status, 204);
    assert.equal((await api("/api/billing", ana)).body.premium.active, true);
    assert.equal((await api("/api/billing", boyan)).body.premium.active, false);
    const created = await api("/api/leagues", ana, { method: "POST", body: JSON.stringify(league) });
    assert.equal(created.status, 200);
    const code = created.body.code;
    assert.equal((await api(`/api/leagues/${code}`, boyan)).body.isMember, false);
    assert.equal((await api(`/api/leagues/${code}/join`, boyan, { method: "POST" })).body.result, "joined");
    const members = (await api(`/api/leagues/${code}`, ana)).body.members;
    assert.deepEqual(members.map(member => member.name).sort(), [ana, boyan]);
    assert.ok(members.find(member => member.name === boyan).id, "the owner gets the other members' ids");
    assert.ok((await api(`/api/leagues/${code}`, boyan)).body.members.every(member => member.id === null), "members don't");

    // The day's challenge: everyone sees the goal, only signed-in players have progress.
    const goal = (await api("/api/challenge")).body;
    assert.equal(goal.you, null);
    assert.ok(goal.target >= 1 && Date.parse(goal.endsAt) > Date.parse(goal.serverTime));
    assert.deepEqual((await api("/api/challenge", ana)).body.you, { progress: 0, completed: false, streak: 0, bestStreak: 0 });
    const challenged = { [ana]: [], [boyan]: [] };
    anaSocial.on("ChallengeCompleted", done => { challenged[ana].push(done); });
    boyanSocial.on("ChallengeCompleted", done => { challenged[boyan].push(done); });

    // Achievements: nothing yet, and what the league match brings is announced to open tabs.
    assert.equal((await api("/api/profile/achievements")).status, 401);
    const before = (await api("/api/profile/achievements", ana)).body;
    assert.ok(before.length >= 19 && before.every(item => item.progress === 0 && item.earnedAt === null));
    const announced = { [ana]: [], [boyan]: [] };
    anaSocial.on("AchievementsEarned", ids => { announced[ana].push(...ids); });
    boyanSocial.on("AchievementsEarned", ids => { announced[boyan].push(...ids); });

    // A league match: both queue with the code, play it out, and the season table counts it.
    const leagueHubs = await pair((hub, name) => hub.invoke("FindLeagueMatch", code, name, token(name)));
    // Premium reactions only for premium seats.
    await leagueHubs[0].invoke("SendReaction", "Crown");
    await assert.rejects(() => leagueHubs[1].invoke("SendReaction", "Crown"));
    const finished = await playOut(leagueHubs);
    assert.ok(finished[0].players.find(player => player.seat === finished[0].yourSeat).isPremium, "Ана's seat shows premium");
    await eventually(async () => (await api(`/api/leagues/${code}`, ana)).body.season.standings.length === 2, "the league standings");
    const season = (await api(`/api/leagues/${code}`, ana)).body.season.standings;
    assert.deepEqual(season.map(row => row.games), [1, 1]);
    assert.deepEqual(season.map(row => row.points), [2, 0], "a win is 2 points");

    await eventually(async () => announced[ana].includes("first-game") && announced[boyan].includes("first-game"), "the first achievements");
    const winner = season[0].name;
    assert.ok(announced[winner].includes("first-win"));
    assert.ok(!announced[winner === ana ? boyan : ana].includes("first-win"));
    const earned = (await api("/api/profile/achievements", winner)).body;
    assert.ok(earned.find(item => item.id === "first-win").earnedAt);
    assert.equal(earned.find(item => item.id === "santase-10").progress, 1);

    // Which goal it is depends on the date; these are the ones a single Santase match can complete for certain.
    if (["any-win", "santase-win"].includes(goal.id) && (await api("/api/challenge")).body.id === goal.id) {
        await eventually(async () => challenged[winner].length === 1, "the completed challenge");
        assert.deepEqual(challenged[winner][0], { id: goal.id, streak: 1 });
        assert.deepEqual((await api("/api/challenge", winner)).body.you, { progress: 1, completed: true, streak: 1, bestStreak: 1 });
        assert.equal((await api("/api/profile/achievements", winner)).body.find(item => item.id === "daily-7").progress, 1);
    }

    // A cup match (the server's cup schedule must have Santase open).
    const cups = (await api("/api/cups", ana)).body;
    assert.ok(cups.games.find(game => game.game === "santase").current, "a Santase cup is open");
    await playOut(await pair((hub, name) => hub.invoke("FindCupMatch", name, token(name))));
    await eventually(async () => (await api("/api/cups", ana)).body.games.find(game => game.game === "santase").standings.some(row => row.name === boyan), "the cup standings");
    const you = (await api("/api/cups", boyan)).body.games.find(game => game.game === "santase").you;
    assert.equal(you.name, boyan);
    assert.equal(you.games, 1);

    // Both matches are in each player's history.
    await eventually(async () => (await api("/api/profile/stats", boyan)).body.santase?.played === 2, "the profile stats");

    // Public pages: the seat and the lists carry a random address, and the owner decides who opens it.
    const anaPage = (await api("/api/profile", ana)).body.publicId;
    assert.equal(finished[0].players.find(player => player.name === ana).playerId, anaPage);
    assert.ok(anaPage !== anaId);
    assert.equal((await api("/api/friends", boyan)).body.friends[0].playerId, anaPage);
    const open = name => api(`/api/players/${anaPage}`, name);
    const setVisibility = async visibility =>
        assert.equal((await api("/api/profile/visibility", ana, { method: "PUT", body: JSON.stringify({ visibility }) })).status, 204);
    assert.equal((await open()).status, 401, "guests can't open pages");
    const shown = (await open(boyan)).body;
    assert.deepEqual([shown.name, shown.relation, shown.santase.played], [ana, "friends", 2]);
    const stranger = `Васил ${run}`;
    assert.equal((await open(stranger)).body.relation, "none");
    await setVisibility("friends");
    assert.deepEqual([(await open(boyan)).status, (await open(stranger)).status], [200, 404]);
    await setVisibility("nobody");
    assert.deepEqual([(await open(ana)).status, (await open(boyan)).status], [200, 404]);
    await setVisibility("players");

    // Notifications: hidden without a key on the server; with one, only real push services are accepted.
    const { pushKey } = (await api("/api/config")).body;
    if (pushKey) {
        const device = {
            endpoint: `https://web.push.apple.com/smoke-${run}`, auth: "BTBZMqHH6r4Tts7J_aSIgg", invites: true, messages: false, cups: true,
            p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4"
        };
        const push = (path, name, body, method = "POST") => api(`/api/push${path}`, name, { method, body: JSON.stringify(body) });
        assert.equal((await push("", undefined, device, "PUT")).status, 401);
        assert.equal((await push("", ana, { ...device, endpoint: "https://localhost/" }, "PUT")).status, 400);
        assert.equal((await push("", ana, { ...device, invites: false, cups: false }, "PUT")).status, 400);
        assert.equal((await push("", ana, device, "PUT")).status, 204);
        assert.deepEqual((await push("/status", ana, device)).body, { invites: true, messages: false, cups: true });
        assert.equal((await push("/status", boyan, device)).status, 204, "another player on the same browser sees them off");
        assert.equal((await push("/remove", ana, device)).status, 204);
        assert.equal((await push("/status", ana, device)).status, 204);
    }
    assert.deepEqual(await anaSocial.invoke("Notifiable"), []);

    // Taking premium away pauses the league; standings stay.
    await api("/api/dev/premium", ana, { method: "POST", body: JSON.stringify({ days: 0 }) });
    const paused = (await api(`/api/leagues/${code}`, boyan)).body;
    assert.equal(paused.active, false);
    assert.equal(paused.season.standings.length, 2);
    const hub = await santase();
    await assert.rejects(() => hub.invoke("FindLeagueMatch", code, boyan, token(boyan)));

    // A block ends the friendship: messages stop and the conversation is hidden from both.
    assert.equal((await api(`/api/blocks/${anaId}`, boyan, { method: "POST" })).status, 204);
    assert.equal((await open(boyan)).status, 404, "a block hides the page");
    await assert.rejects(() => anaSocial.invoke("SendMessage", boyanId, "Още ли си там?"), /само на приятели/);
    assert.deepEqual((await api("/api/messages", ana)).body, []);
    assert.equal((await api(`/api/messages/${boyanId}`, ana)).status, 404);
    // The data export still lists the messages the player sent or received.
    const exported = (await api("/api/profile/export", ana)).body;
    assert.deepEqual(exported.messages.map(message => message.text), ["Ще играеш ли довечера?"]);

    console.log("Accounts smoke passed.");
} finally {
    await Promise.allSettled(connections.map(hub => hub.stop()));
}
