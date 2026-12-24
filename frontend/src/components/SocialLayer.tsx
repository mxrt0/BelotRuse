import { useEffect } from "react";
import { useAccount } from "../services/account";
import { achievementTexts } from "../services/achievements";
import { challengeTexts, dayCount } from "../services/challenges";
import AchievementBadge from "./ui/AchievementBadge";
import { dismissAchievement, dismissChallenge, dismissInvite, dismissMessageCard, startSocial, stopSocial, useSocial } from "../services/social";
import { tableGameNames, tableHash } from "../services/invite";
import PlayerAvatar from "./PlayerAvatar";


/** Keeps the social connection open for signed-in players on every page and shows incoming table invites. */
export default function SocialLayer() {
    const account = useAccount();
    const social = useSocial();
    const signedIn = account.status === "signedIn";

    useEffect(() => {
        if (!signedIn) return;
        startSocial();
        return stopSocial;
    }, [signedIn]);

    const card = social.messageCard;
    const sender = card ? social.data?.friends.find(person => person.id === card.fromId) : undefined;
    if (!signedIn || (social.invites.length === 0 && social.earned.length === 0 && !social.challenge && !(card && sender))) return null;
    return (
        <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[85] flex flex-col items-center gap-2 px-3">
            {social.invites.map(invite => {
                // The invite carries only the seat's photo; the sender is a friend, so their avatar and colour come from the friends list.
                const friend = social.data?.friends.find(person => person.id === invite.fromId);
                return (
                <div key={`${invite.fromId}:${invite.roomCode}`} role="status"
                    className="invite-in pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-[22px] border border-[#e5be78]/30 bg-[#16241e]/95 p-2.5 pr-2 shadow-[0_16px_48px_#000000a0] backdrop-blur-md">
                    <span className="size-11 shrink-0">
                        <PlayerAvatar photo={invite.photo ?? friend?.photo} avatar={friend?.avatar ?? undefined} color={friend?.color ?? undefined} className="rounded-full" />
                    </span>
                    <p className="min-w-0 flex-1 text-sm leading-5">
                        <span className="block truncate font-semibold text-[#f6f4eb]">{invite.fromName}</span>
                        <span className="block text-[#a9b8af]">те кани на {tableGameNames[invite.game]}</span>
                    </p>
                    <a href={tableHash(invite.game, invite.roomCode, "join")} onClick={() => dismissInvite(invite)}
                        className="flex min-h-10 items-center rounded-full bg-[#e5be78] px-4 text-sm font-semibold text-[#17241d] transition hover:bg-[#f0cd8b]">
                        Влез
                    </a>
                    <button type="button" aria-label="Откажи поканата" onClick={() => dismissInvite(invite)}
                        className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-[#8fa197] transition hover:bg-white/10 hover:text-white">
                        <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m5 5 10 10M15 5 5 15" /></svg>
                    </button>
                </div>
                );
            })}
            {social.challenge && <div role="status"
                className="invite-in pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-[22px] border border-emerald-400/45 bg-[#16241e]/95 p-2.5 pr-2 shadow-[0_16px_48px_#000000a0] backdrop-blur-md">
                <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-emerald-400 text-felt-950">
                    <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round"><path d="m4.500 10.500 3.500 3.500 7.500-8" /></svg>
                </span>
                <p className="min-w-0 flex-1 text-sm leading-5">
                    <span className="block text-xs text-emerald-300">Предизвикателството е изпълнено{social.challenge.streak > 1 && `, ${dayCount(social.challenge.streak)} поред`}</span>
                    <span className="block font-semibold text-[#f6f4eb]">{challengeTexts[social.challenge.id]}</span>
                </p>
                <button type="button" aria-label="Скрий" onClick={dismissChallenge}
                    className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-[#8fa197] transition hover:bg-white/10 hover:text-white">
                    <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m5 5 10 10M15 5 5 15" /></svg>
                </button>
            </div>}
            {/* No link to the profile: a tap there would leave the table the player is still at. */}
            {social.earned.map(id => <div key={id} role="status"
                className="invite-in pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-[22px] border border-gold-500/40 bg-[#16241e]/95 p-2.5 pr-2 shadow-[0_16px_48px_#000000a0] backdrop-blur-md">
                <AchievementBadge icon={achievementTexts[id].icon} earned className="h-12 w-11" />
                <p className="min-w-0 flex-1 text-sm leading-5">
                    <span className="block text-xs text-gold-400">Ново постижение</span>
                    <span className="block truncate font-semibold text-[#f6f4eb]">{achievementTexts[id].title}</span>
                </p>
                <button type="button" aria-label="Скрий" onClick={() => dismissAchievement(id)}
                    className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-[#8fa197] transition hover:bg-white/10 hover:text-white">
                    <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m5 5 10 10M15 5 5 15" /></svg>
                </button>
            </div>)}
            {card && sender && <div key={card.id} role="status"
                className="invite-in pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-[22px] border border-white/10 bg-[#16241e]/95 p-2.5 pr-2 shadow-[0_16px_48px_#000000a0] backdrop-blur-md">
                <span className="size-11 shrink-0">
                    <PlayerAvatar photo={sender.photo} avatar={sender.avatar ?? undefined} color={sender.color ?? undefined} className="rounded-full" />
                </span>
                <p className="min-w-0 flex-1 text-sm leading-5">
                    <span className="block truncate font-semibold text-[#f6f4eb]">{sender.name}</span>
                    <span className="block truncate text-[#a9b8af]">{card.text}</span>
                </p>
                <a href={`#/friends?chat=${sender.id}`} onClick={dismissMessageCard}
                    className="flex min-h-10 items-center rounded-full bg-[#e5be78] px-4 text-sm font-semibold text-[#17241d] transition hover:bg-[#f0cd8b]">
                    Отвори
                </a>
                <button type="button" aria-label="Скрий" onClick={dismissMessageCard}
                    className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-[#8fa197] transition hover:bg-white/10 hover:text-white">
                    <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m5 5 10 10M15 5 5 15" /></svg>
                </button>
            </div>}
        </div>
    );
}
