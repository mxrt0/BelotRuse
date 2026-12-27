import { useCallback, useEffect, useState } from "react";
import { useAccount } from "../services/account";
import { inviteFriend, notifiableFriends, useSocial } from "../services/social";
import { groupFriends, inviteResultText, presenceLabel } from "../services/friends";
import type { FriendPerson, InviteResult } from "../services/friends";
import PlayerAvatar from "./PlayerAvatar";
import Sheet from "./ui/Sheet";
import { track } from "../services/monitoring";
import { LoadingBlock } from "./ui/Loading";
import { t } from "../services/i18n";

/** "Покани приятел" in a lobby: a sheet of friends, online ones first, each with a one-tap invite. */
export default function InviteFriendsButton({ className = "" }: { className?: string }) {
    const account = useAccount();
    const social = useSocial();
    const [open, setOpen] = useState(false);
    const close = useCallback(() => setOpen(false), []);
    if (account.status !== "signedIn" || !social.ready) return null;

    return <>
        <button type="button" onClick={() => setOpen(true)}
            className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-gold-500/45 px-4 text-sm font-semibold text-gold-500 transition hover:bg-gold-500/10 ${className}`}>
            <svg viewBox="0 0 20 20" aria-hidden="true" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="8" cy="7" r="3" /><path d="M2.5 16.5a5.5 5.5 0 0 1 11 0M15.5 6.5v5M13 9h5" />
            </svg>
            {t("Покани приятел")}
        </button>
        {open && <Sheet title={t("Покани приятел")} onClose={close}><InviteList /></Sheet>}
    </>;
}

function InviteList() {
    const social = useSocial();
    const [sent, setSent] = useState<Record<string, InviteResult | "busy">>({});
    const friends = social.data?.friends ?? [];
    const groups = groupFriends(friends, social.presence);
    // Away, but an invite reaches their phone or computer.
    const [notifiable, setNotifiable] = useState<string[]>([]);
    useEffect(() => {
        let live = true;
        void notifiableFriends().then(ids => { if (live) setNotifiable(ids); });
        return () => { live = false; };
    }, []);
    const reachable = (friend: FriendPerson) => notifiable.includes(friend.id);
    const ordered = [...groups.online, ...groups.playing, ...groups.offline.filter(reachable), ...groups.offline.filter(friend => !reachable(friend))];

    if (!social.loaded) return <LoadingBlock className="py-8" />;
    if (friends.length === 0) return (
        <div className="py-6 text-center">
            <p className="text-sm text-soft">{t("Още нямаш приятели в сайта.")}</p>
            <a href="#/friends" className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-gold-500 px-5 text-sm font-semibold text-felt-950">{t("Добави приятели")}</a>
        </div>
    );

    async function invite(friend: FriendPerson) {
        setSent(current => ({ ...current, [friend.id]: "busy" }));
        const result = await inviteFriend(friend.id);
        if (result === "sent") track("friend_invite_sent");
        setSent(current => ({ ...current, [friend.id]: result ?? "friendOffline" }));
    }

    return <ul className="-mx-2">
        {ordered.map(friend => {
            const presence = social.presence[friend.id];
            const online = presence?.state === "online";
            const away = (!presence || presence.state === "offline") && reachable(friend);
            const result = sent[friend.id];
            return <li key={friend.id} className="flex items-center gap-3 rounded-2xl px-2 py-2">
                <span className="relative size-11 shrink-0">
                    <PlayerAvatar avatar={friend.avatar ?? undefined} color={friend.color ?? undefined} photo={friend.photo} className="rounded-full" />
                    {presence && presence.state !== "offline" && <span aria-hidden="true"
                        className={`absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full border-2 border-felt-900 ${online ? "bg-emerald-400" : "bg-gold-500"}`} />}
                </span>
                <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{friend.name}</span>
                    <span className={`block truncate text-xs ${result && result !== "busy" && result !== "sent" ? "text-red-300" : "text-muted"}`}>
                        {result && result !== "busy" ? inviteResultText[result] : away ? t("Офлайн, ще получи известие") : presenceLabel(presence)}
                    </span>
                </span>
                {result === "sent"
                    ? <span className="flex min-h-10 items-center gap-1.5 px-3 text-sm font-medium text-emerald-300">
                        <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m4.5 10.5 3.5 3.5 7.5-8" /></svg>
                        {t("Поканен")}
                    </span>
                    : <button type="button" disabled={!(online || away) || result === "busy"} onClick={() => void invite(friend)}
                        className="min-h-10 cursor-pointer rounded-xl bg-gold-500 px-4 text-sm font-semibold text-felt-950 transition hover:bg-gold-400 disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-[#6f8178]">
                        {t("Покани")}
                    </button>}
            </li>;
        })}
    </ul>;
}
