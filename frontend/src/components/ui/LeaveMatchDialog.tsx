import Sheet from "./Sheet";
import { ghostButton, primaryButton } from "./styles";
import { t } from "../../services/i18n";

/** Asked before leaving a match that would be saved as a loss. Staying is the main action. */
export default function LeaveMatchDialog({ children, disabled, onLeave, onClose }: {
    children: string;
    disabled: boolean;
    onLeave: () => void;
    onClose: () => void;
}) {
    return <Sheet title={t("Да напуснеш ли играта?")} onClose={onClose}>
        <p className="text-sm leading-6 text-soft">{children}</p>
        <div className="mt-5 grid grid-cols-2 gap-2">
            <button type="button" className={`${ghostButton} text-red-200 hover:text-red-100`} disabled={disabled}
                onClick={() => { onClose(); onLeave(); }}>{t("Напусни")}</button>
            <button type="button" className={primaryButton} onClick={onClose}>{t("Остани")}</button>
        </div>
    </Sheet>;
}
