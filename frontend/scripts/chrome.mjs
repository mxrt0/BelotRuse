// A small driver for headless Chrome over its debugging protocol, so browser checks need no extra package.
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const defaults = {
    win32: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    linux: "google-chrome"
};

async function connect(url) {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error("Chrome did not answer.")); });
    const waiting = new Map(), listeners = [];
    let next = 0;
    socket.onmessage = event => {
        const message = JSON.parse(event.data);
        if (!message.id) { listeners.forEach(listener => listener(message)); return; }
        const { resolve, reject } = waiting.get(message.id);
        waiting.delete(message.id);
        if (message.error) reject(new Error(message.error.message)); else resolve(message.result);
    };
    return {
        send: (method, params = {}) => new Promise((resolve, reject) => {
            waiting.set(++next, { resolve, reject });
            socket.send(JSON.stringify({ id: next, method, params }));
        }),
        on: listener => listeners.push(listener),
        close: () => socket.close()
    };
}

/** Starts Chrome with an empty profile. Every page gets its own cookies and storage. */
export async function launch() {
    const profile = await mkdtemp(join(tmpdir(), "kartarena-chrome-"));
    const chrome = spawn(process.env.CHROME_PATH ?? defaults[process.platform],
        ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars",
            // GitHub's runners may not allow Chrome's own sandbox; the pages are ours.
            ...(process.env.CI ? ["--no-sandbox"] : []), "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
    const address = await new Promise((resolve, reject) => {
        let output = "";
        chrome.on("error", reject);
        chrome.stderr.on("data", data => {
            output += data;
            const found = output.match(/ws:\/\/\S+/);
            if (found) resolve(found[0]);
        });
        setTimeout(() => reject(new Error("Chrome did not start.")), 20_000).unref();
    });
    const browser = await connect(address);

    return {
        async page({ width, height }) {
            const { browserContextId } = await browser.send("Target.createBrowserContext");
            const { targetId } = await browser.send("Target.createTarget", { url: "about:blank", browserContextId });
            const page = await connect(`${address.split("/devtools/")[0]}/devtools/page/${targetId}`);
            await Promise.all([page.send("Page.enable"), page.send("Runtime.enable"),
                page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 768 })]);
            const run = async expression => {
                const { result, exceptionDetails } = await page.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true });
                if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
                return result.value;
            };
            return {
                send: page.send, on: page.on, run,
                /** Waits until an expression is true in the page. */
                async until(expression, what, limit = 15_000) {
                    for (const end = Date.now() + limit; Date.now() < end; await delay(100))
                        if (await run(expression).catch(() => false)) return;
                    throw new Error(`Timed out waiting for ${what}: ${(await run("document.body.innerText")).slice(0, 300)}`);
                },
                close: () => browser.send("Target.disposeBrowserContext", { browserContextId })
            };
        },
        async close() {
            const gone = new Promise(resolve => chrome.once("exit", resolve));
            await browser.send("Browser.close").catch(() => chrome.kill());
            await gone;
            await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => { /* Left for the system to clean. */ });
        }
    };
}
