import { useSyncExternalStore } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { authErrorText, parseAccountConfig } from "./accountText.ts";
import { getSettings, isBlankRemote, mergeSettings, subscribeSettings, toSavedSettings, updateSettings } from "./settings.ts";

// Optional accounts. Supabase Auth signs players in; our API keeps their profile (name and table
// settings). When the server reports accounts as off, nothing here loads and the site stays guest-only.

export type AccountStatus = "loading" | "off" | "guest" | "signedIn";

export interface AccountState {
    status: AccountStatus;
    email: string | null;
    displayName: string;
}

const api = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ?? "";
const listeners = new Set<() => void>();
let state: AccountState = { status: "loading", email: null, displayName: "" };
let client: SupabaseClient | null = null;
let accessToken: string | null = null;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let started = false;
let pendingName = ""; // The name typed at sign-up, saved once the new profile loads.

function setState(change: Partial<AccountState>) {
    state = { ...state, ...change };
    listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    void start();
    return () => { listeners.delete(listener); };
}

export function useAccount(): AccountState {
    return useSyncExternalStore(subscribe, () => state, () => state);
}

async function start() {
    if (started) return;
    started = true;
    try {
        const response = await fetch(`${api}/api/config`);
        const config = response.ok ? parseAccountConfig(await response.json()) : null;
        if (!config) { setState({ status: "off" }); return; }
        // Guests on a site without accounts never download the Supabase client.
        const { createClient } = await import("@supabase/supabase-js");
        client = createClient(config.supabaseUrl, config.publishableKey, {
            auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: "belotruse.auth" }
        });
        setState({ status: "guest" });
        client.auth.onAuthStateChange((event, session) => {
            // Supabase warns against awaiting its own calls inside this callback, so defer the work.
            setTimeout(() => void applySession(event, session), 0);
        });
    } catch {
        setState({ status: "off" });
    }
}

async function applySession(event: string, session: Session | null) {
    if (!session) {
        accessToken = null;
        clearTimeout(saveTimer);
        setState({ status: "guest", email: null, displayName: "" });
        return;
    }
    const firstLoad = accessToken === null || event === "SIGNED_IN";
    accessToken = session.access_token;
    if (!firstLoad) return; // A token refresh needs no new profile.
    try {
        const profile = await request<{ displayName: string; settings: unknown }>("GET");
        const displayName = profile.displayName || pendingName;
        pendingName = "";
        if (isBlankRemote(profile.settings) || displayName !== profile.displayName) {
            if (!isBlankRemote(profile.settings)) updateSettings(mergeSettings(getSettings(), profile.settings));
            await saveNow(displayName);
        } else updateSettings(mergeSettings(getSettings(), profile.settings));
        setState({ status: "signedIn", email: session.user.email ?? null, displayName });
    } catch {
        // The profile could not load (for example the database is waking up); stay signed in with local settings.
        setState({ status: "signedIn", email: session.user.email ?? null });
    }
}

async function request<T>(method: "GET" | "PUT", body?: unknown): Promise<T> {
    const response = await fetch(`${api}/api/profile`, {
        method,
        headers: { Authorization: `Bearer ${accessToken}`, ...(body ? { "Content-Type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined
    });
    if (!response.ok) throw new Error(`Profile request failed: ${response.status}`);
    return await response.json() as T;
}

async function saveNow(displayName = state.displayName) {
    if (!accessToken) return;
    await request("PUT", { displayName, settings: toSavedSettings(getSettings()) });
}

// While signed in, settings changes are saved about a second after the last one.
subscribeSettings(() => {
    if (state.status !== "signedIn") return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => void saveNow().catch(() => undefined), 1000);
});

export type AccountResult = { ok: true } | { ok: false; error: string };

export async function signIn(email: string, password: string): Promise<AccountResult> {
    if (!client) return { ok: false, error: authErrorText(null) };
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
    return error ? { ok: false, error: authErrorText(error) } : { ok: true };
}

export async function signUp(email: string, password: string, displayName: string): Promise<AccountResult> {
    if (!client) return { ok: false, error: authErrorText(null) };
    pendingName = displayName.trim().slice(0, 24);
    const { data, error } = await client.auth.signUp({ email: email.trim(), password });
    if (error) { pendingName = ""; return { ok: false, error: authErrorText(error) }; }
    // With email confirmation off, sign-up returns a session straight away.
    if (!data.session) return { ok: false, error: authErrorText({ code: "email_not_confirmed" }) };
    return { ok: true };
}

export async function signOut(): Promise<void> {
    clearTimeout(saveTimer);
    await client?.auth.signOut();
}

/** Saves a new display name to the account. Does nothing for guests or when the name is unchanged. */
export async function saveDisplayName(name: string): Promise<boolean> {
    const displayName = name.trim().slice(0, 24);
    if (!accessToken || displayName === state.displayName) return !!accessToken;
    try {
        await saveNow(displayName);
        setState({ displayName });
        return true;
    } catch {
        return false;
    }
}
