import { Fragment, useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import FriendsPanel from "./FriendsPanel";
import RoomBrowser from "./RoomBrowser";
import { NewRoomVisibility } from "./RoomListing";
import type { NewRoom, PublicRoom } from "../services/publicRooms";
import type { GameSection } from "../services/siteNav";
import RuleSetPicker from "./RuleSetPicker";
import { WatchIcon } from "./RoomCard";
import { defaultTableRules, differsFromPreset, houseRuleDefaults, withHouseRule } from "../services/ruleSets";
import { labels } from "../services/uiText";
import { Spinner } from "./ui/Loading";
import { primaryButton, secondaryButton, textField } from "./ui/styles";

function Or() {
    return <div className="flex items-center gap-3 text-xs text-muted lg:hidden"><span aria-hidden="true" className="h-px flex-1 bg-white/10" />или<span aria-hidden="true" className="h-px flex-1 bg-white/10" /></div>;
}

/**
 * The lobby every game shares. The name comes first, then three separate cards: quick game (Belote and Santase),
 * the create form, and joining or watching by code; under them the friends panel and the game's public tables.
 * On phones the cards stack and the create form stays folded until asked for; on desktops they share one row.
 * An invitation puts joining first. Buttons stay enabled without a name and say what is missing instead.
 */
export default function GameEntry({ game, title, rulesHref, name, onName, invitedCode, publicRooms, disabled, busy, onQuickMatch, onCreate, onJoin, onWatch, createRequest = 0 }: {
    game: GameSection;
    title: ReactNode;
    /** Left out while a game has no rules page yet. */
    rulesHref?: string;
    name: string;
    onName: (name: string) => void;
    invitedCode: string | null;
    publicRooms: PublicRoom[] | null;
    disabled: boolean;
    busy: boolean;
    onQuickMatch?: () => void;
    onCreate: (listing: NewRoom) => void;
    onJoin: (code: string) => void;
    onWatch: (code: string) => void;
    /** Bumped by the topbar's create button or a "?create" link: opens the create form and moves there. */
    createRequest?: number;
}) {
    const [code, setCode] = useState(invitedCode ?? "");
    // An invite followed while this screen is open fills in its code.
    const [invited, setInvited] = useState(invitedCode);
    if (invitedCode !== invited) {
        setInvited(invitedCode);
        if (invitedCode) setCode(invitedCode);
    }
    const [createPublic, setCreatePublic] = useState(false);
    const [roomName, setRoomName] = useState("");
    const [rules, setRules] = useState(defaultTableRules);
    const [createOpen, setCreateOpen] = useState(false);
    const [missing, setMissing] = useState<"name" | "code" | null>(null);
    const nameInput = useRef<HTMLInputElement>(null);
    const codeInput = useRef<HTMLInputElement>(null);
    const hasName = !!name.trim();
    const nameHint = missing === "name" ? labels.needName : hasName ? "" : "Нужно за игра. Гледането става и без име.";
    const createHint = game === "belote" ? "Настрой правилата и покани приятели." : "Покани приятели с кода на масата.";
    const validCode = (value: string) => /^[A-Z0-9]{6}$/.test(value);

    const withName = (action: () => void) => {
        if (hasName) { setMissing(null); action(); return; }
        setMissing("name");
        nameInput.current?.focus();
    };
    const withCode = (listed: string | undefined, action: (code: string) => void) => {
        const target = (listed ?? code).trim().toUpperCase();
        if (validCode(target)) { setMissing(null); action(target); return; }
        setMissing("code");
        codeInput.current?.focus();
    };
    const join = (listed?: string) => withName(() => withCode(listed, onJoin));
    const create = () => withName(() => onCreate({ isPublic: createPublic, name: roomName, rules: game === "belote" ? rules : undefined }));

    const createCard = useRef<HTMLElement>(null);
    const createForm = useId();
    // Counts the asks from this page (the room list's tiles); the topbar's come in as createRequest.
    const [asked, setAsked] = useState(0);
    const requests = createRequest + asked;
    const [seen, setSeen] = useState(0);
    if (requests !== seen) {
        setSeen(requests);
        setCreateOpen(true);
    }
    useEffect(() => {
        if (!requests) return;
        createCard.current?.focus({ preventScroll: true });
        createCard.current?.scrollIntoView({ block: "start" });
    }, [requests]);
    const watch = (listed?: string) => withCode(listed, onWatch);


    const card = "rounded-2xl border bg-[#111d19]/90 p-4";
    const cardTitle = "text-base font-semibold text-ink";

    // Quick game and join match the folded create form's height, but don't stretch when its settings open.
    const sideHeight = game === "belote" ? "xl:min-h-[15.75rem]" : "lg:min-h-[12.25rem]";

    const quick = onQuickMatch && <section key="quick" aria-label={labels.quickGame}
        className={`lg:flex lg:w-[17rem] lg:shrink-0 lg:flex-col lg:rounded-2xl lg:border lg:border-gold-500/40 lg:bg-[linear-gradient(160deg,#2b3222,#131f1a_65%)] lg:p-4 ${sideHeight}`}>
        <h2 className={`hidden lg:block ${cardTitle}`}>{labels.quickGame}</h2>
        <button type="button" disabled={disabled} onClick={() => withName(onQuickMatch)}
            className={`${primaryButton} inline-flex min-h-14 w-full items-center justify-center gap-2 text-lg lg:order-last lg:mt-auto lg:min-h-12 lg:py-2.5 lg:text-base`}>
            {busy ? <Spinner label="Изчакай" /> : <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5" fill="currentColor"><path d="M11.5 1.5 4 11h5l-1 7.5L16 9h-5Z" /></svg>}
            <span className="lg:hidden">{labels.quickGame}</span><span className="hidden lg:inline">Започни веднага</span>
        </button>
        <p className="mt-2 text-center text-sm text-muted lg:mb-4 lg:mt-1 lg:text-left">{game === "santase" ? "Сядаш веднага срещу играч или бот." : "Сядаш веднага с играчи или ботове."}</p>
    </section>;

    const submit = (className: string) => <button type="button" disabled={disabled} onClick={create}
        className={`${onQuickMatch ? secondaryButton : primaryButton} w-full lg:py-2.5 ${className}`}>{labels.createRoom}</button>;

    const createSection = <section key="create" ref={createCard} tabIndex={-1} aria-label={labels.createRoom}
        className={`${card} scroll-mt-20 border-white/[0.14] outline-none focus:border-gold-500/70 lg:min-w-0 lg:flex-1`}>
        <h2 className={`hidden lg:block ${cardTitle}`}>{labels.createRoom}</h2>
        <button type="button" aria-expanded={createOpen} aria-controls={createForm} onClick={() => setCreateOpen(value => !value)}
            className="-m-4 flex w-[calc(100%+2rem)] cursor-pointer items-center gap-3 rounded-2xl p-4 text-left focus-visible:outline-2 focus-visible:outline-gold-400 lg:hidden">
            <span className="min-w-0 flex-1">
                <span className={`block ${cardTitle}`}>{labels.createRoom}</span>
                <span className="mt-0.5 block text-sm text-muted">{createHint}</span>
            </span>
            <svg viewBox="0 0 20 20" aria-hidden="true" className={`size-5 shrink-0 text-gold-400 transition-transform motion-reduce:transition-none ${createOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 7.5 5 5 5-5" /></svg>
        </button>
        <p className="mt-1 hidden text-sm text-muted lg:block">{createHint}</p>
        <div id={createForm} className={`grid transition-[grid-template-rows] duration-250 motion-reduce:transition-none lg:grid-rows-[1fr] ${createOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
            <div className={`min-h-0 overflow-hidden transition-[visibility] duration-250 motion-reduce:transition-none lg:visible lg:overflow-visible ${createOpen ? "visible" : "invisible"}`}>
                <div className={`grid gap-4 pt-7 lg:pt-3 ${game === "belote" ? "xl:grid-cols-[13rem_minmax(0,1fr)] xl:gap-6" : ""}`}>
                    <div className="xl:flex xl:flex-col xl:justify-between xl:gap-4">
                        <NewRoomVisibility isPublic={createPublic} name={roomName} onToggle={setCreatePublic} onName={setRoomName} />
                        {/* Beside the rules on wide screens; elsewhere the button ends the form. */}
                        {game === "belote" && submit("hidden xl:block")}
                    </div>
                    {game === "belote" && <RuleSetPicker inForm isHost busy={busy} ruleSet={rules.ruleSet} houseRules={rules.houseRules} isCustom={differsFromPreset(rules)}
                        onChange={ruleSet => setRules({ ruleSet, houseRules: houseRuleDefaults[ruleSet] })}
                        onHouseRule={(rule, value) => setRules(current => ({ ...current, houseRules: withHouseRule(current.houseRules, rule, value) }))} />}
                </div>
                {submit(game === "belote" ? "mt-4 xl:hidden" : "mt-4 lg:max-w-72")}
            </div>
        </div>
    </section>;

    const joinSection = <section key="join" aria-labelledby="join-title" className={`${card} border-white/[0.08] lg:w-[17rem] lg:shrink-0 ${sideHeight}`}>
        <h2 id="join-title" className={cardTitle}>Влез в съществуваща маса</h2>
        {invitedCode && <p className="mt-2 text-sm text-gold-400">
            Покана за маса <span className="font-mono font-bold tracking-widest">{invitedCode}</span>
        </p>}
        <label htmlFor="room-code" className="sr-only">Код на стаята</label>
        <div className="mt-3 flex gap-2">
            <input id="room-code" ref={codeInput} maxLength={6} value={code} inputMode="text" autoCapitalize="characters" autoComplete="off" spellCheck={false}
                aria-invalid={missing === "code"} aria-describedby="room-code-hint"
                onChange={event => { setCode(event.target.value.toUpperCase()); if (missing === "code") setMissing(null); }}
                onKeyDown={event => { if (event.key === "Enter") join(); }}
                placeholder="Код на стаята" className={`${textField} min-w-0 flex-1 px-3 font-mono uppercase tracking-[0.2em] placeholder:font-sans placeholder:text-sm placeholder:normal-case placeholder:tracking-normal aria-invalid:border-red-400`} />
            <button type="button" disabled={disabled} onClick={() => join()} className={`${invitedCode ? primaryButton : secondaryButton} shrink-0 px-5 py-2.5`}>{labels.join}</button>
        </div>
        <p id="room-code-hint" role="status" className="mt-1.5 text-xs text-red-300 empty:hidden">{missing === "code" ? labels.needCode : ""}</p>
        <button type="button" disabled={disabled} onClick={() => watch()}
            className="mt-2 inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg text-sm font-medium text-soft transition hover:bg-white/[0.04] hover:text-gold-400 focus-visible:outline-2 focus-visible:outline-gold-400 disabled:cursor-not-allowed disabled:opacity-50">
            <WatchIcon />Гледай като зрител
        </button>
    </section>;

    const cards = (invitedCode ? [joinSection, quick, createSection] : [quick, createSection, joinSection]).filter(item => !!item);

    return <section className="mx-auto max-w-md py-6 sm:py-8 lg:max-w-none lg:py-7">
        <div className="grid gap-x-8 gap-y-4 lg:grid-cols-[1fr_auto] lg:items-center">
            <div className="flex items-baseline justify-between gap-5 lg:justify-start">
                <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
                {rulesHref && <a href={rulesHref} className="inline-flex min-h-11 items-center text-sm text-soft underline decoration-line underline-offset-4 transition hover:text-gold-400 hover:decoration-gold-500">
                    {labels.rules}
                </a>}
            </div>
            <div className="lg:flex lg:items-center lg:gap-3">
                <p id="display-name-hint" role="status" className={`hidden text-xs empty:hidden lg:block ${missing === "name" ? "text-red-300" : "text-muted"}`}>{nameHint}</p>
                <label htmlFor="display-name" className="mb-1.5 block text-sm font-medium text-ink lg:mb-0">{labels.name}</label>
                <input id="display-name" ref={nameInput} autoFocus={!!invitedCode} maxLength={24} value={name} autoComplete="nickname"
                    aria-invalid={missing === "name"} aria-describedby="display-name-hint"
                    onChange={event => { onName(event.target.value); if (missing === "name") setMissing(null); }}
                    placeholder="Как да те виждат на масата" className={`${textField} aria-invalid:border-red-400 lg:w-72 lg:py-2.5`} />
                <p aria-hidden="true" className={`mt-1.5 text-xs empty:hidden lg:hidden ${missing === "name" ? "text-red-300" : "text-muted"}`}>{nameHint}</p>
            </div>
        </div>
        <div className="mt-5 grid gap-4 lg:flex lg:items-start lg:gap-5">
            {cards.map((item, index) => <Fragment key={index}>{index > 0 && <Or />}{item}</Fragment>)}
        </div>
        <div className="mt-8 grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-5">
            <FriendsPanel className="hidden lg:block" />
            <RoomBrowser game={game} rooms={publicRooms} busy={disabled} onJoin={code => join(code)} onWatch={code => watch(code)} onCreate={() => setAsked(count => count + 1)} />
            <FriendsPanel className="lg:hidden" />
        </div>
    </section>;
}
