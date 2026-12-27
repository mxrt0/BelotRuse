// Why a player can be reported from a table. Mirrors ReportRules.Reasons in
// backend/BelotRuse.Api/Accounts/Reports.cs; the server rejects anything else.
import { t } from "./i18n.ts";
export const reportReasons = [
    { id: "abuse", label: t("Обиди или тормоз") },
    { id: "name", label: t("Неприлично име или снимка") },
    { id: "spam", label: t("Спам с реакции") },
    { id: "cheating", label: t("Нечестна игра") },
    { id: "chat", label: t("Обиди в чата") }
] as const;

export type ReportReason = typeof reportReasons[number]["id"];
