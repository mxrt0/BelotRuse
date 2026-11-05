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
    { value: "Clubs", symbol: "♣", label: "Clubs" },
    { value: "NoTrump", symbol: "A", label: "No trump" },
    { value: "Diamonds", symbol: "♦", label: "Diamonds", red: true },
    { value: "AllTrump", symbol: "J", label: "All trump", red: true },
    { value: "Hearts", symbol: "♥", label: "Hearts", red: true },
    { value: "Contra", symbol: "×2", label: "Contra" },
    { value: "Spades", symbol: "♠", label: "Spades" },
    { value: "Recontra", symbol: "×4", label: "Recontra" }
];

export default function BiddingPanel({ bidding, legalActions, yourSeat, busy, onBid }: Props) {
    const actions = legalActions?.availableBidActions ?? [];
    const contracts = legalActions?.availableContracts ?? [];
    const canAct = bidding.currentPlayerSeat === yourSeat && !busy;
    return (
        <section aria-label="Choose your bid" className="w-56 rounded-lg border-2 border-[#e5be78]/70 bg-[#17313d]/95 p-1.5 shadow-2xl sm:w-64">
            <div className="grid grid-cols-2 gap-1">
                {bids.map(bid => {
                    const action = bid.value === "Contra" || bid.value === "Recontra" ? bid.value : "Bid";
                    const allowed = canAct && actions.includes(action) && (action !== "Bid" || contracts.includes(bid.value));
                    return <button key={bid.value} type="button" aria-label={bid.label} disabled={!allowed}
                        onClick={() => void onBid(action, action === "Bid" ? bid.value : undefined)}
                        className="flex h-12 cursor-pointer flex-col items-center justify-center rounded-sm bg-[#e6f0ea] text-[#17241d] transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-amber-300 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/25 sm:h-14">
                        <span aria-hidden="true" className={`flex h-7 items-center justify-center text-3xl font-black leading-none ${allowed && bid.red ? "text-[#bd3545]" : ""}`}>
                            {["Clubs", "Diamonds", "Hearts", "Spades"].includes(bid.value)
                                ? <SuitIcon suit={bid.value} className="h-7 w-7" /> : bid.symbol}
                        </span>
                        <span className="text-[10px] font-semibold uppercase leading-3">{bid.label}</span>
                    </button>;
                })}
            </div>
            <button type="button" disabled={!canAct || !actions.includes("Pass")} onClick={() => void onBid("Pass")}
                className="mt-1.5 w-full cursor-pointer rounded-sm bg-[#e5be78] py-2 text-base font-bold uppercase text-[#17241d] hover:bg-[#f5d99c] disabled:cursor-not-allowed disabled:opacity-40">Pass</button>
        </section>
    );
}
