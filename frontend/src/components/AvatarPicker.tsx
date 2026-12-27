import { useEffect, useRef } from "react";
import { avatars, colors, defaultLook, isAvatar, isColor } from "../services/appearance";
import { updateSettings, useSettings } from "../services/settings";
import PlayerAvatar from "./PlayerAvatar";
import { useLatest } from "../hooks/useLatest";
import { useReturnFocus } from "../hooks/useReturnFocus";
import { t } from "../services/i18n";

// Until a look is saved, start from the one the seat already shows.
export default function AvatarPicker({ name, current, onClose }: {
    name: string;
    current?: { avatar?: string; color?: string };
    onClose: () => void;
}) {
    const settings = useSettings();
    const avatar = settings.avatar ?? (isAvatar(current?.avatar) ? current.avatar : defaultLook.avatar);
    const color = settings.color ?? (isColor(current?.color) ? current.color : defaultLook.color);
    const doneButton = useRef<HTMLButtonElement>(null);
    const close = useLatest(onClose);
    useReturnFocus();

    useEffect(() => {
        doneButton.current?.focus();
        function onKey(event: KeyboardEvent) {
            if (event.key === "Escape") close.current();
        }
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [close]);

    // Picking either part saves the whole look, so the room always receives a complete pair.
    function choose(change: { avatar?: typeof avatar; color?: typeof color }) {
        updateSettings({ avatar, color, ...change });
    }

    return (
        <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center">
            <button type="button" aria-label={t("Затвори")} tabIndex={-1} onClick={onClose}
                className="absolute inset-0 cursor-default bg-black/55 backdrop-blur-[2px]" />
            <section role="dialog" aria-modal="true" aria-labelledby="avatar-picker-title"
                className="score-sheet-enter relative w-full max-w-md rounded-t-2xl border border-felt-700 bg-felt-800 p-5 text-ink shadow-2xl sm:rounded-2xl sm:p-6">
                <div className="mb-5 flex items-center gap-4">
                    <div className="size-16 shrink-0"><PlayerAvatar avatar={avatar} color={color} /></div>
                    <div className="min-w-0">
                        <h2 id="avatar-picker-title" className="text-lg font-semibold">{t("Аватар")}</h2>
                        <p className="truncate text-sm text-muted">{name || t("Така ще те виждат на масата.")}</p>
                    </div>
                </div>

                <fieldset>
                    <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{t("Аватар")}</legend>
                    <div role="radiogroup" aria-label={t("Аватар")} className="grid grid-cols-8 gap-1.5">
                        {avatars.map(item => (
                            <button key={item.id} type="button" role="radio" aria-checked={item.id === avatar} aria-label={item.label}
                                title={item.label} onClick={() => choose({ avatar: item.id })}
                                className={`aspect-square w-full cursor-pointer rounded-lg p-0.5 transition ${item.id === avatar ? "bg-gold-500" : "hover:bg-white/10"}`}>
                                <PlayerAvatar avatar={item.id} color={color} />
                            </button>
                        ))}
                    </div>
                </fieldset>

                <fieldset className="mt-5">
                    <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{t("Цвят")}</legend>
                    <div role="radiogroup" aria-label={t("Цвят")} className="flex flex-wrap gap-2">
                        {colors.map(item => (
                            <button key={item.id} type="button" role="radio" aria-checked={item.id === color} aria-label={item.label}
                                title={item.label} onClick={() => choose({ color: item.id })}
                                className={`size-9 cursor-pointer rounded-full border-2 transition ${item.id === color ? "border-white ring-2 ring-white/40" : "border-transparent hover:scale-110"}`}
                                style={{ background: item.hex }} />
                        ))}
                    </div>
                </fieldset>

                <button ref={doneButton} type="button" onClick={onClose}
                    className="mt-6 w-full cursor-pointer rounded-xl bg-gold-500 px-5 py-3 font-bold text-felt-950 transition hover:bg-gold-400">
                    {t("Готово")}
                </button>
            </section>
        </div>
    );
}
