import { useEffect, useState } from "react";

/** Remembers what was just copied (a key such as the room code) for a moment, so the button can say "Копирано ✓". */
export function useCopyFeedback() {
    const [feedback, setFeedback] = useState({ key: "", count: 0 });
    useEffect(() => {
        if (!feedback.key) return;
        const timer = window.setTimeout(() => setFeedback(value => ({ ...value, key: "" })), 1600);
        return () => window.clearTimeout(timer);
    }, [feedback]);
    return {
        copied: feedback.key,
        count: feedback.count,
        mark: (key: string) => setFeedback(value => ({ key, count: value.count + 1 }))
    };
}
