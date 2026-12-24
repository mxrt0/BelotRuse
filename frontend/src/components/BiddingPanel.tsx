import type { BiddingSnapshot, LegalActionsSnapshot } from "../types/game";
import SuitIcon from "./SuitIcon";

interface Props {
    bidding: BiddingSnapshot;
    legalActions: LegalActionsSnapshot | null;
    yourSeat: string;
    busy: boolean;
    onBid: (action: "Pass" | "Bid" | "Contra" | "Recontra", contract?: string) => Promise<void>;
}

const bids = [
    { value: "Clubs", symbol: "♣", label: "Спатия" },
    { value: "NoTrump", symbol: "A", label: "Без коз" },
    { value: "Diamonds", symbol: "♦", label: "Каро", red: true },
    { value: "AllTrump", symbol: "J", label: "Всичко коз", red: true },
    { value: "Hearts", symbol: "♥", label: "Купа", red: true },
    { value: "Contra", symbol: "×2", label: "Контра" },
    { value: "Spades", symbol: "♠", label: "Пика" },
    { value: "Recontra", symbol: "×4", label: "Реконтра" }
];

export default function BiddingPanel({ bidding, legalActions, yourSeat, busy, onBid }: Props) {
    const actions = legalActions?.availableBidActions ?? [];
    const contracts = legalActions?.availableContracts ?? [];
    const canAct = bidding.currentPlayerSeat === yourSeat && !busy;
    return (
        <section tabIndex={-1} data-turn aria-label="Избери обява" className="outline-none relative z-60 w-36 rounded-lg border-2 border-[#e5be78]/70 bg-[#17313d] p-1.5 shadow-2xl sm:w-64">
            <div className="grid grid-cols-2 gap-1">
                {bids.map(bid => {
                    const action = bid.value === "Contra" || bid.value === "Recontra" ? bid.value : "Bid";
                    const allowed = canAct && actions.includes(action) && (action !== "Bid" || contracts.includes(bid.value));
                    return <button key={bid.value} type="button" aria-label={bid.label} disabled={!allowed}
                        onClick={() => void onBid(action, action === "Bid" ? bid.value : undefined)}
                        className="flex h-11 cursor-pointer flex-col items-center justify-center rounded-sm bg-[#e6f0ea] text-[#17241d] transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-amber-300 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/25 sm:h-12">
                        <span aria-hidden="true" className={`flex h-7 items-center justify-center text-3xl font-black leading-none ${allowed && bid.red ? "text-[#bd3545]" : ""}`}>
                            {["Clubs", "Diamonds", "Hearts", "Spades"].includes(bid.value)
                                ? <SuitIcon suit={bid.value} className="h-7 w-7" /> : bid.symbol}
                        </span>
                        <span className="text-[10px] font-semibold uppercase leading-3">{bid.label}</span>
                    </button>;
                })}
            </div>
            <button type="button" disabled={!canAct || !actions.includes("Pass")} onClick={() => void onBid("Pass")}
                className="mt-1.5 w-full cursor-pointer rounded-sm bg-[#e5be78] py-2 text-base font-bold uppercase text-[#17241d] hover:bg-[#f5d99c] disabled:cursor-not-allowed disabled:opacity-40">Пас</button>
        </section>
    );
}
