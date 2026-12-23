import { useEffect, useState } from "react";
import { useAccount } from "../services/account";
import { wantsCreate, withoutCreate } from "../services/invite";

/**
 * A counter that asks a game's entry screen to run its create flow: bumped by the topbar's create button, and once
 * by a "#/game?create" link (the home page's "Създай маса") after the account has loaded, so a saved name is used.
 * Forgotten while the entry screen is away (a table or a search), so the form doesn't reopen by itself afterwards.
 */
export function useCreateRequest(away: boolean) {
    const account = useAccount();
    const [fromLink, setFromLink] = useState(() => wantsCreate(window.location.hash));
    const [request, setRequest] = useState(0);
    if (fromLink && account.status !== "loading") {
        setFromLink(false);
        setRequest(count => count + 1);
    }
    if (away && request) setRequest(0);
    // The link acts once; a reload shouldn't open the flow again.
    useEffect(() => {
        if (wantsCreate(window.location.hash)) window.history.replaceState(null, "", withoutCreate(window.location.hash));
    }, []);
    return [request, () => setRequest(count => count + 1)] as const;
}
