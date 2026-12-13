import { apiBase } from "./apiBase.ts";

const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

/**
 * Resolves once the API answers. The free host sleeps when nobody plays and takes up to a minute
 * to wake, so onWaking is called if the first answer takes longer than slowAfterMs (or fails).
 * Returns true if the server had to be woken.
 */
export async function waitUntilAwake(probe: () => Promise<boolean>, onWaking: () => void, {
    slowAfterMs = 1500, retryMs = 2000, wait = delay
}: { slowAfterMs?: number; retryMs?: number; wait?: (ms: number) => Promise<void> } = {}): Promise<boolean> {
    let attempt = probe();
    if (await Promise.race([attempt, wait(slowAfterMs).then(() => null)]) === true) return false;
    onWaking();
    while (!await attempt) {
        await wait(retryMs);
        attempt = probe();
    }
    return true;
}

const probeHealth = () => fetch(`${apiBase}/health`, { cache: "no-store", signal: AbortSignal.timeout(20_000) })
    .then(response => response.ok, () => false);

let awake = false;
let asleep = false;
let pending: Promise<boolean> | null = null;
const wakingListeners = new Set<() => void>();

export const serverAwake = () => awake;

/**
 * Starts waking the API (once per page) and calls onWaking if it is asleep, including when that
 * was already found out by an earlier call (the home page starts waking it before a game opens).
 */
export function wakeServer(onWaking?: () => void): Promise<boolean> {
    if (onWaking) {
        wakingListeners.add(onWaking);
        if (asleep && !awake) queueMicrotask(onWaking);
    }
    pending ??= waitUntilAwake(probeHealth, () => {
        asleep = true;
        wakingListeners.forEach(listener => listener());
    }).then(woken => { awake = true; return woken; });
    return pending;
}

export function stopWatchingWake(onWaking: () => void) {
    wakingListeners.delete(onWaking);
}
