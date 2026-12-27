import { useId, useState } from "react";
import { createHash, createLabels, gameNames } from "../../services/siteNav";
import type { GameSection } from "../../services/siteNav";
import { compactOutline, compactPrimary } from "./styles";
import { PlusIcon } from "./topbarStyles";
import { t } from "../../services/i18n";

/** One "Създай маса" for a page about every game: it asks which game, unless only one is meant. */
export default function CreateTablePicker({ games }: { games: readonly GameSection[] }) {
    const [open, setOpen] = useState(false);
    const id = useId();
    if (games.length === 1) return <a href={createHash(games[0])} className={compactPrimary}><PlusIcon />{createLabels[games[0]]}</a>;
    return <div className="flex flex-col items-center gap-3">
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)} className={compactPrimary}><PlusIcon />{t("Създай маса")}</button>
        {open && <ul id={id} aria-label={t("Избери игра")} className="flex flex-wrap justify-center gap-2">
            {games.map(game => <li key={game}><a href={createHash(game)} aria-label={createLabels[game]} className={`${compactOutline} px-4`}>{gameNames[game]}</a></li>)}
        </ul>}
    </div>;
}
