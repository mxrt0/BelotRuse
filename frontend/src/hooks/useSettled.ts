import { useEffect, useState } from "react";

/**
 * Holds a result back for a moment, so the last card stays in view before it is covered.
 * A page opened after the end shows it at once; `fresh` tells the two apart.
 */
export function useSettled(ended: boolean, ms: number): { settled: boolean; fresh: boolean } {
    const [was, setWas] = useState(ended);
    const [waiting, setWaiting] = useState(false);
    const [fresh, setFresh] = useState(false);
    if (was !== ended) {
        setWas(ended);
        setWaiting(ended && ms > 0);
        setFresh(ended);
    }
    useEffect(() => {
        if (!waiting) return;
        const timer = window.setTimeout(() => setWaiting(false), ms);
        return () => window.clearTimeout(timer);
    }, [waiting, ms]);
    return { settled: ended && !waiting, fresh };
}
