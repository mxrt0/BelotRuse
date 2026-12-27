import { useCallback, useEffect, useState } from "react";
import NameDialog from "../components/NameDialog";
import { useAccount } from "../services/account";
import { firstAsk, nameLength, setGuestName, useGuestName } from "../services/playerName";
import { tableLink } from "../services/tableLink";
import { useLatest } from "./useLatest";
import { t } from "../services/i18n";

/** The server's refusals of a name, as every game shows them. */
const refusals = [t("Избери друго име."), nameLength];

type Question = { then?: (name: string) => void; refused?: boolean };

/**
 * The one name a player sits down with in every game: the profile's, or the guest's for this session.
 * Actions that need it go through `withName`, which asks first when there is none and then carries on.
 */
export function usePlayerName({ lobby, error, clearError }: {
    /** On the entry screen with nothing else going on, where a guest is asked upfront. */
    lobby: boolean;
    error: string | null;
    clearError: () => void;
}) {
    const account = useAccount();
    const guest = useGuestName();
    const signedIn = account.status === "signedIn";
    const ready = account.status !== "loading";
    // The server puts the account's own name on the seat whatever is sent, so the guest's is enough while the profile hasn't loaded.
    const name = signedIn ? account.displayName.trim() || guest : ready ? guest : "";
    const [question, setQuestion] = useState<Question | null>(null);
    // Watching needs no name, so a "Наблюдавай" link isn't interrupted.
    const [watching] = useState(() => tableLink(window.location.hash)?.mode === "watch");
    const latest = useLatest({ name, clearError });

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- asks once, when the first lobby is ready
        if (lobby && ready && !name && !watching && firstAsk()) setQuestion(current => current ?? {});
    }, [lobby, ready, name, watching]);

    // A guest's refused name would block every table, so it is asked for again.
    useEffect(() => {
        if (!error || !refusals.includes(error) || signedIn || !guest) return;
        setGuestName("");
        latest.current.clearError();
        // eslint-disable-next-line react-hooks/set-state-in-effect -- the refusal arrives from the server
        setQuestion({ refused: true });
    }, [error, signedIn, guest, latest]);

    // Answered here or by signing in: close, and do what was waiting for the name.
    useEffect(() => {
        if (!question || !name) return;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- the name comes from an outside store
        setQuestion(null);
        question.then?.(name);
    }, [question, name]);

    const withName = useCallback((then: (name: string) => void) => {
        if (latest.current.name) then(latest.current.name);
        else setQuestion({ then });
    }, [latest]);

    return {
        name, ready, signedIn, withName,
        askName: useCallback(() => setQuestion({}), []),
        nameDialog: question && !name && <NameDialog refused={question.refused} onClose={() => setQuestion(null)} />
    };
}
