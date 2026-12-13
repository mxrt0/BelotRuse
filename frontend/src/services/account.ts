import { useSyncExternalStore } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { apiBase } from "./apiBase.ts";
import { loadConfig } from "./config.ts";
import { track } from "./monitoring.ts";
import { authErrorText, minPasswordLength, parseAccountConfig } from "./accountText.ts";
import { getSettings, isBlankRemote, mergeSettings, subscribeSettings, toSavedSettings, updateSettings } from "./settings.ts";
import type { GameKind, LeaderboardEntry, PlayerStats } from "./stats.ts";

// Optional accounts. Supabase Auth signs players in; our API keeps their profile (name and table
// settings). When the server reports accounts as off, nothing here loads and the site stays guest-only.

export type AccountStatus = "loading" | "off" | "guest" | "signedIn";

export interface AccountState {
    status: AccountStatus;
    email: string | null;
    displayName: string;
    /** The profile photo's address on our API, or null. */
    photo: string | null;
}

const listeners = new Set<() => void>();
let state: AccountState = { status: "loading", email: null, displayName: "", photo: null };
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
        const config = parseAccountConfig(await loadConfig());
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
        setState({ status: "guest", email: null, displayName: "", photo: null });
        return;
    }
    const firstLoad = accessToken === null || event === "SIGNED_IN";
    accessToken = session.access_token;
    if (!firstLoad) return; // A token refresh needs no new profile.
    try {
        const profile = await request<{ displayName: string; settings: unknown; photo: string | null }>("GET");
        const displayName = profile.displayName || pendingName;
        pendingName = "";
        if (isBlankRemote(profile.settings) || displayName !== profile.displayName) {
            if (!isBlankRemote(profile.settings)) updateSettings(mergeSettings(getSettings(), profile.settings));
            await saveNow(displayName);
        } else updateSettings(mergeSettings(getSettings(), profile.settings));
        setState({ status: "signedIn", email: session.user.email ?? null, displayName, photo: profile.photo ?? null });
    } catch {
        // The profile could not load (for example the database is waking up); stay signed in with local settings.
        setState({ status: "signedIn", email: session.user.email ?? null });
    }
}

async function request<T>(method: "GET" | "PUT", body?: unknown): Promise<T> {
    const response = await fetch(`${apiBase}/api/profile`, {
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
    track("signed_up");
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

/** The current sign-in token, for the game hubs to show the player's photo on their seat. Null for guests. */
export function getAccessToken(): string | null {
    return state.status === "signedIn" ? accessToken : null;
}

/** Uploads an already-prepared square photo. Returns an error message, or null on success. */
export async function uploadPhoto(photo: Blob): Promise<string | null> {
    if (!accessToken) return "Влезте в профила си.";
    try {
        const response = await fetch(`${apiBase}/api/profile/photo`, {
            method: "PUT",
            headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": photo.type || "application/octet-stream" },
            body: photo
        });
        if (response.status === 413) return "Снимката е твърде голяма.";
        if (!response.ok) return "Снимката не можа да се запази. Опитайте с друга.";
        const { photo: address } = await response.json() as { photo: string };
        setState({ photo: address });
        return null;
    } catch {
        return authErrorText({ name: "TypeError" });
    }
}

export async function removePhoto(): Promise<string | null> {
    if (!accessToken) return "Влезте в профила си.";
    try {
        const response = await fetch(`${apiBase}/api/profile/photo`, { method: "DELETE", headers: { Authorization: `Bearer ${accessToken}` } });
        if (!response.ok) return "Снимката не можа да се премахне.";
        setState({ photo: null });
        return null;
    } catch {
        return authErrorText({ name: "TypeError" });
    }
}

/** Checks the current password with Supabase, then sets the new one. Returns an error message, or null on success. */
export async function changePassword(current: string, next: string): Promise<string | null> {
    if (!client || !state.email) return "Влезте в профила си.";
    if (next.length < minPasswordLength) return `Новата парола трябва да е поне ${minPasswordLength} знака.`;
    if (next === current) return "Новата парола трябва да е различна от сегашната.";
    const check = await client.auth.signInWithPassword({ email: state.email, password: current });
    if (check.error) return check.error.code === "invalid_credentials" ? "Сегашната парола е грешна." : authErrorText(check.error);
    const { error } = await client.auth.updateUser({ password: next });
    if (!error) return null;
    if (error.code === "same_password") return "Новата парола трябва да е различна от сегашната.";
    if (error.code === "reauthentication_needed") return "Влезте отново и опитайте пак.";
    return authErrorText(error);
}

/** Downloads everything the server keeps about the signed-in player as a JSON file. Returns false on failure. */
export async function downloadMyData(): Promise<boolean> {
    if (!accessToken) return false;
    try {
        const response = await fetch(`${apiBase}/api/profile/export`, { headers: { Authorization: `Bearer ${accessToken}` } });
        if (!response.ok) return false;
        const url = URL.createObjectURL(await response.blob());
        const link = Object.assign(document.createElement("a"), { href: url, download: "belotruse-data.json" });
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return true;
    } catch {
        return false;
    }
}

/** Deletes the account for good, then signs out on this device. Returns an error message, or null on success. */
export async function deleteAccount(): Promise<string | null> {
    if (!accessToken) return "Влезте в профила си.";
    try {
        const response = await fetch(`${apiBase}/api/profile`, { method: "DELETE", headers: { Authorization: `Bearer ${accessToken}` } });
        if (!response.ok) return "Профилът не беше изтрит. Опитайте отново.";
    } catch {
        return "Няма връзка със сървъра.";
    }
    clearTimeout(saveTimer);
    // The account no longer exists, so only this device's session is left to clear.
    await client?.auth.signOut({ scope: "local" });
    return null;
}

/** The signed-in player's totals and recent games, or null if they could not be loaded. */
export async function loadStats(): Promise<PlayerStats | null> {
    if (!accessToken) return null;
    try {
        const response = await fetch(`${apiBase}/api/profile/stats`, { headers: { Authorization: `Bearer ${accessToken}` } });
        return response.ok ? await response.json() as PlayerStats : null;
    } catch {
        return null;
    }
}

/** The public ranking for one game; signed-in players get their own row marked. Null on failure. */
export async function loadLeaderboard(game: GameKind): Promise<LeaderboardEntry[] | null> {
    try {
        const response = await fetch(`${apiBase}/api/leaderboard?game=${game}`,
            { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} });
        return response.ok ? await response.json() as LeaderboardEntry[] : null;
    } catch {
        return null;
    }
}

/** Asks a game hub to show this player's profile photo on their seat. Guests skip it, and failures are ignored. */
export function showPhotoOnSeat(hub: { invoke: (method: string, ...args: unknown[]) => Promise<unknown> } | null | undefined): void {
    const token = getAccessToken();
    if (hub && token) void hub.invoke("ShowPhoto", token).catch(() => undefined);
}
