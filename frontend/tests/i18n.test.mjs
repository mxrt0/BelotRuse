import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import en, { parts } from "../src/i18n/en/index.ts";
import { englishHtml, siteTags } from "../scripts/site.ts";
import { lesson as bulgarianLesson } from "../src/services/beloteLesson.ts";
import { chosenAddress, t, translate } from "../src/services/i18n.ts";

const src = new URL("../src/", import.meta.url);
const bulgarian = /[А-Яа-я]/;
// Whole pages with an English version of their own, texts the build reads before a language is known, and what isn't translated yet.
const separate = [/^i18n\//, /^services\/(i18n|brand|rulesPages)\.ts$/, /^components\/rules\/\w+Rules\.tsx$/, /^components\/legal\/\w+(Policy|OfUse)\.tsx$/];
const translatedPages = files => files.filter(file => /^components\/(legal|rules)\/en\//.test(file));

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
// The lesson's texts are data: everyText() looks each of them up.
const lessonTexts = [];
JSON.stringify(bulgarianLesson.steps, (key, value) => { if (typeof value === "string" && bulgarian.test(value)) lessonTexts.push(value); return value; });
const used = new Set([...found.flatMap(item => item.keys), ...lessonTexts]);
const placeholders = text => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort().join();

test("every Bulgarian text goes through t()", () => {
    assert.deepEqual(found.flatMap(item => item.loose), []);
});

/** The texts of a page, without its imports, class names and ids. */
function pageText(file) {
    const source = ts.createSourceFile(file, readFileSync(new URL(file, src), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX), texts = [];
    const visit = node => {
        if (ts.isImportDeclaration(node) || ts.isJsxAttribute(node) && /^(className|href|suit|cards|size)$/.test(node.name.getText())) return;
        if (ts.isStringLiteralLike(node) || ts.isJsxText(node) || ts.isNumericLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) texts.push(node.text);
        ts.forEachChild(node, visit);
    };
    visit(source);
    return texts.join(" ");
}

test("the English rules and legal pages carry the same numbers as the Bulgarian ones", () => {
    const pages = translatedPages(files);
    assert.equal(pages.length, 7);
    for (const page of pages) {
        const numbers = file => pageText(file).match(/\d+/g).sort().join(" ");
        assert.equal(numbers(page), numbers(page.replace("/en/", "/")), page);
        assert.doesNotMatch(pageText(page), /Russian/i, page);
    }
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
    assert.doesNotMatch(html, /noindex/);
    assert.match(html, /href="\/en\/manifest\.webmanifest"/);
    const tags = siteTags("https://site.test").map(tag => `<${tag.rel ? "link" : "meta"} ${Object.entries(tag).map(([name, value]) => `${name}="${value}"`).join(" ")}>`).join("\n");
    const live = englishHtml(readFileSync(new URL("../index.html", src), "utf8").replace("</head>", `${tags}</head>`), "");
    for (const tag of ['rel="canonical" href="https://site.test/en/"', 'property="og:url" content="https://site.test/en/"', 'property="og:image" content="https://site.test/og-image-en.png"',
        'hreflang="bg" href="https://site.test/"', 'hreflang="en" href="https://site.test/en/"']) assert.ok(live.includes(tag), tag);
    assert.throws(() => englishHtml("<html></html>", ""), /no/);
});
