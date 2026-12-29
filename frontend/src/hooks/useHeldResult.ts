import { useState } from "react";

/**
 * Anyone may take a finished table back to the lobby. The others keep their results on screen until they follow, or
 * until the next game starts. `state` is what to show; `follow` lets go of the results.
 */
export function useHeldResult<T>(live: T | null, code: string | null, phase: "over" | "lobby" | "other", hold: (state: T) => T) {
    const [kept, setKept] = useState<{ code: string | null; live: T; held: T } | null>(null);
    const [followed, setFollowed] = useState(false);
    if (phase === "over" && live && kept?.live !== live) setKept({ code, live, held: hold(live) });
    else if (phase === "other" || (kept && kept.code !== code)) {
        if (kept) setKept(null);
        if (followed) setFollowed(false);
    }
    const holding = phase === "lobby" && !followed && kept?.code === code;
    return { state: holding && kept ? kept.held : live, holding, follow: () => setFollowed(true) };
}
