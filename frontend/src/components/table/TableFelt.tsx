import { LogoMark } from "../ui/Brand";

/**
 * The oval table drawn behind a game: a dark surround, a raised rim with a thin rail, and the themed felt
 * (the `--felt-*` variables from services/theme.ts, so premium felts still apply). It is one background layer:
 * seats, cards and animations keep their own positions on top of it.
 */
export default function TableFelt({ accent = "gold", className = "inset-x-1.5 inset-y-2 sm:inset-x-6 sm:inset-y-4", bare = false }: {
    /** The rail colour: gold for Belote and poker, teal for Santase. */
    accent?: "gold" | "teal";
    /** Where the oval sits inside the table. */
    className?: string;
    /** On desktop the oval stands on the page itself, without the dark box around it. */
    bare?: boolean;
}) {
    const rail = accent === "teal" ? "ring-teal-300/45" : "ring-[#e5be78]/40";
    return <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 rounded-[inherit] ${bare ? "max-lg:overflow-hidden lg:bg-none" : "overflow-hidden"} bg-[radial-gradient(ellipse_at_50%_40%,color-mix(in_srgb,var(--felt-dark)_70%,#0c100e),#0b0e0d_75%)]`}>
        <div className={`absolute rounded-[46%/28%] bg-[linear-gradient(180deg,#2b2621,#15120f_60%,#0d0b09)] p-[7px] shadow-[0_18px_44px_#000c,inset_0_1px_0_#ffffff1f] sm:rounded-[48%/44%] sm:p-[11px] ${className}`}>
            <div className={`grid h-full w-full place-items-center rounded-[inherit] bg-[radial-gradient(ellipse_at_center,var(--felt-light)_0%,var(--felt-mid)_55%,var(--felt-dark)_100%)] shadow-[inset_0_0_56px_#000b] ring-1 ${rail}`}>
                <LogoMark mono className="size-44 text-white/[0.07] sm:size-60" />
            </div>
        </div>
    </div>;
}
