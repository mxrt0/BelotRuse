// Runs axe-core's WCAG 2.2 A and AA rules over every page, on a phone and on a desktop, against a server with test
// accounts (see CLAUDE.md). Only what a machine can judge: keyboard use and reading order still need a person.
import { HubConnectionBuilder, LogLevel } from "@microsoft/signalr";
import { readFile } from "node:fs/promises";
import { launch } from "./chrome.mjs";

const base = (process.env.SMOKE_BASE_URL ?? "http://127.0.0.1:8080").replace(/\/$/, "");
const axe = await readFile(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const sizes = { phone: { width: 390, height: 844 }, desktop: { width: 1366, height: 768 } };
const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const verbose = process.argv.includes("--verbose");
const run = Math.random().toString(36).slice(2, 6);

/** Presses the last visible button or link with this text or label; a dialog's own comes before the page's. */
const press = text => `(() => {
    const root = [...document.querySelectorAll("[role=dialog]")].at(-1) ?? document;
    const found = [...root.querySelectorAll("button, a")].filter(item => item.checkVisibility() && !item.disabled &&
        [item.textContent.trim(), item.getAttribute("aria-label")].some(name => name?.startsWith(${JSON.stringify(text)}))).at(-1);
    found?.click();
    return !!found;
})()`;
const shows = text => `document.body.innerText.toLowerCase().includes(${JSON.stringify(text.toLowerCase())})`;

async function sitWithBots(page, game, seats) {
    await page.until(press("Създай маса"), "the create button");
    await page.until(shows("Публична маса"), "the create pop-up");
    await page.until(press("Създай маса"), "the pop-up's create button");
    for (let bot = 0; bot < seats; bot++) await page.until(press(game === "santase" ? "Нормален" : "Добави бот"), "the bot button");
    await page.until(shows("Започни"), "the start button");
}

// Each page: its address, a text that shows once it has loaded, and what to open first.
const guest = [
    ["#/", "Въпроси"], ["#/tables", "Маси"], ["#/belote", "Публични маси"], ["#/poker", "Публични маси"], ["#/santase", "Публични маси"],
    ["#/belote/rules", "Правила"], ["#/poker/rules", "Правила"], ["#/santase/rules", "Правила"], ["#/belote/learn", "Двама срещу двама"],
    ["#/cups", "Точки и награди"], ["#/leaderboard", "Класиране"], ["#/leagues", "Лиги"], ["#/premium", "Премиум"], ["#/friends", "Приятели"],
    ["#/profile", "Профил"], ["#/privacy", "поверителност"], ["#/terms", "Условия"], ["#/refunds", "Връщане"], ["#/cookies", "Бисквитки"]
].map(([hash, text]) => ({ name: hash, hash, text }));
// The same components in English: enough pages to find a label that is missing or doesn't match there.
const english = [
    ["#/", "Questions"], ["#/belote", "Public tables"], ["#/belote/rules", "What are Ruse rules?"], ["#/belote/learn", "Two against two"],
    ["#/cups", "Points and prizes"], ["#/premium", "Premium"], ["#/privacy", "This is a translation"]
].map(([hash, text]) => ({ name: `en/${hash}`, hash: `en/${hash}`, text })).concat(
    { name: "Belote table in English", hash: "en/#/belote?bots", text: "Bot", open: page => page.until(`document.querySelectorAll("[role=group] button, section button").length > 4`, "the table") });
const states = [
    { name: "menu", hash: "#/", text: "Въпроси", only: "phone", open: page => page.until(press("Меню"), "the menu button") },
    { name: "sign-in dialog", hash: "#/", text: "Въпроси", open: page => page.until(press("Вход"), "the sign-in button") },
    { name: "tables, choosing a game", hash: "#/tables", text: "Маси", open: page => page.until(`!!document.querySelector("[aria-label='Избери игра']") || (document.querySelector("main li button[aria-expanded], main section button[aria-expanded]")?.click(), false)`, "the game choice") },
    { name: "create table", hash: "#/belote?create", text: "Публична маса" },
    { name: "Belote lobby", hash: "#/belote", text: "Публични маси", open: page => sitWithBots(page, "belote", 3) },
    { name: "Belote table", hash: "#/belote?bots", text: "Бот", open: page => page.until(`document.querySelectorAll("[role=group] button, section button").length > 4`, "the table") },
    { name: "poker lobby", hash: "#/poker", text: "Публични маси", open: page => sitWithBots(page, "poker", 2) },
    { name: "poker table", hash: "#/poker", text: "Публични маси", open: async page => { await sitWithBots(page, "poker", 2); await page.until(press("Започни"), "the start button"); await page.until(shows("Fold"), "your turn", 30_000); } },
    { name: "Santase table", hash: "#/santase", text: "Публични маси", open: async page => { await sitWithBots(page, "santase", 1); await page.until(press("Започни"), "the start button"); await page.until(`!${shows("Започни")}`, "the table"); } }
];
// The end of a real game: two people go all in until one has the chips, then the page takes the first seat.
async function finishedPoker() {
    const hubs = await Promise.all([0, 1].map(async () => {
        const hub = new HubConnectionBuilder().withUrl(`${base}/hubs/poker`).configureLogging(LogLevel.Error).build();
        await hub.start();
        return hub;
    }));
    const { snapshot, token } = await hubs[0].invoke("CreateRoom", "Гост");
    await hubs[1].invoke("JoinRoom", snapshot.code, "Мария");
    await hubs[0].invoke("StartGame");
    for (let state; (state = await hubs[0].invoke("SyncRoom")).phase !== "Complete";) {
        const view = state.actorSeat === null ? null : await hubs[state.actorSeat].invoke("SyncRoom");
        if (!view || view.actorSeat !== view.yourSeat) await new Promise(resolve => setTimeout(resolve, 300));
        else if (view.canRaise) await hubs[view.yourSeat].invoke("Act", "Raise", view.maximumRaiseTo);
        else await hubs[view.yourSeat].invoke("Act", view.toCall ? "Call" : "Check", 0);
    }
    return { code: snapshot.code, token, close: () => Promise.all(hubs.map(hub => hub.stop())) };
}
states.push({ name: "end of a game", hash: "#/poker", text: "Публични маси", open: async page => {
    const game = await finishedPoker();
    await page.run(`sessionStorage.setItem("belotruse_poker_session", ${JSON.stringify(JSON.stringify({ code: game.code, token: game.token }))}), location.reload()`);
    await page.until(`!!document.querySelector("[role=dialog] footer") && ${shows("Реванш")}`, "the results", 30_000);
    await game.close();
} });
const signedIn = [
    { name: "own profile", hash: "#/profile", text: "Последни игри" },
    { name: "edit profile", hash: "#/profile?edit", text: "Кой вижда профила ти" },
    { name: "own friends", hash: "#/friends", text: "код" }
];

const problems = new Map();
let checked = 0;
const chrome = await launch();
const failures = [];

async function check(size, { name, hash, text, open }, account) {
    const page = await chrome.page(sizes[size]);
    try {
        // No animations, so nothing is measured halfway through a fade.
        await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
        await page.send("Page.addScriptToEvaluateOnNewDocument", { source: account
            ? `localStorage.setItem("belotruse.dev-account", ${JSON.stringify(account)})`
            : `sessionStorage.setItem("belotruse.guest-name", "Гост")` });
        await page.send("Page.navigate", { url: `${base}/${hash}` });
        await page.until(shows(text), `"${text}"`);
        await open?.(page);
        await new Promise(resolve => setTimeout(resolve, 700));
        // A button that was just enabled fades in; without transitions it is measured as it ends up.
        await page.run(`document.head.append(Object.assign(document.createElement("style"), { textContent: "* { transition: none !important }" }))`);
        await page.run(axe);
        const { violations, passes } = await page.run(`axe.run(document, { runOnly: ${JSON.stringify(tags)}, resultTypes: ["violations"] })
            .then(result => ({ passes: result.passes.length, violations: result.violations.map(item => ({ id: item.id, help: item.help,
                
                // A card's drawn "Q" is hidden from screen readers and read as "Дама Пика", which is what it should say.
                nodes: item.nodes.filter(node => item.id !== "label-content-name-mismatch" || !document.querySelector(node.target[0])?.querySelector(":scope > [aria-hidden=true]:only-child")).map(node => ({ html: node.html.slice(0, 200), why: node.any.concat(node.all, node.none).map(check => check.message).join("; ").slice(0, 220) })) })) }))`);
        if (passes < 5) throw new Error("axe found almost nothing to check.");
        checked++;
        for (const { id, help, nodes } of violations) for (const node of nodes) {
            const key = `${id}|${node.html}`;
            const known = problems.get(key) ?? { id, help, ...node, where: [] };
            known.where.push(`${name} (${size})`);
            problems.set(key, known);
        }
    } catch (error) { failures.push(`${name} (${size}): ${error.message}`); }
    finally { await page.close(); }
}

try {
    const jobs = Object.keys(sizes).flatMap(size => [
        ...[...guest, ...states, ...english].filter(item => !item.only || item.only === size).map(item => () => check(size, item)),
        ...signedIn.map(item => () => check(size, item, `Мария ${run}`))
    ]);
    // A few at a time: enough to be quick without starving the pages of processor time.
    await Promise.all(Array.from({ length: 5 }, async () => { for (let job; (job = jobs.shift());) await job(); }));
} finally { await chrome.close(); }

for (const { id, help, html, why, where } of [...problems.values()].sort((a, b) => a.id.localeCompare(b.id)))
    console.error(`${id}: ${help}\n  ${verbose ? where.join(", ") : `${where[0]}${where.length > 1 ? ` and ${where.length - 1} more` : ""}`}\n  ${html}\n  ${why}`);
failures.forEach(failure => console.error(failure));
if (problems.size || failures.length) { console.error(`${problems.size} accessibility problems, ${failures.length} pages not checked.`); process.exit(1); }
console.log(`Accessibility checks passed on ${checked} pages.`);
