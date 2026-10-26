import type { AvailableAnnouncement } from "../types/game";

interface Props {
    announcements: AvailableAnnouncement[];
    busy: boolean;
    onDeclare: (announcement: AvailableAnnouncement) => Promise<void>;
}

const ranks: Record<string, string> = {
    Seven: "7", Eight: "8", Nine: "9", Ten: "10",
    Jack: "J", Queen: "Q", King: "K", Ace: "A"
};

const suits: Record<string, string> = {
    Clubs: "♣", Diamonds: "♦",
    Hearts: "♥", Spades: "♠"
};

function description(a: AvailableAnnouncement) {
    if (a.kind === "FourOfAKind") {
        return `Four ${a.rank}s`;
    }

    const name =
        a.cards.length === 3 ? "Tierce" :
        a.cards.length === 4 ? "Quarte" : "Quint";

    return `${name} in ${a.suit}`;
}

export default function AnnouncementPanel({
    announcements,
    busy,
    onDeclare
}: Props) {
    if (announcements.length === 0) {
        return null;
    }

    return (
        <section className="rounded-2xl border border-[#29463b] bg-[#15251f] p-5">
            <div className="mb-4">
                <h2 className="font-bold text-white">
                    Available announcements
                </h2>
                <p className="mt-1 text-xs text-[#9dbbac]">
                    Optional. Announce before playing your first card.
                </p>
            </div>

            <div className="space-y-3">
                {announcements.map((announcement, index) => (
                    <div
                        key={`${announcement.kind}-${announcement.suit}-${announcement.rank}-${index}`}
                        className="rounded-xl border border-[#365447] bg-[#0c1b17] p-4"
                    >
                        <div className="flex justify-between gap-3">
                            <strong className="text-sm text-white">
                                {description(announcement)}
                            </strong>
                            <span className="font-bold text-[#e5be78]">
                                +{announcement.points}
                            </span>
                        </div>

                        <div className="my-3 flex flex-wrap gap-1.5">
                            {announcement.cards.map(card => (
                                <span
                                    key={`${card.suit}-${card.rank}`}
                                    className={`rounded-md bg-[#fff9eb] px-2 py-1 text-sm font-bold ${
                                        card.suit === "Hearts" ||
                                        card.suit === "Diamonds"
                                            ? "text-red-700"
                                            : "text-slate-900"
                                    }`}
                                >
                                    {ranks[card.rank]}{suits[card.suit]}
                                </span>
                            ))}
                        </div>

                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => void onDeclare(announcement)}
                            className="w-full rounded-lg bg-[#e5be78]/15 px-4 py-2.5 text-sm font-bold text-[#f5d99c] ring-1 ring-[#e5be78]/40 transition hover:bg-[#e5be78]/25 disabled:opacity-40"
                        >
                            Declare
                        </button>
                    </div>
                ))}
            </div>
        </section>
    );
}