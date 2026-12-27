import { useEffect, useRef, useState } from "react";
import { hashRoute, inviteCode } from "../services/invite";
import type { TableGame } from "../services/invite";
import { tableLink } from "../services/tableLink";
import type { TableLink } from "../services/tableLink";
import { useLatest } from "./useLatest";
import { t } from "../services/i18n";

/**
 * Follows links to a table (invites, "Наблюдавай", quick, cup and league games), both the one the page opened with
 * and any followed while it is open. Each link acts once and then leaves the address. A restored seat wins over
 * the link the page opened with.
 */
export function useTableLink({ game, ready, room, spectating, searching, withName, follow, leave, cancelSearch, refuse }: {
    game: TableGame;
    /** Connected, the account loaded, any saved seat restored, and no other action running. */
    ready: boolean;
    room: string | null;
    spectating: boolean;
    searching: boolean;
    /** Runs an action with the player's name, asking for it first when there is none. */
    withName: (then: (name: string) => void) => void;
    follow: (link: TableLink, name: string) => void;
    leave: () => unknown;
    cancelSearch?: () => unknown;
    refuse: (message: string) => void;
}): { invitedCode: string | null } {
    const [invitedCode, setInvitedCode] = useState(() => inviteCode(window.location.hash));
    const pending = useRef<TableLink | null>(tableLink(window.location.hash));
    const [, setFollowed] = useState(0);
    const latest = useLatest({ room, spectating, searching, leave, cancelSearch, refuse });

    // An invite is used up once you sit down, so it doesn't come back after you leave.
    if (room && invitedCode) setInvitedCode(null);
    useEffect(() => {
        if (!room) return;
        pending.current = null;
        clearLink(game);
    }, [room, game]);

    useEffect(() => {
        const onHashChange = () => {
            if (hashRoute(window.location.hash) !== `#/${game}`) return;
            const now = latest.current;
            const link = tableLink(window.location.hash);
            const code = inviteCode(window.location.hash);
            const target = link && "code" in link ? link.code : code;
            if (now.room) {
                clearLink(game);
                if (!link && !code || target === now.room) return;
                if (!now.spectating) { now.refuse(t("Вече си на маса. Напусни я, за да отвориш друга.")); return; }
                void now.leave();
            } else if (link && now.searching) void now.cancelSearch?.();
            if (link) pending.current = link;
            if (code) setInvitedCode(code);
            setFollowed(count => count + 1);
        };
        window.addEventListener("hashchange", onHashChange);
        return () => window.removeEventListener("hashchange", onHashChange);
    }, [game, latest]);

    // Checked after every render: the link waits for the connection, the account and the last table to close.
    useEffect(() => {
        const link = pending.current;
        if (!link || !ready || room || searching) return;
        pending.current = null;
        clearLink(game);
        if (link.mode === "watch") follow(link, "");
        else withName(name => follow(link, name));
    });

    return { invitedCode };
}

/** Back to the plain page address, so a reload doesn't follow the link again. Doesn't fire hashchange. */
function clearLink(game: TableGame) {
    if (hashRoute(window.location.hash) === `#/${game}` && window.location.hash.includes("?"))
        window.history.replaceState(window.history.state, "", `#/${game}`);
}
