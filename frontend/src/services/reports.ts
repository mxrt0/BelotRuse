// Why a player can be reported from a table. Mirrors ReportRules.Reasons in
// backend/BelotRuse.Api/Accounts/Reports.cs; the server rejects anything else.
export const reportReasons = [
    { id: "abuse", label: "Обиди или тормоз" },
    { id: "name", label: "Неприлично име или снимка" },
    { id: "spam", label: "Спам с реакции" },
    { id: "cheating", label: "Нечестна игра" },
    { id: "chat", label: "Обиди в чата" }
] as const;

export type ReportReason = typeof reportReasons[number]["id"];
