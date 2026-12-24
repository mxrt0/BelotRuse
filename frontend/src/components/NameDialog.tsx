import { useState } from "react";
import type { FormEvent } from "react";
import { saveDisplayName, useAccount } from "../services/account";
import { cleanName, nameLimit, setGuestName } from "../services/playerName";
import AccountDialog from "./AccountDialog";
import Sheet from "./ui/Sheet";
import { pillPrimary, textField } from "./ui/styles";

/** Asks for the name the player sits down with, once: for this session as a guest, or saved to a profile without one. */
export default function NameDialog({ refused = false, onClose }: { refused?: boolean; onClose: () => void }) {
    const account = useAccount();
    const signedIn = account.status === "signedIn";
    const [name, setName] = useState("");
    const [error, setError] = useState(refused ? "Това име не е позволено. Избери друго." : "");
    const [busy, setBusy] = useState(false);
    const [signIn, setSignIn] = useState(false);

    async function submit(event: FormEvent) {
        event.preventDefault();
        const chosen = cleanName(name);
        if (!chosen) { setError("Въведи име, за да продължиш."); return; }
        if (!signedIn) { setGuestName(chosen); return; }
        setBusy(true);
        const result = await saveDisplayName(chosen);
        setBusy(false);
        if (result !== "saved") setError(result === "rejected" ? "Това име не е позволено. Избери друго." : "Името не можа да се запази. Опитай отново.");
    }

    if (signIn) return <AccountDialog onClose={() => setSignIn(false)} />;
    return <Sheet title="Как да те виждат на масата?" onClose={onClose}>
        <form onSubmit={event => void submit(event)}>
            <p id="player-name-hint" className="text-sm leading-6 text-soft">{signedIn
                ? "Името се пази в профила ти и важи за всички игри."
                : "Името важи за всички игри, докато не затвориш раздела."}</p>
            <label htmlFor="player-name" className="sr-only">Име</label>
            <input id="player-name" autoFocus maxLength={nameLimit} value={name} autoComplete="nickname" placeholder="Твоето име"
                aria-invalid={!!error} aria-describedby={`player-name-hint${error ? " player-name-error" : ""}`}
                onChange={event => { setName(event.target.value); setError(""); }}
                className={`${textField} mt-4 aria-invalid:border-red-400`} />
            {error && <p id="player-name-error" role="alert" className="mt-1.5 text-sm text-red-300">{error}</p>}
            <button type="submit" disabled={busy} className={`${pillPrimary} mt-4 w-full`}>Продължи</button>
        </form>
        {account.status === "guest" && <p className="mt-3 text-center text-sm text-muted">Имаш профил? <button type="button" onClick={() => setSignIn(true)}
            className="min-h-11 cursor-pointer font-semibold text-gold-400 underline-offset-4 hover:underline">Влез</button></p>}
    </Sheet>;
}
