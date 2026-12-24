import Sheet from "./Sheet";
import { ghostButton, primaryButton } from "./styles";

/** Asked before leaving a match that would be saved as a loss. Staying is the main action. */
export default function LeaveMatchDialog({ children, disabled, onLeave, onClose }: {
    children: string;
    disabled: boolean;
    onLeave: () => void;
    onClose: () => void;
}) {
    return <Sheet title="Да напуснеш ли играта?" onClose={onClose}>
        <p className="text-sm leading-6 text-[#c8d3cb]">{children}</p>
        <div className="mt-5 grid grid-cols-2 gap-2">
            <button type="button" className={`${ghostButton} text-red-200 hover:text-red-100`} disabled={disabled}
                onClick={() => { onClose(); onLeave(); }}>Напусни</button>
            <button type="button" className={primaryButton} onClick={onClose}>Остани</button>
        </div>
    </Sheet>;
}
