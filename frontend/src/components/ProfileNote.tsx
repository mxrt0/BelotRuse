import { useState } from "react";
import { saveVisibility, useAccount } from "../services/account";
import { playerHash } from "../services/players";
import { t } from "../services/i18n";

/** Tells a signed-in player once that others can open their page. Any choice, also "Разбрах", is saved and ends it. */
export default function ProfileNote({ onChoose, className = "" }: {
    /** On the profile itself: opens the editor instead of following a link. */
    onChoose?: () => void;
    className?: string;
}) {
    const account = useAccount();
    const [busy, setBusy] = useState(false);
    if (account.status !== "signedIn" || !account.publicId || account.visibility) return null;
    const action = "inline-flex min-h-10 cursor-pointer items-center rounded-xl px-3.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-gold-400 disabled:opacity-50";
    return <section aria-label={t("Новост в профила")} className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl border border-white/12 bg-felt-900 px-4 py-3.5 ${className}`}>
        <p className="min-w-0 flex-[1_1_20rem] text-pretty text-sm leading-6 text-soft">
            {t("Играчите с профил могат да виждат")} <a href={playerHash(account.publicId)} className="text-gold-400 underline underline-offset-4">{t("страницата ти")}</a> {t("с ранг, победи и постижения.")}
        </p>
        <span className="flex flex-wrap gap-2">
            {onChoose ? <button type="button" onClick={onChoose} className={`${action} border border-white/15 hover:bg-white/5`}>{t("Избери кой да я вижда")}</button>
                : <a href="#/profile?edit" className={`${action} border border-white/15 hover:bg-white/5`}>{t("Избери кой да я вижда")}</a>}
            <button type="button" disabled={busy} onClick={() => { setBusy(true); void saveVisibility("players").finally(() => setBusy(false)); }}
                className={`${action} bg-gold-500 text-felt-950 hover:bg-gold-400`}>{t("Разбрах")}</button>
        </span>
    </section>;
}
