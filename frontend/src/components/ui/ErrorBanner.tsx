import { t } from "../../services/i18n";
/** A dismissible error line under the header. */
export default function ErrorBanner({ message, onClose }: { message: string | null; onClose: () => void }) {
    if (!message) return null;
    return <div role="alert"
        className="mt-5 flex items-center justify-between gap-4 rounded-xl border border-red-900/60 bg-red-950/60 px-5 py-4 text-sm text-red-200">
        <span>{message}</span>
        <button type="button" onClick={onClose} aria-label={t("Затвори")}
            className="cursor-pointer text-xl text-red-300 transition hover:text-white">×</button>
    </div>;
}
