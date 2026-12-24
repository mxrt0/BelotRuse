// Pure helpers for the links Supabase sends people back with (password reset, email confirmation and Google sign-in).
// Kept apart from the Supabase client so tests can import them.

/** Our own marker on the reset link, so the page knows to open the "new password" form. */
export const resetMarker = "reset";
/** The same on the link that confirms a new account's email. */
export const confirmMarker = "confirm";

// Supabase adds the code (and on failure error fields) to the query; the hash stays ours for routing.
const authParams = ["code", "sb_flow_id", "error", "error_code", "error_description", resetMarker, confirmMarker];

export interface AuthRedirect {
    /** The address came from a password-reset email. */
    reset: boolean;
    /** The address came from a "confirm your email" message. */
    confirm: boolean;
    /** Supabase reported a failure, for example an expired link. */
    failed: boolean;
}

export function readAuthRedirect(href: string): AuthRedirect {
    const params = new URL(href).searchParams;
    return { reset: params.has(resetMarker), confirm: params.has(confirmMarker), failed: params.has("error") || params.has("error_code") };
}

/** The address without Supabase's and our sign-in query parameters, hash kept; null when there is nothing to remove. */
export function cleanAuthUrl(href: string): string | null {
    const url = new URL(href);
    if (!authParams.some(name => url.searchParams.has(name))) return null;
    for (const name of authParams) url.searchParams.delete(name);
    return url.toString();
}

/** Where Supabase should send the player back: the site's root, with a marker on reset and confirmation links. */
export function authReturnUrl(origin: string, marker?: typeof resetMarker | typeof confirmMarker): string {
    return `${origin}/${marker ? `?${marker}` : ""}`;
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
