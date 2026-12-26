import { useState } from "react";
import type { FormEvent } from "react";
import { useAccount } from "../services/account";
import { cleanName, nameLength, nameLimit, nameMin, nameNotAllowed, setGuestName } from "../services/playerName";
import AccountDialog from "./AccountDialog";
import Sheet from "./ui/Sheet";
import { pillPrimary, textField } from "./ui/styles";

/** Asks a guest for the name they sit down with, once for this session. */
export default function NameDialog({ refused = false, onClose }: { refused?: boolean; onClose: () => void }) {
    const account = useAccount();
    const [name, setName] = useState("");
    const [error, setError] = useState(refused ? nameNotAllowed : "");
    const [signIn, setSignIn] = useState(false);

    function submit(event: FormEvent) {
        event.preventDefault();
        const chosen = cleanName(name);
        if (!chosen) { setError("Въведи име, за да продължиш."); return; }
        if (chosen.length < nameMin) { setError(nameLength); return; }
        setGuestName(chosen);
    }

    if (signIn) return <AccountDialog onClose={() => setSignIn(false)} />;
    return <Sheet title="Как да те виждат на масата?" onClose={onClose}>
        <form onSubmit={submit}>
            <p id="player-name-hint" className="text-sm leading-6 text-soft">Важи за всички игри, докато не затвориш раздела.</p>
            <label htmlFor="player-name" className="sr-only">Име</label>
            <input id="player-name" autoFocus maxLength={nameLimit} value={name} autoComplete="nickname" placeholder="Твоето име"
                aria-invalid={!!error} aria-describedby={`player-name-hint${error ? " player-name-error" : ""}`}
                onChange={event => { setName(event.target.value); setError(""); }}
                className={`${textField} mt-4 aria-invalid:border-red-400`} />
            {error && <p id="player-name-error" role="alert" className="mt-1.5 text-sm text-red-300">{error}</p>}
            <button type="submit" className={`${pillPrimary} mt-4 w-full`}>Продължи</button>
        </form>
        {account.status === "guest" && <p className="mt-3 text-center text-sm text-muted">Имаш профил? <button type="button" onClick={() => setSignIn(true)}
            className="min-h-11 cursor-pointer font-semibold text-gold-400 underline-offset-4 hover:underline">Влез</button></p>}
    </Sheet>;
}
