import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { serverAwake, stopWatchingWake, wakeServer } from "../../services/wakeup";
import { LogoMark } from "./Brand";
import SiteTopbar from "./SiteTopbar";
import type { Section } from "../../services/siteNav";
import { t } from "../../services/i18n";

/**
 * Shows the page once the API answers, and a "waking up" screen if the free server was asleep.
 * The topbar stays in place throughout, so nothing jumps when the page appears.
 */
export default function ServerWakeup({ children, section }: { children: ReactNode; section?: Section }) {
    const [state, setState] = useState<"checking" | "waking" | "ready">(() => serverAwake() ? "ready" : "checking");

    useEffect(() => {
        if (serverAwake()) return;
        let active = true;
        const onWaking = () => { if (active) setState("waking"); };
        void wakeServer(onWaking).then(() => { if (active) setState("ready"); });
        return () => { active = false; stopWatchingWake(onWaking); };
    }, []);

    if (state === "ready") return children;
    return <main className="flex min-h-dvh flex-col bg-felt-950 text-ink">
        <SiteTopbar active={section} />
        {state === "waking" && <div role="status" className="m-auto w-full max-w-sm px-6 pb-16 text-center">
            <LogoMark className="mx-auto mb-5 size-20" />
            <h1 className="text-xl font-semibold">{t("Свързваме се със сървъра…")}</h1>
            <p className="mt-2 text-sm leading-6 text-soft">{t("Това може да отнеме до минута.")}</p>
            <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-felt-800" aria-hidden="true">
                <div className="wake-progress h-full rounded-full bg-gold-500" />
            </div>
        </div>}
    </main>;
}
