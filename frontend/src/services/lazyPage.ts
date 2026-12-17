import { lazy } from "react";
import type { ComponentType } from "react";

// After a deploy the old hashed chunks are gone, so a tab opened before it fails to load the next page.
// Reloading once fetches the new build; the flag stops a reload loop if the chunk is missing for another reason.
export const reloadFlag = "belotruse_chunk_reload";

interface ReloadDeps {
    storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
    reload: () => void;
}

const isChunkError = (error: unknown) => error instanceof Error &&
    /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i.test(error.message);

/** Runs a page import; on a missing chunk reloads the page once (and never resolves), otherwise rethrows. */
export async function loadWithReload<T>(load: () => Promise<T>, deps: ReloadDeps): Promise<T> {
    try {
        const module = await load();
        deps.storage?.removeItem(reloadFlag);
        return module;
    } catch (error) {
        if (!isChunkError(error) || deps.storage?.getItem(reloadFlag)) throw error;
        deps.storage?.setItem(reloadFlag, "1");
        deps.reload();
        return new Promise<T>(() => { /* The page is reloading. */ });
    }
}

function browserDeps(): ReloadDeps {
    let storage: Storage | null = null;
    try { storage = window.sessionStorage; } catch { /* Storage blocked: reload without a guard is skipped below. */ }
    return { storage, reload: () => { if (storage) window.location.reload(); } };
}

/**
 * A page loaded on first use. The returned `preload` starts the same download early (the home page uses it),
 * so the browser fetches each chunk once.
 */
export function lazyPage<P extends object>(load: () => Promise<{ default: ComponentType<P> }>) {
    let pending: Promise<{ default: ComponentType<P> }> | null = null;
    const start = () => pending ??= loadWithReload(load, browserDeps()).catch(error => { pending = null; throw error; });
    return Object.assign(lazy(start), { preload: () => { void start().catch(() => undefined); } });
}
