import { useState } from "react";
import PublicRooms from "../PublicRooms";
import { NewRoomVisibility } from "../RoomListing";
import type { PublicRoom } from "../../services/publicRooms";
import { pokerButton, pokerInput } from "./pokerStyles";

/** The poker start screen: your name, then create a room, pick a public one, or join or watch by code. */
export default function PokerEntry({ name, onName, invitedCode = null, publicRooms, disabled, onError, onCreate, onJoin, onWatch }: {
    name: string;
    invitedCode?: string | null;
    onName: (name: string) => void;
    publicRooms: PublicRoom[] | null;
    disabled: boolean;
    onError: (message: string) => void;
    onCreate: (listing: { isPublic: boolean; name: string }) => void;
    onJoin: (code: string) => void;
    onWatch: (code: string) => void;
}) {
    const [code, setCode] = useState(invitedCode ?? "");
    const [createPublic, setCreatePublic] = useState(false);
    const [roomName, setRoomName] = useState("");
    const needName = (action: () => void) => name.trim() ? action() : onError("Въведете име.");
    const join = (listed?: string) => needName(() => onJoin((listed ?? code).trim().toUpperCase()));
    const watch = (listed?: string) => {
        const target = (listed ?? code).trim().toUpperCase();
        if (!target) onError("Въведете код на стаята.");
        else onWatch(target);
    };

    return <section className="mx-auto max-w-sm py-8">
        <h1 className="text-3xl font-semibold">Покер</h1>
        <p className="mb-7 mt-1 text-sm text-soft">Texas Hold’em с blinds или с вход</p>
        <label className="block text-sm">Име<input maxLength={24} value={name} onChange={event => onName(event.target.value)} className={pokerInput} autoComplete="nickname" /></label>
        <button type="button" disabled={disabled} onClick={() => needName(() => onCreate({ isPublic: createPublic, name: roomName }))}
            className={`${pokerButton} mt-4 w-full`}>Създай стая</button>
        <NewRoomVisibility isPublic={createPublic} name={roomName} onToggle={setCreatePublic} onName={setRoomName} />
        <div className="my-6 h-px bg-felt-700" />
        <PublicRooms rooms={publicRooms} hasName={!!name.trim()} busy={disabled} onJoin={join} onWatch={watch} />
        <div className="my-6 h-px bg-felt-700" />
        <label className="block text-sm">Код на стаята<input maxLength={6} value={code} onChange={event => setCode(event.target.value.toUpperCase())} className={`${pokerInput} font-mono uppercase tracking-widest`} /></label>
        <div className="mt-4 flex gap-2">
            <button type="button" disabled={disabled || code.length !== 6} onClick={() => join()}
                className="min-h-11 flex-1 cursor-pointer rounded-lg border border-line bg-[#233b2e] px-4 py-2.5 font-semibold text-ink transition hover:bg-[#31503d] disabled:cursor-default disabled:opacity-40">Влез в стаята</button>
            <button type="button" disabled={disabled || code.length !== 6} onClick={() => watch()} title="Гледай играта, без да заемаш място"
                className="min-h-11 cursor-pointer rounded-lg border border-line px-4 py-2.5 font-semibold text-[#d6e0d9] transition hover:border-gold-500/60 hover:text-white disabled:cursor-default disabled:opacity-40">Гледай</button>
        </div>
        <a href="#/poker/rules" className="mt-8 block text-center text-sm text-soft underline decoration-line underline-offset-4 transition hover:text-gold-500 hover:decoration-gold-500">
            Не си сигурен в правилата? Научи ги тук
        </a>
    </section>;
}
