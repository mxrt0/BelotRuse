import { hashRoute } from "./invite.ts";

export type Route = "dashboard" | "belote" | "poker" | "santase" | "belote/rules" | "belote/learn" | "poker/rules" | "santase/rules" | "profile" | "leaderboard" | "cups" | "premium" | "leagues"
    | "friends" | "player" | "tables" | "privacy" | "terms" | "refunds" | "cookies";

const routes: Record<string, Route> = {
    "#/belote": "belote",
    "#/poker": "poker",
    "#/santase": "santase",
    "#/belote/rules": "belote/rules",
    "#/belote/learn": "belote/learn",
    // Each game keeps its own rules; the old shared link opens the Belote rules.
    "#/rules": "belote/rules",
    "#/poker/rules": "poker/rules",
    "#/santase/rules": "santase/rules",
    "#/profile": "profile",
    "#/leaderboard": "leaderboard",
    "#/cups": "cups",
    "#/premium": "premium",
    "#/leagues": "leagues",
    "#/friends": "friends",
    "#/player": "player",
    "#/tables": "tables",
    "#/privacy": "privacy",
    "#/terms": "terms",
    "#/refunds": "refunds",
    "#/cookies": "cookies"
};

/** The page for a location hash such as "#/belote?room=ABC234". Anything unknown opens the home page. */
export function routeFor(hash: string): Route {
    return routes[hashRoute(hash)] ?? "dashboard";
}
