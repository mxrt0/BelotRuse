import { avatars, colorHex } from "../services/appearance";
import { photoSource } from "../services/apiBase";
import SuitIcon from "./SuitIcon";

// Fills its parent; the parent sets the size. Unknown avatars fall back to the silhouette.
// A signed-in player's photo replaces the drawn avatar; the colour still frames it.
export default function PlayerAvatar({ avatar, color, photo, active = false, premium = false, className = "" }: {
    avatar?: string;
    color?: string;
    photo?: string | null;
    active?: boolean;
    /** A premium seat: a gold frame, which the turn highlight replaces while it is their turn. */
    premium?: boolean;
    className?: string;
}) {
    const tint = colorHex(color);
    const art = avatars.find(item => item.id === avatar);
    const ring = active ? "border-amber-300 ring-2 ring-amber-300/30" : premium ? "border-[#e5be78] ring-2 ring-[#e5be78]/50" : "border-white/25";
    // A caller's own rounding (e.g. rounded-full in lists) replaces the default corner.
    const shape = /(^|\s)rounded-/.test(className) ? "" : "rounded-md";
    return (
        <span aria-hidden="true"
            className={`relative grid h-full w-full place-items-center overflow-hidden border shadow-sm aspect-square [container-type:inline-size] ${shape} ${ring} ${className}`}
            style={{ background: `radial-gradient(circle at 50% 35%, ${tint}66, ${tint}26 70%), #1d3b33` }}>
            {photoSource(photo)
                ? <img src={photoSource(photo)} alt="" draggable={false} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                : avatar === "robot"
                ? <span className="text-[58cqw] leading-none">🤖</span>
                : art && "emoji" in art
                    ? <span className="text-[58cqw] leading-none">{art.emoji}</span>
                    : art && "suit" in art
                        ? <span className="grid size-[64%] place-items-center rounded-full bg-[#fff9eb] shadow-inner">
                            <SuitIcon suit={art.suit} colored className="size-[62%]" />
                        </span>
                        : <svg viewBox="0 0 48 48" className="h-full w-full text-[#c3d7cd]" fill="currentColor">
                            <circle cx="24" cy="16" r="9" /><path d="M6 48v-5a18 18 0 0 1 36 0v5Z" />
                        </svg>}
            <span className="absolute inset-x-0 bottom-0 h-[10%]" style={{ background: tint }} />
        </span>
    );
}
