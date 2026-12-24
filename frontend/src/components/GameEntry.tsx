import { useRef, useState } from "react";
import CreateTableDialog from "./CreateTableDialog";
import type { TableDraft } from "./CreateTableDialog";
import DailyChallenge from "./DailyChallenge";
import FriendsPanel from "./FriendsPanel";
import RoomBrowser from "./RoomBrowser";
import { roomActionPrimary, roomActionSecondary, WatchIcon } from "./RoomCard";
import type { NewRoom, PublicRoom } from "../services/publicRooms";
import { gameNames } from "../services/siteNav";
import type { GameSection } from "../services/siteNav";
import { defaultTableRules } from "../services/ruleSets";
import { labels } from "../services/uiText";
import { Spinner } from "./ui/Loading";
import { PlusIcon } from "./ui/topbarStyles";
import { pillPrimary, textField } from "./ui/styles";

const card = "rounded-2xl border border-white/[0.08] bg-[#14211c]/90 p-4";

/**
 * The lobby every game shares. On desktop a rail on the left holds quick game, joining or watching by code, friends
 * and the create button; the public tables fill the rest. Phones stack the same parts and keep the create button at
 * the bottom of the screen. Creating opens a pop-up. The player's name is asked for elsewhere (usePlayerName).
 */
export default function GameEntry({ game, name, signedIn, onAskName, invitedCode, publicRooms, disabled, busy, onQuickMatch, onCreate, onJoin, onWatch, createRequest, onRequestCreate }: {
    game: GameSection;
    name: string;
    signedIn: boolean;
    onAskName: () => void;
    invitedCode: string | null;
    publicRooms: PublicRoom[] | null;
    disabled: boolean;
    busy: boolean;
    /** Left out for poker, which has no quick game. */
    onQuickMatch?: () => void;
    onCreate: (listing: NewRoom) => void;
    onJoin: (code: string) => void;
    onWatch: (code: string) => void;
    /** Goes up with every ask for the create form: the topbar, this page's buttons or a "?create" link. */
    createRequest: number;
    onRequestCreate: () => void;
}) {
    const [code, setCode] = useState(invitedCode ?? "");
    // An invite followed while this screen is open fills in its code.
    const [invited, setInvited] = useState(invitedCode);
    if (invitedCode !== invited) {
        setInvited(invitedCode);
        if (invitedCode) setCode(invitedCode);
    }
    const [codeMissing, setCodeMissing] = useState(false);
    const codeInput = useRef<HTMLInputElement>(null);
    const withCode = (action: (code: string) => void) => {
        const target = code.trim().toUpperCase();
        if (/^[A-Z0-9]{6}$/.test(target)) { setCodeMissing(false); action(target); return; }
        setCodeMissing(true);
        codeInput.current?.focus();
    };

    const [draft, setDraft] = useState<TableDraft>({ isPublic: false, name: "", rules: defaultTableRules });
    const [creating, setCreating] = useState(false);
    const [seen, setSeen] = useState(0);
    if (createRequest !== seen) {
        setSeen(createRequest);
        if (createRequest) setCreating(true);
    }

    const player = name
        ? <p className="text-sm text-muted">Играеш като {signedIn
            ? <a href="#/profile" className="font-semibold text-ink underline-offset-4 hover:text-gold-400 hover:underline">{name}</a>
            : <span className="font-semibold text-ink">{name}</span>}{!signedIn && " (гост)"}</p>
        : <p className="text-sm text-muted">Още нямаш име. <button type="button" onClick={onAskName} disabled={disabled}
            className="cursor-pointer font-semibold text-gold-400 underline-offset-4 hover:underline disabled:opacity-50">Избери</button></p>;

    const byCode = <section aria-labelledby="join-title" className={`${card} ${invitedCode ? "border-gold-500/60 bg-[#231f12]/80" : ""}`}>
        <h2 id="join-title" className="text-sm font-semibold">{invitedCode ? "Покана за маса" : "Имаш код?"}</h2>
        <label htmlFor="room-code" className="sr-only">Код на масата</label>
        <input id="room-code" ref={codeInput} maxLength={6} value={code} inputMode="text" autoCapitalize="characters" autoComplete="off" spellCheck={false}
            aria-invalid={codeMissing} aria-describedby="room-code-hint"
            onChange={event => { setCode(event.target.value.toUpperCase()); setCodeMissing(false); }}
            onKeyDown={event => { if (event.key === "Enter" && !disabled) withCode(onJoin); }}
            placeholder="Код на масата" className={`${textField} mt-2.5 rounded-xl py-2.5 text-center font-mono uppercase tracking-[0.25em] placeholder:font-sans placeholder:text-sm placeholder:normal-case placeholder:tracking-normal aria-invalid:border-red-400`} />
        <p id="room-code-hint" role="status" className="mt-1.5 text-xs text-red-300 empty:hidden">{codeMissing ? labels.needCode : ""}</p>
        <div className="mt-2.5 flex gap-2">
            <button type="button" disabled={disabled} onClick={() => withCode(onJoin)} className={roomActionPrimary}>{labels.join}</button>
            <button type="button" disabled={disabled} onClick={() => withCode(onWatch)} className={roomActionSecondary}><WatchIcon />Гледай</button>
        </div>
    </section>;

    return <div className="mx-auto max-w-md pb-28 pt-6 [@media(max-height:480px)]:pb-6 sm:max-w-2xl lg:grid lg:max-w-none lg:grid-cols-[18.5rem_minmax(0,1fr)] lg:pb-0 lg:pt-0">
        <aside aria-label={`Лоби за ${gameNames[game]}`}
            className="flex flex-col gap-4 lg:sticky lg:top-[68px] lg:h-[calc(100dvh-68px)] lg:overflow-y-auto lg:border-r lg:border-white/[0.07] lg:bg-[#0d1714]/80 lg:px-5 lg:pt-6 lg:[scrollbar-width:thin]">
            <header>
                <div className="flex items-center justify-between gap-3">
                    <h1 className="text-[26px] font-bold uppercase leading-tight tracking-tight">{gameNames[game]}</h1>
                    <a href={`#/${game}/rules`} className="inline-flex min-h-10 items-center rounded-full border border-white/12 px-4 text-sm font-medium text-soft transition hover:border-gold-500/50 hover:text-gold-400 focus-visible:outline-2 focus-visible:outline-gold-400">{labels.rules}</a>
                </div>
                <div className="mt-1">{player}</div>
                {game === "belote" && !invitedCode && <a href="#/belote/learn" className="mt-1 inline-flex min-h-10 items-center text-sm font-medium text-gold-400 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-gold-400">Нов си? Мини краткия урок</a>}
            </header>

            {/* An invitation comes before everything else. */}
            {invitedCode && byCode}
            <div className={`grid shrink-0 gap-4 ${onQuickMatch && !invitedCode ? "sm:grid-cols-2 lg:grid-cols-1" : ""}`}>
                {onQuickMatch && <section aria-labelledby="quick-title" className="flex flex-col rounded-2xl border border-emerald-400/35 bg-[linear-gradient(150deg,#175238,#10291f_75%)] p-4 shadow-[inset_0_1px_0_#ffffff14]">
                    <div className="flex items-center gap-3">
                        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-400/20 text-gold-400"><svg viewBox="0 0 20 20" className="size-5" fill="currentColor"><path d="M11.5 1.5 4 11h5l-1 7.5L16 9h-5Z" /></svg></span>
                        <div>
                            <h2 id="quick-title" className="font-semibold">{labels.quickGame}</h2>
                            <p className="text-xs text-emerald-100/75">{game === "santase" ? "Срещу играч или бот" : "С играчи или ботове"}</p>
                        </div>
                    </div>
                    <button type="button" disabled={disabled} onClick={onQuickMatch} className={`${roomActionPrimary} mt-4 w-full flex-none sm:mt-auto lg:mt-4`}>
                        {busy ? <Spinner label="Изчакай" /> : "Намери маса веднага"}
                    </button>
                </section>}
                {!invitedCode && byCode}
            </div>

            {!invitedCode && <DailyChallenge here={game} className="shrink-0" />}
            <FriendsPanel className="hidden lg:block" />

            {/* Always in reach, however long the friends list is. */}
            <div className="sticky bottom-0 -mx-5 mt-auto hidden bg-[linear-gradient(transparent,#0d1714_22%)] px-5 pb-5 pt-5 lg:block">
                <button type="button" disabled={disabled} onClick={onRequestCreate}
                    className="group flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-white/10 bg-[#1a2823] p-3 text-left transition hover:border-gold-500/55 focus-visible:outline-2 focus-visible:outline-gold-400 disabled:cursor-not-allowed disabled:opacity-50">
                    <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/[0.07] text-soft transition group-hover:bg-gold-500 group-hover:text-felt-950"><PlusIcon /></span>
                    <span className="min-w-0">
                        <span className="block font-semibold">{labels.createRoom}</span>
                        <span className="block text-xs text-muted">{game === "belote" ? "Избери правила и покани приятели" : "Покани приятели с код"}</span>
                    </span>
                </button>
            </div>
        </aside>

        <div className="mt-8 grid min-w-0 grid-cols-1 content-start gap-6 lg:mt-0 lg:px-7 lg:py-6">
            <RoomBrowser game={game} rooms={publicRooms} busy={disabled} onJoin={onJoin} onWatch={onWatch} onCreate={onRequestCreate} />
            <FriendsPanel className="lg:hidden" />
        </div>

        {/* On a short window (zoomed in, or a phone on its side) it stands in the page instead of covering it. */}
        <div className="fixed inset-x-0 bottom-0 z-30 flex justify-center [@media(max-height:480px)]:static bg-[linear-gradient(transparent,#0b1413_35%)] px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-6 lg:hidden">
            <button type="button" disabled={disabled} onClick={onRequestCreate} className={`${pillPrimary} flex w-full max-w-md`}><PlusIcon />{labels.createRoom}</button>
        </div>

        {creating && <CreateTableDialog game={game} draft={draft} onDraft={setDraft} disabled={disabled} onClose={() => setCreating(false)}
            onCreate={listing => { setCreating(false); onCreate(listing); }} />}
    </div>;
}
