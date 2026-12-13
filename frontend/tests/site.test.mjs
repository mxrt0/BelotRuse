import assert from "node:assert/strict";
import test from "node:test";
import { siteFiles, siteOrigin, siteTags } from "../scripts/site.ts";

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
        { property: "og:url", content: "https://belotruse.example/" },
        { property: "og:image", content: "https://belotruse.example/og-image.png" },
        { name: "twitter:image", content: "https://belotruse.example/og-image.png" }
    ]);
    const files = siteFiles("https://belotruse.example");
    assert.match(files["robots.txt"], /Sitemap: https:\/\/belotruse\.example\/sitemap\.xml/);
    assert.match(files["sitemap.xml"], /<loc>https:\/\/belotruse\.example\/<\/loc>/);
});
