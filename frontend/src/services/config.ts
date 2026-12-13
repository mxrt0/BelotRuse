import { apiBase } from "./apiBase.ts";

let pending: Promise<unknown> | null = null;

/** GET /api/config, fetched once and shared by accounts and monitoring. Resolves to null if it fails. */
export function loadConfig(): Promise<unknown> {
    pending ??= fetch(`${apiBase}/api/config`)
        .then(response => response.ok ? response.json() : null)
        .catch(() => null);
    return pending;
}
