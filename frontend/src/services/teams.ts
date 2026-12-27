// Players read the score as "us" and "them"; spectators get the partnerships' names instead.
import { t } from "./i18n.ts";
export function teamLabels(spectator: boolean | undefined): readonly [string, string] {
    return spectator ? [t("С–Ю"), t("З–И")] : [t("Ние"), t("Вие")];
}
