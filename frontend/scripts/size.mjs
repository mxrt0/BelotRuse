// Fails when the first download of the home page grows past its limit. Run after a build.
// Raise the limit only for something every visitor needs at once; anything else belongs in a lazyPage chunk.
import { readFile } from "node:fs/promises";
import { brotliCompressSync } from "node:zlib";

const limits = { js: 97_000, css: 23_500 };
const dist = new URL("../dist/", import.meta.url);
const page = await readFile(new URL("index.html", dist), "utf8");
const files = [...page.matchAll(/(?:src|href)="\/(assets\/[^"]+\.(js|css))"/g)];
let failed = files.length === 0;
for (const kind of Object.keys(limits)) {
    let size = 0;
    for (const [, file, type] of files) if (type === kind) size += brotliCompressSync(await readFile(new URL(file, dist))).length;
    console.log(`${kind}: ${(size / 1000).toFixed(1)} KB of at most ${limits[kind] / 1000} KB compressed`);
    if (size === 0 || size > limits[kind]) failed = true;
}
if (failed) { console.error("The home page's first download is over its limit (or was not found)."); process.exit(1); }
