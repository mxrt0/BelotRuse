export interface MonitoringConfig {
    sentryDsn: string | null;
    umami: { websiteId: string; scriptUrl: string } | null;
}

const https = (value: unknown): value is string => {
    if (typeof value !== "string") return false;
    try { return new URL(value).protocol === "https:"; } catch { return false; }
};

/** Reads the error-report and analytics settings from /api/config; anything missing or odd turns that part off. */
export function parseMonitoringConfig(value: unknown): MonitoringConfig {
    const config = value && typeof value === "object" ? value as Record<string, unknown> : {};
    const websiteId = typeof config.umamiWebsiteId === "string" && /^[\w-]{1,64}$/.test(config.umamiWebsiteId) ? config.umamiWebsiteId : null;
    return {
        sentryDsn: https(config.sentryDsn) ? config.sentryDsn : null,
        umami: websiteId && https(config.umamiScriptUrl) ? { websiteId, scriptUrl: config.umamiScriptUrl } : null
    };
}

/** The page name sent with a visit: the route only, never a room code or other query values. */
export function pagePath(hash: string): string {
    const route = hash.split("?")[0].replace(/^#/, "");
    return route && route !== "/" ? route : "/";
}

/** Product events. Their data never holds names, codes or anything else that identifies a player. */
export type AnalyticsEvent =
    | "game_opened" | "room_created" | "quick_match_started" | "quick_match_found" | "match_finished"
    | "spectate_started" | "signed_up" | "google_sign_in" | "leaderboard_viewed"
    | "friend_code_shared" | "friend_requested" | "friend_added" | "friend_invite_sent" | "player_blocked" | "player_reported"
    | "lesson_started" | "lesson_finished" | "app_installed" | "notifications_on"
    | "cup_join" | "cup_game" | "cup_share" | "cups_viewed"
    | "premium_viewed" | "premium_checkout" | "premium_purchased"
    | "leagues_viewed" | "league_created" | "league_joined" | "league_shared" | "league_game";
