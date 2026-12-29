import { useEffect, useState } from "react";
import { loadStanding, rememberStanding, standingBefore } from "../services/cupProgress";
import type { CupStanding } from "../services/cupProgress";

/** Notes what you had when a cup or league game began, so its end can say what it brought. */
export function useStandingBefore(cupId: string | null | undefined, playing: boolean) {
    useEffect(() => { if (cupId && playing) void rememberStanding(cupId); }, [cupId, playing]);
}

/** Your standing once this game's points are counted. The server shares standings for a few seconds, so it asks again. */
export function useStanding(cupId: string | null | undefined, fresh: boolean): CupStanding & { gained: number | null } | null {
    const [standing, setStanding] = useState<CupStanding & { gained: number | null } | null>(null);
    useEffect(() => {
        if (!cupId) return;
        let stopped = false;
        let timer = 0;
        const before = fresh ? standingBefore(cupId) : null;
        const waits = [1200, 5000, 6000];
        const look = async (attempt: number) => {
            const found = await loadStanding(cupId);
            if (stopped) return;
            const counted = !before || (found?.you?.games ?? 0) > before.games;
            if (found) setStanding({ ...found, gained: before && counted ? (found.you?.points ?? 0) - before.points : null });
            if ((!found || !counted) && attempt + 1 < waits.length) timer = window.setTimeout(() => void look(attempt + 1), waits[attempt + 1]);
        };
        timer = window.setTimeout(() => void look(0), waits[0]);
        return () => { stopped = true; window.clearTimeout(timer); };
    }, [cupId, fresh]);
    return standing;
}
