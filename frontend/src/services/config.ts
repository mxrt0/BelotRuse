import { apiBase } from "./apiBase.ts";
import { retryDelay } from "./connection.ts";
import { wakeServer } from "./wakeup.ts";

let pending: Promise<unknown> | null = null;

/** GET /api/config, fetched once and shared by accounts and monitoring. Keeps trying until the server answers. */
export function loadConfig(): Promise<unknown> {
    pending ??= fetchConfig();
    return pending;
}

async function fetchConfig(): Promise<unknown> {
    for (let attempt = 0; ; attempt++) {
        try {
            const response = await fetch(`${apiBase}/api/config`);
            if (response.ok) return await response.json();
        } catch { /* Tried again below. */ }
        // The first failure is usually the free host still waking up.
        if (attempt === 0) await wakeServer();
        else await new Promise(resolve => setTimeout(resolve, retryDelay(attempt)));
    }
}
