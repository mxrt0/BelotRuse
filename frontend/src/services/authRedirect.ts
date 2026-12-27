// Pure helpers for the links Supabase sends people back with (password reset, email confirmation and Google sign-in).
// Kept apart from the Supabase client so tests can import them.

/** Our own marker on the reset link, so the page knows to open the "new password" form. */
export const resetMarker = "reset";
/** The same on the link that confirms a new account's email. */
export const confirmMarker = "confirm";
/** And on the return from Google. */
export const googleMarker = "google";

// Supabase adds the code to the query. A failed email link puts its error fields in the hash instead ("#error=…"),
// where our routes live, so both are read and cleaned.
const authParams = ["code", "sb_flow_id", "error", "error_code", "error_description", resetMarker, confirmMarker, googleMarker];

export interface AuthRedirect {
    /** The address came from a password-reset email. */
    reset: boolean;
    /** The address came from a "confirm your email" message. */
    confirm: boolean;
    /** Supabase reported a failure, for example an expired link. */
    failed: boolean;
}

/** The error fields Supabase left in the hash, or null when the hash is one of our routes (or empty). */
function hashError(url: URL): URLSearchParams | null {
    const params = new URLSearchParams(url.hash.slice(1));
    return params.has("error") || params.has("error_code") ? params : null;
}

export function readAuthRedirect(href: string): AuthRedirect {
    const url = new URL(href);
    const params = url.searchParams;
    const error = hashError(url) ?? (params.has("error") || params.has("error_code") ? params : null);
    const reset = params.has(resetMarker);
    // A link without a marker is a confirmation email from before it had one: Google's return always carries its own.
    // Only an error that isn't about an email link can then still be Google's.
    const linkError = !error || error.get("error_code") === "otp_expired";
    return { reset, confirm: !reset && (params.has(confirmMarker) || !params.has(googleMarker) && linkError), failed: !!error };
}

/** The address without Supabase's and our sign-in query parameters, hash kept; null when there is nothing to remove. */
export function cleanAuthUrl(href: string): string | null {
    const url = new URL(href);
    const error = hashError(url);
    if (!error && !authParams.some(name => url.searchParams.has(name))) return null;
    if (error) url.hash = "";
    for (const name of authParams) url.searchParams.delete(name);
    return url.toString();
}

/** Where Supabase should send the player back: the app in the player's language ("https://site/" or "https://site/en/"), with a marker for what they came from. */
export function authReturnUrl(home: string, marker: typeof resetMarker | typeof confirmMarker | typeof googleMarker): string {
    return `${home}?${marker}`;
}

/** A display name from the account's metadata (a Google profile, or the name typed at sign-up), within the 24 characters the server allows. */
export function nameFromProfile(metadata: unknown): string {
    if (!metadata || typeof metadata !== "object") return "";
    const data = metadata as Record<string, unknown>;
    const raw = [data.full_name, data.name].find(value => typeof value === "string" && value.trim()) as string | undefined;
    // eslint-disable-next-line no-control-regex
    return (raw ?? "").replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, 24).trim();
}

/** Whether the account can sign in with a password (Google-only accounts cannot). */
export function hasPasswordLogin(appMetadata: unknown): boolean {
    if (!appMetadata || typeof appMetadata !== "object") return true;
    const data = appMetadata as { provider?: unknown; providers?: unknown };
    const providers = Array.isArray(data.providers) ? data.providers : typeof data.provider === "string" ? [data.provider] : [];
    return providers.length === 0 || providers.includes("email");
}
