import { useEffect, useId, useRef, useState } from "react";

const descriptions = {
    Holdem: "Двамата след дилъра плащат small и big blind, преди да видят картите. Blinds се удвояват при всяко отпадане, а при двама останали — на всеки 3 минути.",
    Ante: "Няма blinds: в началото на всяка ръка всеки плаща един и същ вход. Входът се удвоява при всяко отпадане, а при двама останали — на всеки 3 минути."
} as const;

// A small "i" chip that opens a one-paragraph description of the chosen poker variant.
export default function VariantInfo({ variant }: { variant: keyof typeof descriptions }) {
    const [open, setOpen] = useState(false);
    const root = useRef<HTMLSpanElement>(null);
    const panel = useId();

    useEffect(() => {
        if (!open) return;
        const close = (event: Event) => {
            if (event instanceof KeyboardEvent ? event.key === "Escape" : !root.current?.contains(event.target as Node)) setOpen(false);
        };
        document.addEventListener("pointerdown", close);
        document.addEventListener("keydown", close);
        return () => {
            document.removeEventListener("pointerdown", close);
            document.removeEventListener("keydown", close);
        };
    }, [open]);

    return (
        <span ref={root} className="relative inline-flex">
            <button type="button" aria-label="Как се играе" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(value => !value)}
                className={`grid h-5 w-5 cursor-pointer place-items-center rounded-full border font-serif text-[11px] font-bold italic leading-none transition ${open ? "border-[#e5be78] bg-[#e5be78] text-[#17241d]" : "border-[#e5be78]/60 text-[#e5be78] hover:bg-[#e5be78]/15"}`}>
                i
            </button>
            {open && <span id={panel} role="note"
                className="absolute right-0 top-full z-20 mt-2 w-64 max-w-[calc(100vw-3rem)] rounded-xl border border-[#466052] bg-[#0b1812] p-3 text-left text-xs leading-relaxed text-[#d6e0d9] shadow-xl">
                <strong className="mb-1 block text-[#e5be78]">{variant === "Ante" ? "Игра с вход" : "Texas Hold’em"}</strong>
                {descriptions[variant]}
            </span>}
        </span>
    );
}
