/** The topbar's create action, shared by a game's own button and the chooser on other pages. */
export const createButton = "min-h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[#f6dda6]/60 bg-gradient-to-b from-[#f0cd8b] to-[#d9ab58] px-5 text-[13px] font-bold uppercase tracking-[0.04em] text-felt-950 shadow-[0_6px_22px_#e5be7833] transition hover:brightness-110 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400";

export function PlusIcon() {
    return <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M10 4.5v11M4.5 10h11" /></svg>;
}
