import { useEffect, useState } from "react";
import { track } from "../services/monitoring";
import { loadPush, pushSupport, pushTexts, savePush } from "../services/push";
import type { PushChoices } from "../services/push";
import { IphoneSteps } from "./InstallHelp";
import type { ToastTone } from "./Toast";

/** One switch per kind of notification, for this device only. All are off until the player turns one on. */
export default function NotificationSettings({ pushKey, notify }: { pushKey: string; notify: (tone: ToastTone, text: string) => void }) {
    const [support, setSupport] = useState(pushSupport);
    const [choices, setChoices] = useState<PushChoices | null | undefined>(undefined);
    const [busy, setBusy] = useState(false);
    const [slow, setSlow] = useState(false);
    useEffect(() => {
        if (support !== "ready") return;
        let live = true;
        void loadPush(pushKey).then(next => { if (live) setChoices(next); });
        return () => { live = false; };
    }, [pushKey, support]);

    async function toggle(id: keyof PushChoices) {
        if (!choices) return;
        const next = { ...choices, [id]: !choices[id] };
        setBusy(true);
        const timer = window.setTimeout(() => setSlow(true), 1500);
        setChoices(next);
        const result = await savePush(pushKey, next);
        window.clearTimeout(timer);
        setSlow(false);
        setBusy(false);
        if (result === "saved") {
            if (next[id]) track("notifications_on", { kind: id });
            return;
        }
        setChoices(choices);
        if (result === "blocked") setSupport(pushSupport());
        notify("error", result === "blocked" ? "Браузърът не разреши известия." : "Не можа да се запази. Опитай отново.");
    }

    if (support === "install") return <div>
        <p className="mb-2 text-sm leading-6 text-soft">На iPhone и iPad известията работят, след като добавиш сайта на началния екран:</p>
        <IphoneSteps />
    </div>;
    if (support === "unsupported") return <p className="text-sm leading-6 text-soft">Този браузър не поддържа известия. Обнови го или опитай с друг.</p>;
    if (support === "blocked") return <p className="text-sm leading-6 text-soft">Известията от сайта са спрени в браузъра. Разреши ги от настройките му за този сайт и презареди страницата.</p>;
    if (choices === null) return <p className="text-sm leading-6 text-soft">Настройките не можаха да се заредят. Презареди страницата.</p>;

    return <><ul className="-my-1 divide-y divide-white/[0.06]" aria-busy={busy || choices === undefined}>
        {pushTexts.map(item => <li key={item.id}>
            <button type="button" role="switch" aria-checked={choices?.[item.id] ?? false} aria-describedby={`push-${item.id}`} aria-label={item.label} disabled={busy || !choices} onClick={() => void toggle(item.id)}
                className="group flex min-h-14 w-full cursor-pointer items-center gap-4 rounded-lg py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400 disabled:cursor-default">
                <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{item.label}</span>
                    <span id={`push-${item.id}`} className="block text-xs leading-5 text-muted">{item.hint}</span>
                </span>
                <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full bg-white/15 transition-colors group-aria-checked:bg-emerald-500 motion-reduce:transition-none">
                    <span className="absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform group-aria-checked:translate-x-5 motion-reduce:transition-none" />
                </span>
            </button>
        </li>)}
    </ul>
        {/* The very first time a browser may need half a minute to register with its push service. */}
        <p role="status" className="text-xs leading-5 text-muted">{slow && "Записваме в браузъра. Първия път може да отнеме до минута."}</p>
    </>;
}
