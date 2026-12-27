import { useState } from "react";
import type { FormEvent } from "react";
import { useAccount } from "../services/account";
import { cleanName, nameLength, nameLimit, nameMin, nameNotAllowed, setGuestName } from "../services/playerName";
import AccountDialog from "./AccountDialog";
import Sheet from "./ui/Sheet";
import { pillPrimary, textField } from "./ui/styles";
import { t } from "../services/i18n";

/** Asks a guest for the name they sit down with, once for this session. */
export default function NameDialog({ refused = false, onClose }: { refused?: boolean; onClose: () => void }) {
    const account = useAccount();
    const [name, setName] = useState("");
    const [error, setError] = useState(refused ? nameNotAllowed : "");
    const [signIn, setSignIn] = useState(false);

    function submit(event: FormEvent) {
        event.preventDefault();
        const chosen = cleanName(name);
        if (!chosen) { setError(t("Въведи име, за да продължиш.")); return; }
        if (chosen.length < nameMin) { setError(nameLength); return; }
        setGuestName(chosen);
    }

    if (signIn) return <AccountDialog onClose={() => setSignIn(false)} />;
    return <Sheet title={t("Как да те виждат на масата?")} onClose={onClose}>
        <form onSubmit={submit}>
            <label htmlFor="player-name" className="sr-only">{t("Име")}</label>
            <input id="player-name" autoFocus maxLength={nameLimit} value={name} autoComplete="nickname" placeholder={t("Твоето име")}
                aria-invalid={!!error} aria-describedby={error ? "player-name-error" : undefined}
                onChange={event => { setName(event.target.value); setError(""); }}
                className={`${textField} aria-invalid:border-red-400`} />
            {error && <p id="player-name-error" role="alert" className="mt-1.5 text-sm text-red-300">{error}</p>}
            <button type="submit" className={`${pillPrimary} mt-4 w-full`}>{t("Продължи")}</button>
        </form>
        {account.status === "guest" && <p className="mt-3 text-center text-sm text-muted">{t("Имаш профил?")} <button type="button" onClick={() => setSignIn(true)}
            className="min-h-11 cursor-pointer font-semibold text-gold-400 underline-offset-4 hover:underline">{t("Влез##account")}</button></p>}
    </Sheet>;
}
