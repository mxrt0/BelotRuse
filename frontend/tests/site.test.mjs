import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { brandHtml, siteFiles, siteOrigin, siteTags, staticPageHtml, webManifest } from "../scripts/site.ts";

test("without a site address the build adds no absolute links and no sitemap", () => {
    assert.deepEqual(siteTags(undefined), []);
    assert.deepEqual(siteTags("not a url"), []);
    assert.deepEqual(Object.keys(siteFiles("")), ["robots.txt"]);
    assert.equal(siteFiles("")["robots.txt"], "User-agent: *\nAllow: /\n");
});

test("a site address becomes the canonical link, share image and sitemap", () => {
    assert.equal(siteOrigin(" https://belotruse.example/some/path "), "https://belotruse.example");
    assert.deepEqual(siteTags("https://belotruse.example/"), [
        { rel: "canonical", href: "https://belotruse.example/" },
        { rel: "alternate", hreflang: "bg", href: "https://belotruse.example/" },
        { rel: "alternate", hreflang: "en", href: "https://belotruse.example/en/" },
        { rel: "alternate", hreflang: "x-default", href: "https://belotruse.example/en/" },
        { property: "og:url", content: "https://belotruse.example/" },
        { property: "og:image", content: "https://belotruse.example/og-image.png" },
        { name: "twitter:image", content: "https://belotruse.example/og-image.png" }
    ]);
    const files = siteFiles("https://belotruse.example");
    assert.match(files["robots.txt"], /Sitemap: https:\/\/belotruse\.example\/sitemap\.xml/);
    assert.match(files["sitemap.xml"], /<loc>https:\/\/belotruse\.example\/<\/loc>/);
});

test("the sitemap lists the pre-rendered pages after the home pages, each with its other language", () => {
    const sitemap = siteFiles("https://belotruse.example", [{ bg: "/pravila/belot/", en: "/en/rules/belote/" }])["sitemap.xml"];
    const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
    assert.deepEqual(locations, ["/", "/en/", "/pravila/belot/", "/en/rules/belote/"].map(path => `https://belotruse.example${path}`));
    assert.equal(sitemap.match(/hreflang="en" href="https:\/\/belotruse\.example\/en\/rules\/belote\/"/g).length, 2);
});

test("a static page gets its own title, description and canonical link, the app's CSS and no app JavaScript", () => {
    const index = '<head><script type="module" src="/assets/index-1.js"></script><link rel="stylesheet" crossorigin href="/assets/index-1.css"></head>';
    const page = { path: "/pravila/belot/", title: "Правила \"белот\"", description: "Всичко <важно>", twins: { bg: "/pravila/belot/", en: "/en/rules/belote/" } };
    const html = staticPageHtml(index, page, "<main>body</main>", "https://belotruse.example");
    assert.match(html, /<html lang="bg">/);
    assert.match(html, /<title>Правила &quot;белот&quot;<\/title>/);
    assert.match(html, /<meta name="description" content="Всичко &lt;важно>" \/>/);
    assert.match(html, /<link rel="canonical" href="https:\/\/belotruse\.example\/pravila\/belot\/" \/>/);
    assert.match(html, /<link rel="alternate" hreflang="en" href="https:\/\/belotruse\.example\/en\/rules\/belote\/" \/>/);
    const english = staticPageHtml(index, { ...page, path: page.twins.en }, "", "https://belotruse.example");
    assert.match(english, /<html lang="en">/);
    assert.match(english, /og:image" content="https:\/\/belotruse\.example\/og-image-en\.png"/);
    assert.match(html, /<link rel="stylesheet" crossorigin href="\/assets\/index-1\.css">/);
    assert.match(html, /<div id="root"><main>body<\/main><\/div>/);
    assert.doesNotMatch(html, /<script/);
    assert.doesNotMatch(staticPageHtml(index, page, "", ""), /canonical|og:url|og:image/);
});

test("the brand fills index.html, the manifest and the pre-rendered pages", async () => {
    const { brand } = await import("../src/services/brand.ts");
    const { readFile } = await import("node:fs/promises");
    const index = await readFile(new URL("../index.html", import.meta.url), "utf8");
    assert.doesNotMatch(index, new RegExp(brand.name), "index.html should use %BRAND_NAME%, not the name itself");
    const filled = brandHtml(index);
    assert.doesNotMatch(filled, /%BRAND_/);
    assert.match(filled, new RegExp(`<title>${brand.title}</title>`));

    const manifest = JSON.parse(webManifest());
    assert.equal(manifest.name, brand.name);
    assert.equal(manifest.display, "standalone");
    assert.equal(JSON.parse(webManifest("en")).start_url, "/en/");
    for (const size of ["192x192", "512x512"])
        assert.ok(manifest.icons.some(icon => icon.type === "image/png" && icon.sizes === size), `a ${size} PNG icon`);
    assert.ok(manifest.icons.some(icon => icon.purpose === "maskable"));

    const page = staticPageHtml("", { path: "/pravila/x/", title: "T", description: "D", twins: { bg: "/pravila/x/", en: "/en/rules/x/" } }, "", "");
    assert.match(page, new RegExp(`og:site_name" content="${brand.name}"`));
});

test("the static site's security policy lets every Paddle host the API allows through", () => {
    const root = new URL("../../", import.meta.url);
    const policy = readFileSync(new URL("render.yaml", root), "utf8").match(/name: Content-Security-Policy\s+value: "([^"]+)"/)[1];
    const directive = name => policy.split("; ").find(part => part.startsWith(name + " ")) ?? "";
    const billing = readFileSync(new URL("backend/BelotRuse.Api/Billing/Paddle.cs", root), "utf8");
    for (const [property, name] of [["ScriptOrigins", "script-src"], ["AssetOrigins", "style-src"], ["FrameOrigins", "frame-src"]]) {
        const hosts = billing.match(new RegExp(property + " => .*"))[0].match(/https:\/\/[a-z.-]+/g);
        assert.ok(hosts.length > 0);
        for (const host of hosts) assert.ok(directive(name).split(" ").includes(host), `${name} is missing ${host}`);
    }
});
