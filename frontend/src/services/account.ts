import type { AchievementProgress } from "./achievements.ts";
import type { ProfileVisibility } from "./players.ts";
import { useSyncExternalStore } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { apiBase } from "./apiBase.ts";
import { loadConfig } from "./config.ts";
import { retryDelay } from "./connection.ts";
import { track } from "./monitoring.ts";
import { authErrorText, devNameMax, devToken, minPasswordLength, parseAccountConfig, wantsDevAccounts } from "./accountText.ts";
import { authReturnUrl, cleanAuthUrl, confirmMarker, googleMarker, hasPasswordLogin, nameFromProfile, readAuthRedirect, resetMarker } from "./authRedirect.ts";
import { getSettings, isBlankRemote, mergeSettings, subscribeSettings, toSavedSettings, updateSettings } from "./settings.ts";
import type { GameKind, LeaderboardEntry, PlayerStats } from "./stats.ts";
import { fromServer, homePath, t } from "./i18n.ts";

// Optional accounts. Supabase Auth signs players in; our API keeps their profile (name and table
// settings). When the server reports accounts as off, nothing here loads and the site stays guest-only.

export type AccountStatus = "loading" | "off" | "guest" | "signedIn";

/**
 * What to show after a sign-in, reset or confirmation link brings the player back: the new-password form, or why the
 * link failed. "confirmed" is a confirmation link opened in another browser: the email is confirmed, but only the
 * browser that signed up can be signed in by the link.
 */
export type AuthPrompt = "none" | "newPassword" | "resetFailed" | "signInFailed" | "confirmed" | "confirmFailed";

export interface AccountState {
    status: AccountStatus;
    email: string | null;
    displayName: string;
    /** The profile photo's address on our API, or null. */
    photo: string | null;
    /** False for accounts that only sign in with Google: they have no password to change. */
    passwordLogin: boolean;
    /** Google sign-in is turned on in Supabase. */
    google: boolean;
    prompt: AuthPrompt;
    /** Test accounts (development and CI): sign-in takes only a name, nothing is saved past a server restart. */
    dev: boolean;
    /** Premium is active (paid or a cup prize); the server decides, this only unlocks the menus. */
    premium: boolean;
    /** The address of the player's own page (#/player); null until the profile has loaded. */
    publicId: string | null;
    /** Who may open that page; null when never chosen (then every signed-in player may, and ProfileNote says so once). */
    visibility: ProfileVisibility | null;
    /** When the name can next be changed; null when it can be now. */
    nameChangeAt: string | null;
}

const listeners = new Set<() => void>();
let state: AccountState = { status: "loading", email: null, displayName: "", photo: null, passwordLogin: true, google: false, prompt: "none", premium: false, dev: false, publicId: null, visibility: null, nameChangeAt: null };
let client: SupabaseClient | null = null;
let accessToken: string | null = null;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let started = false;
// Set once the saved profile has loaded. Until then nothing is saved, or this browser's settings would replace the account's.
let profileLoaded = false;
let profileRetry: ReturnType<typeof setTimeout> | undefined;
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
        const raw = await loadConfig();
        if (wantsDevAccounts(raw)) {
            setState({ status: "guest", dev: true });
            const saved = localStorage.getItem(devKey);
            if (saved) await devSignIn(saved);
            return;
        }
        const config = parseAccountConfig(raw);
        if (!config) { setState({ status: "off" }); return; }
        // Guests on a site without accounts never download the Supabase client.
        const { createClient } = await import("@supabase/supabase-js");
        const redirect = readAuthRedirect(window.location.href);
        const hadCode = new URL(window.location.href).searchParams.has("code");
        // PKCE: reset and Google links come back with ?code=… in the query, which leaves the hash routes alone.
        client = createClient(config.supabaseUrl, config.publishableKey, {
            auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce", storageKey: "belotruse.auth" }
        });
        setState({ status: "guest" });
        client.auth.onAuthStateChange((event, session) => {
            // Supabase warns against awaiting its own calls inside this callback, so defer the work.
            setTimeout(() => void applySession(event, session), 0);
        });
        void loadProviders(config.supabaseUrl, config.publishableKey);
        // getSession waits for the client to finish reading the link. A successful exchange removes the code;
        // one that is still there was opened in another browser (the verifier lives in this one) or had expired.
        const { data } = await client.auth.getSession();
        const failed = redirect.failed || (hadCode && new URL(window.location.href).searchParams.has("code"));
        // Someone already signed in who opens an old confirmation link has nothing left to do.
        if (failed && !(redirect.confirm && data.session)) setState({ prompt: redirect.reset ? "resetFailed" : !redirect.confirm ? "signInFailed" : redirect.failed ? "confirmFailed" : "confirmed" });
        const clean = cleanAuthUrl(window.location.href);
        if (clean) window.history.replaceState(window.history.state, "", clean);
    } catch {
        setState({ status: "off" });
    }
}

/** Asks Supabase which sign-in methods are on, so the Google button only shows once it works. */
async function loadProviders(url: string, key: string) {
    try {
        const response = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
        if (!response.ok) return;
        const settings = await response.json() as { external?: { google?: boolean } };
        setState({ google: settings.external?.google === true });
    } catch {
        // Without the answer the site simply offers email sign-in.
    }
}

async function applySession(event: string, session: Session | null) {
    if (!session) {
        accessToken = null;
        forgetProfile();
        // The first event for a guest is INITIAL_SESSION, which must not hide a "link failed" prompt.
        setState({ status: "guest", email: null, displayName: "", photo: null, passwordLogin: true, premium: false, publicId: null, visibility: null, ...(event === "SIGNED_OUT" ? { prompt: "none" as const } : {}) });
        return;
    }
    if (event === "PASSWORD_RECOVERY") setState({ prompt: "newPassword" });
    const firstLoad = accessToken === null || event === "SIGNED_IN";
    accessToken = session.access_token;
    if (event === "USER_UPDATED" || firstLoad) setState({ passwordLogin: hasPasswordLogin(session.user.app_metadata) });
    if (!firstLoad) return; // A token refresh needs no new profile.
    await loadSignedIn(session.user.email ?? null, nameFromProfile(session.user.user_metadata));
}

// A test account's name, kept so a reload stays signed in. Written only when the server runs test accounts.
const devKey = "belotruse.dev-account";

/** Signs in with a test account: just a name. Only when the server runs test accounts. */
export async function devSignIn(name: string): Promise<AccountResult> {
    const trimmed = name.trim();
    if (!state.dev) return { ok: false, error: authErrorText(null) };
    if (!trimmed || trimmed.length > devNameMax) return { ok: false, error: t("Име до {devNameMax} знака.", { devNameMax }) };
    accessToken = devToken(trimmed);
    pendingName = trimmed;
    localStorage.setItem(devKey, trimmed);
    setState({ passwordLogin: false }); // Test accounts have no password to change.
    await loadSignedIn(null, trimmed);
    return { ok: true };
}

/** After any sign-in: the profile (and a first name for a new account), settings and premium. */
async function loadSignedIn(email: string | null, fallbackName: string, attempt = 0) {
    if (attempt === 0) forgetProfile();
    void refreshPremium();
    try {
        const profile = await request<{ displayName: string; settings: unknown; photo: string | null; publicId?: string; visibility?: ProfileVisibility | null; nameChangeAt?: string | null }>("GET");
        if (accessToken === null) return; // Signed out while it loaded.
        // A new account starts with the name typed at sign-up or the one on the Google profile; the server makes it fit its rules.
        let displayName = profile.displayName;
        const wanted = pendingName || fallbackName;
        pendingName = "";
        const blank = isBlankRemote(profile.settings);
        if (!blank) updateSettings(mergeSettings(getSettings(), profile.settings));
        profileLoaded = true;
        if (blank || !displayName) {
            // A failed save is made up for by the next change of a setting.
            try { displayName = await saveNow(displayName || wanted) || displayName; } catch { /* Tried again later. */ }
        }
        setState({ status: "signedIn", email, displayName, photo: profile.photo ?? null, publicId: profile.publicId ?? null, visibility: profile.visibility ?? null, nameChangeAt: profile.nameChangeAt ?? null });
    } catch {
        if (accessToken === null) return;
        // The profile could not load (for example the database is waking up): stay signed in with local settings and try again.
        setState({ status: "signedIn", email });
        profileRetry = setTimeout(() => { if (accessToken !== null) void loadSignedIn(email, fallbackName, attempt + 1); }, retryDelay(attempt + 1));
    }
}

function forgetProfile() {
    profileLoaded = false;
    clearTimeout(profileRetry);
    clearTimeout(saveTimer);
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

/** Saves the settings and returns the account's name. The one sent counts only for an account that has none yet. */
async function saveNow(displayName = state.displayName): Promise<string | undefined> {
    if (!accessToken) return;
    return (await request<{ displayName: string }>("PUT", { displayName, settings: toSavedSettings(getSettings()) })).displayName;
}

// While signed in, settings changes are saved about a second after the last one.
subscribeSettings(() => {
    if (state.status !== "signedIn" || !profileLoaded) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => void saveNow().catch(() => undefined), 1000);
});

export type AccountResult = { ok: true } | { ok: false; error: string };
/** "confirm": Supabase waits for the player to open the link it emailed them. */
export type SignInResult = AccountResult | { ok: "confirm" };

export async function signIn(email: string, password: string): Promise<SignInResult> {
    if (!client) return { ok: false, error: authErrorText(null) };
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
    if (error?.code === "email_not_confirmed") return { ok: "confirm" };
    return error ? { ok: false, error: authErrorText(error) } : { ok: true };
}

export async function signUp(email: string, password: string, displayName: string): Promise<SignInResult> {
    if (!client) return { ok: false, error: authErrorText(null) };
    pendingName = displayName.trim().slice(0, 24);
    // The name also goes with the account, because the confirmation link opens a new page, maybe on another device.
    const { data, error } = await client.auth.signUp({
        email: email.trim(), password, options: { data: { name: pendingName }, emailRedirectTo: authReturnUrl(window.location.origin + homePath, confirmMarker) }
    });
    if (error) { pendingName = ""; return { ok: false, error: authErrorText(error) }; }
    // With "Confirm email" on there is no session until the link is opened. An address that already has an account gets
    // the same answer and no email, so the form never reveals who has one; it is not a sign-up either.
    if (!data.session) {
        pendingName = "";
        if (data.user?.identities?.length) track("signed_up");
        return { ok: "confirm" };
    }
    track("signed_up");
    return { ok: true };
}

/** Sends the confirmation email again. */
export async function resendConfirmation(email: string): Promise<AccountResult> {
    if (!client) return { ok: false, error: authErrorText(null) };
    const { error } = await client.auth.resend({ type: "signup", email: email.trim(), options: { emailRedirectTo: authReturnUrl(window.location.origin + homePath, confirmMarker) } });
    return error ? { ok: false, error: authErrorText(error) } : { ok: true };
}

/** Leaves for Google's sign-in page; Supabase brings the player back to the site's root. */
export async function signInWithGoogle(): Promise<AccountResult> {
    if (!client) return { ok: false, error: authErrorText(null) };
    const { error } = await client.auth.signInWithOAuth({ provider: "google", options: { redirectTo: authReturnUrl(window.location.origin + homePath, googleMarker) } });
    if (error) return { ok: false, error: authErrorText(error) };
    track("google_sign_in");
    return { ok: true };
}

/** Emails a reset link. Succeeds for unknown addresses too, so the form never reveals who has an account. */
export async function sendPasswordReset(email: string): Promise<AccountResult> {
    if (!client) return { ok: false, error: authErrorText(null) };
    const { error } = await client.auth.resetPasswordForEmail(email.trim(), { redirectTo: authReturnUrl(window.location.origin + homePath, resetMarker) });
    if (error && error.code !== "user_not_found") return { ok: false, error: authErrorText(error) };
    return { ok: true };
}

/** Sets the password after a reset link signed the player in. Returns an error message, or null on success. */
export async function setNewPassword(next: string): Promise<string | null> {
    if (!client || state.status !== "signedIn") return t("Линкът за смяна на паролата е изтекъл. Поискай нов.");
    if (next.length < minPasswordLength) return t("Паролата трябва да е поне {minPasswordLength} знака.", { minPasswordLength });
    const { error } = await client.auth.updateUser({ password: next });
    if (!error) { setState({ prompt: "none" }); return null; }
    if (error.code === "same_password") return t("Новата парола трябва да е различна от старата.");
    return authErrorText(error);
}

export function closeAuthPrompt(): void {
    setState({ prompt: "none" });
}

/** This device stops getting the player's notifications. Loaded only if it has any, and never holds up signing out. */
async function stopNotifications(): Promise<void> {
    try {
        if (!await navigator.serviceWorker?.getRegistration("/")) return;
        const { forgetDevice } = await import("./push.ts");
        await Promise.race([forgetDevice(), new Promise(resolve => setTimeout(resolve, 3000))]);
    } catch { /* Signing out matters more. */ }
}

export async function signOut(): Promise<void> {
    clearTimeout(saveTimer);
    await stopNotifications();
    if (state.dev) { devSignOut(); return; }
    await client?.auth.signOut();
}

function devSignOut() {
    localStorage.removeItem(devKey);
    accessToken = null;
    forgetProfile();
    setState({ status: "guest", email: null, displayName: "", photo: null, premium: false });
}

export type NameProblem = "length" | "notAllowed" | "taken" | "tooSoon" | "failed";

/** Changes the account's name, once in 30 days. The server checks everything; returns what was wrong, or null once it is saved. */
export async function changeDisplayName(name: string): Promise<NameProblem | null> {
    if (!accessToken || !profileLoaded) return "failed";
    try {
        const response = await fetch(`${apiBase}/api/profile/name`, {
            method: "PUT",
            headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
            body: JSON.stringify({ name })
        });
        if (![200, 400, 409].includes(response.status)) return "failed";
        const answer = await response.json() as { displayName: string; nameChangeAt: string | null; problem: NameProblem | null };
        setState({ displayName: answer.displayName, nameChangeAt: answer.nameChangeAt });
        return answer.problem ?? null;
    } catch {
        return "failed";
    }
}

/** Saves who may open the player's page. */
export async function saveVisibility(visibility: ProfileVisibility): Promise<boolean> {
    if (!accessToken) return false;
    try {
        const response = await fetch(`${apiBase}/api/profile/visibility`, {
            method: "PUT",
            headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
            body: JSON.stringify({ visibility })
        });
        if (response.ok) setState({ visibility });
        return response.ok;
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
    if (!accessToken) return t("Влез в профила си.");
    try {
        const response = await fetch(`${apiBase}/api/profile/photo`, {
            method: "PUT",
            headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": photo.type || "application/octet-stream" },
            body: photo
        });
        if (response.status === 413) return t("Снимката е твърде голяма.");
        if (!response.ok) return t("Снимката не можа да се запази. Опитай с друга.");
        const { photo: address } = await response.json() as { photo: string };
        setState({ photo: address });
        return null;
    } catch {
        return authErrorText({ name: "TypeError" });
    }
}

export async function removePhoto(): Promise<string | null> {
    if (!accessToken) return t("Влез в профила си.");
    try {
        const response = await fetch(`${apiBase}/api/profile/photo`, { method: "DELETE", headers: { Authorization: `Bearer ${accessToken}` } });
        if (!response.ok) return t("Снимката не можа да се премахне.");
        setState({ photo: null });
        return null;
    } catch {
        return authErrorText({ name: "TypeError" });
    }
}

/** Checks the current password with Supabase, then sets the new one. Returns an error message, or null on success. */
export async function changePassword(current: string, next: string): Promise<string | null> {
    if (!client || !state.email) return t("Влез в профила си.");
    if (next.length < minPasswordLength) return t("Новата парола трябва да е поне {minPasswordLength} знака.", { minPasswordLength });
    if (next === current) return t("Новата парола трябва да е различна от сегашната.");
    const check = await client.auth.signInWithPassword({ email: state.email, password: current });
    if (check.error) return check.error.code === "invalid_credentials" ? t("Сегашната парола е грешна.") : authErrorText(check.error);
    const { error } = await client.auth.updateUser({ password: next });
    if (!error) return null;
    if (error.code === "same_password") return t("Новата парола трябва да е различна от сегашната.");
    if (error.code === "reauthentication_needed") return t("Влез отново и опитай пак.");
    return authErrorText(error);
}

/** Downloads everything the server keeps about the signed-in player as a JSON file. Returns false on failure. */
export async function downloadMyData(): Promise<boolean> {
    if (!accessToken) return false;
    try {
        const response = await fetch(`${apiBase}/api/profile/export`, { headers: { Authorization: `Bearer ${accessToken}` } });
        if (!response.ok) return false;
        const url = URL.createObjectURL(await response.blob());
        const link = Object.assign(document.createElement("a"), { href: url, download: "my-data.json" });
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return true;
    } catch {
        return false;
    }
}

/** Asks the server whether premium is active, after sign-in and after a checkout. */
export async function refreshPremium(): Promise<boolean> {
    if (!accessToken) return false;
    try {
        const response = await fetch(`${apiBase}/api/billing`, { headers: { Authorization: `Bearer ${accessToken}` } });
        if (!response.ok) return state.premium;
        const billing = await response.json() as { premium?: { active?: boolean } | null };
        setState({ premium: billing.premium?.active === true });
    } catch {
        // Keep what was known.
    }
    return state.premium;
}

/** Deletes the account for good, then signs out on this device. Returns an error message, or null on success. */
export async function deleteAccount(): Promise<string | null> {
    if (!accessToken) return t("Влез в профила си.");
    try {
        const response = await fetch(`${apiBase}/api/profile`, { method: "DELETE", headers: { Authorization: `Bearer ${accessToken}` } });
        if (response.status === 409) return t("Абонаментът за премиум още е активен. Откажи го от страницата „Премиум“ и после изтрий профила.");
        if (!response.ok) return t("Профилът не беше изтрит. Опитай отново.");
    } catch {
        return t("Няма връзка със сървъра.");
    }
    clearTimeout(saveTimer);
    await stopNotifications();
    // The account no longer exists, so only this device's session is left to clear.
    if (state.dev) devSignOut();
    else await client?.auth.signOut({ scope: "local" });
    return null;
}

/** The signed-in player's totals and recent games, or null if they could not be loaded. */
export async function loadStats(): Promise<PlayerStats | null> {
    if (!accessToken) return null;
    try {
        const response = await fetch(`${apiBase}/api/profile/stats`, { headers: { Authorization: `Bearer ${accessToken}` } });
        return response.ok ? fromServer(await response.json() as PlayerStats) : null;
    } catch {
        return null;
    }
}

/** The signed-in player's achievements with their progress; null on failure. */
export async function loadAchievements(): Promise<AchievementProgress[] | null> {
    if (!accessToken) return null;
    try {
        const response = await fetch(`${apiBase}/api/profile/achievements`, { headers: { Authorization: `Bearer ${accessToken}` } });
        return response.ok ? await response.json() as AchievementProgress[] : null;
    } catch {
        return null;
    }
}

/** The public ranking for one game; signed-in players get their own row marked. Null on failure. */
export async function loadLeaderboard(game: GameKind): Promise<LeaderboardEntry[] | null> {
    try {
        const response = await fetch(`${apiBase}/api/leaderboard?game=${game}`,
            { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} });
        return response.ok ? fromServer(await response.json() as LeaderboardEntry[]) : null;
    } catch {
        return null;
    }
}

/** Asks a game hub to show this player's profile photo on their seat. Guests skip it, and failures are ignored. */
export function showPhotoOnSeat(hub: { invoke: (method: string, ...args: unknown[]) => Promise<unknown> } | null | undefined): void {
    const token = getAccessToken();
    if (hub && token) void hub.invoke("ShowPhoto", token).catch(() => undefined);
}
