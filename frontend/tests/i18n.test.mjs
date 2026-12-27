import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import en, { parts } from "../src/i18n/en/index.ts";
import { englishHtml } from "../scripts/site.ts";
import { chosenAddress, t, translate } from "../src/services/i18n.ts";

const src = new URL("../src/", import.meta.url);
const bulgarian = /[А-Яа-я]/;
// Whole pages with an English version of their own, texts the build reads before a language is known, and what isn't translated yet.
const separate = [/^i18n\//, /^services\/(i18n|brand|rulesPages)\.ts$/, /^components\/(legal|rules)\//];
const pending = [
    "components/BeloteLessonPage.tsx",
    "components/CupsPage.tsx",
    "components/FriendsPage.tsx",
    "components/LeaderboardPage.tsx",
    "components/LeaguesPage.tsx",
    "components/NotificationSettings.tsx",
    "components/PlayerPage.tsx",
    "components/PlayerProfile.tsx",
    "components/PremiumPage.tsx",
    "components/ProfileNote.tsx",
    "components/ProfilePage.tsx",
    "components/SocialLayer.tsx",
    "components/friends/ConversationSheet.tsx",
    "services/achievements.ts",
    "services/cupShare.ts",
    "services/leagues.ts",
    "services/legal.ts",
    "services/messages.ts",
    "services/photo.ts",
    "services/players.ts",
    "services/premium.ts",
    "services/push.ts",
    "services/ranks.ts",
    "services/reports.ts",
    "services/stats.ts"
];

const files = readdirSync(src, { recursive: true }).map(file => file.replaceAll("\\", "/"))
    .filter(file => /\.tsx?$/.test(file) && !separate.some(rule => rule.test(file)));

/** Every t() key in a file, and every Bulgarian text outside one. A line marked "bg-only" is left out. */
function read(file) {
    const text = readFileSync(new URL(file, src), "utf8"), keys = [], loose = [];
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const lines = text.split("\n");
    const visit = node => {
        if (ts.isCallExpression(node) && node.expression.getText() === "t") {
            const [key, params] = node.arguments;
            if (ts.isStringLiteralLike(key)) keys.push(key.text); else loose.push(`t(${key.getText()}) needs a plain text`);
            if (params) visit(params);
            return;
        }
        if ((ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)
            || ts.isJsxText(node) || ts.isRegularExpressionLiteral(node)) && bulgarian.test(node.text)) {
            const line = source.getLineAndCharacterOfPosition(node.getStart()).line;
            if (!lines[line].includes("bg-only")) loose.push(`${file}:${line + 1} ${node.text.trim()}`);
        }
        ts.forEachChild(node, visit);
    };
    visit(source);
    return { keys, loose };
}

const found = files.map(file => ({ file, ...read(file) }));
const used = new Set(found.flatMap(item => item.keys));
const placeholders = text => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort().join();

test("every Bulgarian text goes through t()", () => {
    assert.deepEqual(found.filter(item => !pending.includes(item.file)).flatMap(item => item.loose), []);
    assert.deepEqual(pending.filter(file => !found.some(item => item.file === file && item.loose.length)), [], "no longer pending");
});

/** What the C# can send to a player: every Bulgarian text except notifications (written on the server) and the name filter's words. */
function serverTexts() {
    const texts = new Set();
    for (const project of ["BelotRuse.Api", "BelotRuse.Game"]) {
        const folder = new URL(`../../backend/${project}/`, src);
        for (const file of readdirSync(folder, { recursive: true }).map(name => name.replaceAll("\\", "/"))) {
            if (!file.endsWith(".cs") || /^(bin|obj)\/|NameFilter\.cs$|PushNotifications\.cs$/.test(file)) continue;
            for (const line of readFileSync(new URL(file, folder), "utf8").split("\n")) {
                if (/^\s*(\/\/|\*)/.test(line) || line.includes("LookAlike(") || line.includes("\"админ\"")) continue;
                for (const [, text] of line.matchAll(/"((?:[^"\\]|\\.)*)"/g))
                    if (bulgarian.test(text)) texts.add(text.replace(/\{[^}]+\}/g, "{n}"));
            }
        }
    }
    return texts;
}
const fromCSharp = serverTexts();

test("everything the server writes has an English text", () => {
    assert.ok(fromCSharp.size > 60);
    assert.deepEqual([...fromCSharp].filter(text => !Object.hasOwn(en, text) && !Object.hasOwn(en, text.replace(/\d+/, "{n}"))), []);
    assert.deepEqual(Object.keys(parts.server).filter(key => !fromCSharp.has(key) && ![...fromCSharp].some(text => text.replace(/\d+/, "{n}") === key)), []);
});

test("every text has an English one, and no English one is left over", () => {
    assert.deepEqual([...used].filter(key => !Object.hasOwn(en, key)), []);
    assert.deepEqual(Object.keys(en).filter(key => !used.has(key) && !Object.hasOwn(parts.server, key)), []);
});

test("English texts keep their values, hold no Bulgarian and never call Ruse Russian", () => {
    const seen = new Set();
    for (const part of Object.values(parts)) for (const [key, value] of Object.entries(part)) {
        assert.ok(!seen.has(key), `${key} is there twice`);
        seen.add(key);
        for (const text of typeof value === "string" ? [value] : value.slice(1)) {
            assert.ok(text.trim(), key);
            assert.doesNotMatch(text, bulgarian, key);
            assert.doesNotMatch(text, /russian/i, key);
            const known = placeholders(key).split(",");
            for (const name of placeholders(text).split(",")) assert.ok(known.includes(name), `${key}: unknown {${name}}`);
        }
    }
});

test("texts are filled in, counted and told apart", () => {
    assert.equal(t("Остават {left} знака", { left: 3 }), "Остават 3 знака");
    assert.equal(t("Влез##account"), "Влез");
    assert.equal(t("{a}{b}", { a: null, b: false }), "");
    const words = { "{n} игри": ["n", "{n} game", "{n} games"] };
    assert.equal(translate(words, "{n} игри", { n: 1 }), "1 game");
    assert.equal(translate(words, "{n} игри", { n: 4 }), "4 games");
    assert.equal(translate(words, "toString"), undefined);
});

test("the address decides the language, unless the player chose the other one", () => {
    const at = (pathname, saved) => chosenAddress(saved, { pathname, search: "?a=1", hash: "#/cups" });
    for (const nothing of [null, undefined, "", "de"]) for (const path of ["/", "/en/"]) assert.equal(at(path, nothing), null);
    assert.equal(at("/", "en"), "/en/?a=1#/cups");
    assert.equal(at("/en/", "bg"), "/?a=1#/cups");
    assert.equal(at("/", "bg"), null);
    assert.equal(at("/en/", "en"), null);
    assert.equal(at("/pravila/belot/", "en"), null);
});

test("the English page has no Bulgarian and loads its texts before the app", () => {
    const html = englishHtml(readFileSync(new URL("../index.html", src), "utf8"), "/assets/en-1.js");
    assert.match(html, /<html lang="en">/);
    assert.ok(html.indexOf('defer src="/assets/en-1.js"') < html.indexOf('type="module"'));
    assert.throws(() => englishHtml("<html></html>", ""), /no/);
});
