import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { serverAwake, stopWatchingWake, wakeServer } from "../../services/wakeup";
import Brand from "./Brand";

/** Shows the game once the API answers, and a "waking up" screen if the free server was asleep. */
export default function ServerWakeup({ children }: { children: ReactNode }) {
    const [state, setState] = useState<"checking" | "waking" | "ready">(() => serverAwake() ? "ready" : "checking");

    useEffect(() => {
        if (serverAwake()) return;
        let active = true;
        const onWaking = () => { if (active) setState("waking"); };
        void wakeServer(onWaking).then(() => { if (active) setState("ready"); });
        return () => { active = false; stopWatchingWake(onWaking); };
    }, []);

    if (state === "ready") return children;
    return <main lang="bg" className="grid min-h-dvh place-items-center bg-felt-950 px-6 text-center text-ink">
        {state === "waking" && <div role="status" className="w-full max-w-sm">
            <div className="flex justify-center"><Brand /></div>
            <h1 className="mt-8 text-xl font-semibold">Събуждаме сървъра…</h1>
            <p className="mt-2 text-sm leading-6 text-soft">Когато никой не играе, сървърът заспива. Първото влизане след пауза отнема до минута.</p>
            <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-felt-800" aria-hidden="true">
                <div className="wake-progress h-full rounded-full bg-gold-500" />
            </div>
        </div>}
    </main>;
}
