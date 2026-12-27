import { useState } from "react";
import { requestResultText } from "../../services/friends";
import type { FriendRequestResult } from "../../services/friends";
import { track } from "../../services/monitoring";
import { rematchText } from "../../services/rematch";
import type { RematchView } from "../../services/rematch";
import { requestFriend, useSocial } from "../../services/social";
import { ghostButton, primaryButton } from "./styles";
import { t } from "../../services/i18n";

export interface TablePerson { seat: string; name: string; playerId?: string | null }

/** The signed-in people from the finished game who aren't friends yet, each a button that sends a request. */
function AddFriends({ people }: { people: TablePerson[] }) {
    const { data } = useSocial();
    const [sent, setSent] = useState<Record<string, FriendRequestResult | "failed">>({});
    const [busy, setBusy] = useState<string | null>(null);
    if (!data) return null;
    const known = new Set([...data.friends, ...data.outgoing].map(person => person.playerId));
    const shown = people.filter(person => person.playerId && (sent[person.playerId] || !known.has(person.playerId)));
    if (!shown.length) return null;

    const add = async (id: string) => {
        setBusy(id);
        const result = await requestFriend({ playerId: id });
        if (result === "accepted") track("friend_added");
        setSent(current => ({ ...current, [id]: result ?? "failed" }));
        setBusy(null);
    };
    const done = (id: string) => ["requested", "accepted", "alreadyRequested", "alreadyFriends"].includes(sent[id]);
    const last = Object.values(sent).at(-1);
    return <div role="group" aria-label={t("Добави приятел")} className="mt-3 border-t border-white/10 pt-3">
        <p aria-hidden="true" className="text-xs text-white/70">{t("Добави приятел")}</p>
        <div className="mt-1.5 flex flex-wrap justify-center gap-2">
            {shown.map(({ playerId, name }) => <button key={playerId} type="button" disabled={busy !== null || done(playerId!)} onClick={() => void add(playerId!)}
                className="inline-flex min-h-11 max-w-full cursor-pointer items-center gap-1.5 rounded-full border border-gold-500/50 px-4 text-sm font-semibold text-gold-400 transition hover:bg-gold-500/10 disabled:cursor-default disabled:opacity-70">
                <span aria-hidden="true">{done(playerId!) ? "✓" : "+"}</span><span className="truncate">{name}</span>
            </button>)}
        </div>
        <p role="status" className="mt-1.5 text-xs text-white/80 empty:hidden">
            {!last ? "" : last === "failed" ? t("Поканата не беше изпратена. Опитай пак.") : last === "notFound" ? t("Този играч не може да бъде добавен.") : requestResultText[last]}
        </p>
    </div>;
}

/** What to do after a finished game, the same in every game: a rematch, a new search or the lobby, and new friends. */
export default function MatchEndActions({ rematch, mySeat, disabled, onRematch, onQuickAgain, onLobby, others }: {
    rematch?: RematchView | null;
    mySeat: string;
    disabled: boolean;
    onRematch: () => Promise<void>;
    /** Only in quick games. */
    onQuickAgain?: () => Promise<void>;
    /** Only for the host of a table with a lobby. */
    onLobby?: () => Promise<void>;
    others: TablePerson[];
}) {
    const agreed = !!rematch?.agreed.includes(mySeat);
    const second = rematch ? ghostButton : primaryButton;
    return <div className="mx-auto mt-3 w-full max-w-sm text-center">
        {rematch && <p role="status" className="mb-2 text-sm text-white/80 empty:hidden">{rematchText(rematch)}</p>}
        <div className="flex flex-wrap gap-2 *:flex-1 *:whitespace-nowrap *:py-2.5">
            {rematch && <button type="button" disabled={disabled || agreed} onClick={() => void onRematch()} className={primaryButton}>
                {agreed ? t("Чакаме…") : t("Реванш")}
            </button>}
            {onQuickAgain && <button type="button" disabled={disabled} onClick={() => void onQuickAgain()} className={second}>{t("Нова бърза игра")}</button>}
            {onLobby && <button type="button" disabled={disabled} onClick={() => void onLobby()} className={second}>{t("Към лобито")}</button>}
        </div>
        <AddFriends people={others} />
    </div>;
}
