import { useSocial } from "../services/social";

/** The header's way to the friends page, with a dot counting friend requests waiting for an answer. */
export default function FriendsLink() {
    const requests = useSocial().data?.incoming.length ?? 0;
    const label = requests > 0 ? `Приятели, ${requests} ${requests === 1 ? "нова покана" : "нови покани"}` : "Приятели";
    return (
        <a href="#/friends" aria-label={label} title="Приятели"
            className="relative flex min-h-10 items-center gap-2 rounded-full border border-white/10 px-2.5 text-sm sm:px-3 font-medium text-[#c9d4cd] transition hover:border-[#e5be78]/50 hover:text-[#f6f4eb]">
            <svg viewBox="0 0 20 20" aria-hidden="true" className="size-[18px] text-[#e5be78]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="7.5" cy="7" r="2.75" /><path d="M2.5 16a5 5 0 0 1 10 0M13 4.6a2.6 2.6 0 0 1 0 4.8M14.5 11.4A4.6 4.6 0 0 1 17.5 16" />
            </svg>
            <span className="hidden sm:inline">Приятели</span>
            {requests > 0 && <span aria-hidden="true"
                className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#e5be78] px-1 text-[11px] font-bold tabular-nums text-[#17241d] ring-2 ring-[#0b1413]">
                {requests}
            </span>}
        </a>
    );
}
