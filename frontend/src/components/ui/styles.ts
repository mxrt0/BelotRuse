// Shared class names for the app's buttons and fields, so every screen uses the same look.
export const primaryButton =
    "min-h-11 cursor-pointer rounded-xl bg-gold-500 px-5 py-3.5 font-bold text-felt-950 transition hover:bg-gold-400 disabled:cursor-not-allowed disabled:opacity-50";
export const secondaryButton =
    "min-h-11 cursor-pointer rounded-xl border border-felt-700 bg-[#2a3d32] px-5 py-3.5 font-semibold text-slate-100 transition hover:bg-[#3b5444] disabled:cursor-not-allowed disabled:opacity-50";
export const ghostButton =
    "min-h-11 cursor-pointer rounded-xl border border-felt-700 px-5 py-3.5 font-semibold text-slate-200 transition hover:border-gold-500/60 hover:text-white disabled:cursor-not-allowed disabled:opacity-50";
export const goldOutlineButton =
    "min-h-11 cursor-pointer rounded-xl border border-gold-500/50 px-4 py-2 text-sm font-semibold text-gold-400 transition hover:bg-gold-500/10 disabled:opacity-40";
/** The site's main action: a gold pill in capitals, as in the topbar. */
export const pillPrimary =
    "inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[#f6dda6]/60 bg-gradient-to-b from-gold-400 to-[#d9ab58] px-6 text-sm font-bold uppercase tracking-[0.04em] text-felt-950 shadow-[0_6px_22px_#e5be7833] transition hover:brightness-110 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400 disabled:cursor-not-allowed disabled:opacity-50";
/** Buttons beside text or in a row: the same look, less padding. */
export const compactPrimary =
    "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gold-500 px-5 text-sm font-semibold text-felt-950 transition hover:bg-gold-400 disabled:cursor-default disabled:opacity-50";
export const compactOutline =
    "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-gold-500/45 px-5 text-sm font-semibold text-gold-500 transition hover:bg-gold-500/10 disabled:cursor-default disabled:opacity-50";
/** Every page's own heading, and the headings of its sections. */
export const pageTitle = "text-2xl font-bold tracking-tight lg:text-3xl";
export const sectionTitle = "text-lg font-semibold";
export const textField =
    "w-full rounded-xl border border-felt-700 bg-felt-900 px-4 py-3 text-slate-100 outline-none transition placeholder:text-muted focus:border-gold-500";
export const panel = "rounded-2xl border border-felt-700 bg-felt-800";
