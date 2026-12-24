import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { createServer } from "vite";

// Renders the rules pages the way the build does (vite.config.ts) and checks that the numbers
// people search for are in the HTML itself, not only after JavaScript runs.
let server;
let renderRules;

before(async () => {
    server = await createServer({
        root: fileURLToPath(new URL("..", import.meta.url)),
        configFile: false, plugins: [react()], logLevel: "error", appType: "custom",
        server: { middlewareMode: true, hmr: false, ws: false }
    });
    ({ renderRules } = await server.ssrLoadModule("/src/prerender.tsx"));
});

after(async () => { await server?.close(); });

test("the Belote page has every section open, both rule sets and a link into the game", () => {
    const html = renderRules("belote");
    assert.match(html, /Правила на белота/);
    assert.match(html, /Класически правила — разлики/);
    for (const text of ["151", "44 : 0", "35 : 0"]) assert.ok(html.includes(text), `missing ${text}`);
    assert.match(html, /href="\/#\/belote"/);
    assert.match(html, /href="#rules-scoring"/);
    assert.doesNotMatch(html, /aria-expanded/);
});

test("the poker page links to the poker table", () => {
    const html = renderRules("poker");
    assert.match(html, /Texas Hold’em/);
    assert.match(html, /href="\/#\/poker"/);
});

test("the Santase page has the 66 table and links to the Santase table", () => {
    const html = renderRules("santase");
    assert.match(html, /Сантасе \(66\)/);
    for (const text of ["Шейсет и шест", "Затваряне", "11 точки", "+10"]) assert.ok(html.includes(text), `missing ${text}`);
    assert.match(html, /href="\/#\/santase"/);
});

test("each game answers its own questions at the end of its rules page", () => {
    for (const [game, text] of [["belote", "Влизат ли мачовете в рейтинга?"], ["poker", "Играе ли се с истински пари?"], ["santase", "Какво е сантасе?"]]) {
        const html = renderRules(game);
        assert.match(html, /id="rules-faq"/);
        assert.ok(html.includes(text), `missing ${text}`);
    }
});
