import { useState } from "react";
import { roomNameLimit } from "../services/publicRooms";

// Lobby control for who can find the room: the host switches it, everyone else sees the badge.
export default function RoomListing({ isPublic, roomName, hostName, isHost, busy, onChange }: {
    isPublic: boolean;
    roomName: string | null;
    hostName: string;
    isHost: boolean;
    busy: boolean;
    onChange: (isPublic: boolean, name: string | null) => void;
}) {
    const [draft, setDraft] = useState<string | null>(null);
    const name = draft ?? roomName ?? "";
    const saveName = () => {
        if (draft === null) return;
        const next = draft.trim() || null;
        setDraft(null);
        if (next !== roomName) onChange(isPublic, next);
    };

    if (!isHost) return (
        <p className="mt-6 text-center text-xs text-slate-400">
            <span className={`mr-2 rounded-full px-2 py-0.5 font-semibold ${isPublic ? "bg-emerald-400/15 text-emerald-300" : "bg-white/10 text-slate-300"}`}>
                {isPublic ? "Публична" : "Частна"}
            </span>
            {isPublic ? "Стаята се вижда в списъка с публични стаи." : "Влиза се само с код или покана."}
        </p>
    );

    return (
        <fieldset className="mt-6" disabled={busy}>
            <legend className="mb-2 w-full text-center text-sm font-medium text-slate-200">Кой вижда стаята</legend>
            <div role="radiogroup" aria-label="Видимост на стаята" className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
                {[false, true].map(option => (
                    <button key={String(option)} type="button" role="radio" aria-checked={isPublic === option}
                        onClick={() => { if (isPublic !== option) onChange(option, roomName); }}
                        className={`min-h-10 rounded-lg text-sm font-semibold transition ${isPublic === option ? "bg-[#e5be78] text-[#17241d]" : "text-slate-300 enabled:cursor-pointer enabled:hover:bg-white/10"}`}>
                        {option ? "🌐 Публична" : "🔒 Частна"}
                    </button>
                ))}
            </div>
            <p className="mt-2 text-center text-xs text-slate-400">
                {isPublic ? "Всеки може да я намери в списъка и да влезе." : "Влиза се само с код или покана."}
            </p>
            {isPublic && <label className="mt-3 block text-xs text-slate-300">
                Име на стаята
                <input value={name} maxLength={roomNameLimit} placeholder={`Стаята на ${hostName}`}
                    onChange={event => setDraft(event.target.value)} onBlur={saveName}
                    onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }}
                    className="mt-1 block w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-[#e5be78]" />
            </label>}
        </fieldset>
    );
}

// The "public room" choice under the create button; rooms are private unless switched on.
export function NewRoomVisibility({ isPublic, name, onToggle, onName }: {
    isPublic: boolean;
    name: string;
    onToggle: (isPublic: boolean) => void;
    onName: (name: string) => void;
}) {
    return (
        <div className="mt-3 text-left">
            <button type="button" role="switch" aria-checked={isPublic} aria-label="Публична стая" onClick={() => onToggle(!isPublic)}
                className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-1 py-1.5 text-left text-sm text-slate-200">
                <span>Публична стая <span className="block text-xs text-slate-400">{isPublic ? "Ще се вижда в списъка по-долу." : "Само с код или покана."}</span></span>
                <span aria-hidden="true" className={`relative h-6 w-11 shrink-0 rounded-full transition ${isPublic ? "bg-[#e5be78]" : "bg-white/15"}`}>
                    <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${isPublic ? "left-[22px]" : "left-0.5"}`} />
                </span>
            </button>
            {isPublic && <label className="mt-2 block text-xs text-slate-300">
                Име на стаята (по желание)
                <input value={name} maxLength={roomNameLimit} onChange={event => onName(event.target.value)}
                    className="mt-1 block w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-slate-100 outline-none focus:border-[#e5be78]" />
            </label>}
        </div>
    );
}
