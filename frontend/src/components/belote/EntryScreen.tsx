import { useState } from "react";
import PublicRooms from "../PublicRooms";
import { NewRoomVisibility } from "../RoomListing";
import type { PublicRoom } from "../../services/publicRooms";
import { ghostButton, panel, primaryButton, secondaryButton, textField } from "../ui/styles";

/** The Belote start screen: your name, then create a room, pick a public one, or join or watch by code. */
export default function EntryScreen({ name, onName, invitedCode, publicRooms, disabled, busy, onError, onQuickMatch, onCreate, onJoin, onWatch, onHome }: {
    name: string;
    onName: (name: string) => void;
    invitedCode: string | null;
    publicRooms: PublicRoom[] | null;
    disabled: boolean;
    busy: boolean;
    onError: (message: string) => void;
    onQuickMatch: () => void;
    onCreate: (listing: { isPublic: boolean; name: string }) => void;
    onJoin: (code: string) => void;
    onWatch: (code: string) => void;
    onHome: () => void;
}) {
    const [code, setCode] = useState(invitedCode ?? "");
    const [createPublic, setCreatePublic] = useState(false);
    const [roomName, setRoomName] = useState("");
    const hasName = !!name.trim();

    const join = (listed?: string) => {
        const target = (listed ?? code).trim().toUpperCase();
        if (!hasName || !target) onError("Въведете име и код на стаята.");
        else onJoin(target);
    };
    const watch = (listed?: string) => {
        const target = (listed ?? code).trim().toUpperCase();
        if (!target) onError("Въведете код на стаята.");
        else onWatch(target);
    };

    return <section className="mx-auto flex max-w-lg flex-col items-center py-8 text-center sm:py-12">
        <button type="button" onClick={onHome}
            className="mb-8 inline-flex cursor-pointer items-center gap-2 self-start rounded-lg px-2 py-2 text-sm text-muted transition hover:bg-white/5 hover:text-white">
            <span aria-hidden="true">←</span> Всички игри
        </button>
        <div className="mb-7 flex h-20 w-20 items-center justify-center rounded-2xl border border-gold-500/20 bg-gold-500/10 text-5xl text-gold-500">♠</div>

        <div className={`${panel} mt-10 w-full p-6 text-left shadow-2xl shadow-black/20 sm:p-8`}>
            {invitedCode && <p className="mb-4 rounded-lg border border-gold-500/30 bg-gold-500/10 px-4 py-3 text-sm text-gold-400">
                Поканени сте в стая <span className="font-mono font-bold tracking-widest">{invitedCode}</span>. Въведете име и влезте.
            </p>}
            <label htmlFor="display-name" className="mb-2 block text-sm font-medium text-slate-200">Име</label>
            <input id="display-name" autoFocus={!!invitedCode} maxLength={24} value={name} autoComplete="nickname"
                onChange={event => onName(event.target.value)} placeholder="Въведете име" className={`${textField} mb-5`} />

            <button type="button" disabled={disabled} onClick={() => hasName ? onQuickMatch() : onError("Въведете име.")}
                className={`${primaryButton} w-full`}>
                {busy ? "Изчакайте…" : "Бърза игра"}
            </button>
            <p className="mt-2 text-center text-xs text-muted">Сядаш с други играчи, а празните места заемат ботове.</p>

            <button type="button" disabled={disabled}
                onClick={() => hasName ? onCreate({ isPublic: createPublic, name: roomName }) : onError("Въведете име.")}
                className={`${secondaryButton} mt-5 w-full`}>
                Създай стая с приятели
            </button>
            <NewRoomVisibility isPublic={createPublic} name={roomName} onToggle={setCreatePublic} onName={setRoomName} />

            <div className="my-7 h-px bg-felt-700" />
            <PublicRooms rooms={publicRooms} hasName={hasName} busy={disabled} onJoin={join} onWatch={watch} />

            <div className="my-7 flex items-center gap-4">
                <div className="h-px flex-1 bg-felt-700" />
                <span className="text-xs text-muted">ИЛИ ВЛЕЗ С КОД</span>
                <div className="h-px flex-1 bg-felt-700" />
            </div>

            <label htmlFor="room-code" className="mb-2 block text-sm font-medium text-slate-200">Код на стаята</label>
            <input id="room-code" maxLength={6} value={code} onChange={event => setCode(event.target.value.toUpperCase())}
                placeholder="ABC123" className={`${textField} mb-5 font-mono uppercase tracking-[0.2em]`} />

            <div className="flex gap-2">
                <button type="button" disabled={disabled} onClick={() => join()} className={`${secondaryButton} flex-1`}>Влез в стаята</button>
                <button type="button" disabled={disabled} onClick={() => watch()} title="Гледай играта, без да заемаш място" className={ghostButton}>Гледай</button>
            </div>
        </div>
        <a href="#/belote/rules" className="mt-6 text-sm text-muted underline decoration-felt-700 underline-offset-4 transition hover:text-gold-400 hover:decoration-gold-500">
            Не си сигурен в правилата? Научи ги тук
        </a>
    </section>;
}
