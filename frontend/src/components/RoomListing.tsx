import { useState } from "react";
import { roomNameLimit } from "../services/publicRooms";
import { t } from "../services/i18n";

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
        <p className="mt-4 text-center text-xs text-slate-400">
            <span className={`rounded-full px-2 py-0.5 font-semibold ${isPublic ? "bg-emerald-400/15 text-emerald-300" : "bg-white/10 text-slate-300"}`}>
                {isPublic ? t("Публична") : t("Частна")}
            </span>
        </p>
    );

    return (
        <fieldset className="mt-4" disabled={busy}>
            <legend className="mb-2 w-full text-center text-sm font-medium text-slate-200">{t("Кой вижда масата")}</legend>
            <div role="radiogroup" aria-label={t("Видимост на масата")} className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
                {[false, true].map(option => (
                    <button key={String(option)} type="button" role="radio" aria-checked={isPublic === option}
                        onClick={() => { if (isPublic !== option) onChange(option, roomName); }}
                        className={`min-h-10 rounded-xl text-sm font-semibold transition ${isPublic === option ? "bg-gold-500 text-felt-950" : "text-slate-300 enabled:cursor-pointer enabled:hover:bg-white/10"}`}>
                        {option ? t("🌐 Публична") : t("🔒 Частна")}
                    </button>
                ))}
            </div>
            {isPublic && <label className="mt-3 block text-xs text-slate-300">
                {t("Име на масата")}
                <input value={name} maxLength={roomNameLimit} placeholder={t("Масата на {hostName}", { hostName })}
                    onChange={event => setDraft(event.target.value)} onBlur={saveName}
                    onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }}
                    className="mt-1 block w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-muted focus:border-gold-500" />
            </label>}
        </fieldset>
    );
}

// The "public room" choice in the create form; rooms are private unless switched on.
export function NewRoomVisibility({ isPublic, name, onToggle, onName }: {
    isPublic: boolean;
    name: string;
    onToggle: (isPublic: boolean) => void;
    onName: (name: string) => void;
}) {
    return (
        <div className="text-left">
            <button type="button" role="switch" aria-checked={isPublic} aria-label={t("Публична маса")} onClick={() => onToggle(!isPublic)}
                className="flex w-full cursor-pointer items-center justify-between min-h-11 gap-3 rounded-xl py-1 text-left text-sm text-slate-200">
                {t("Публична маса")}
                <span aria-hidden="true" className={`relative h-6 w-11 shrink-0 rounded-full transition ${isPublic ? "bg-gold-500" : "bg-white/15"}`}>
                    <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${isPublic ? "left-[22px]" : "left-0.5"}`} />
                </span>
            </button>
            {isPublic && <label className="mt-2 block text-xs text-slate-300">
                {t("Име на масата (по желание)")}
                <input value={name} maxLength={roomNameLimit} onChange={event => onName(event.target.value)}
                    className="mt-1 block w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-slate-100 outline-none focus:border-gold-500" />
            </label>}
        </div>
    );
}
