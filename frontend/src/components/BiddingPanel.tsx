import { useEffect, useState } from "react";
import type {
    BiddingSnapshot,
    LegalActionsSnapshot
} from "../types/game";

interface BiddingPanelProps {
    bidding: BiddingSnapshot;
    legalActions: LegalActionsSnapshot | null;
    yourSeat: string;
    busy: boolean;
    onBid: (
        action: "Pass" | "Bid" | "Contra" | "Recontra",
        contract?: string
    ) => Promise<void>;
}

const contracts = [
    { value: "Clubs", label: "♣ Clubs" },
    { value: "Diamonds", label: "♦ Diamonds" },
    { value: "Hearts", label: "♥ Hearts" },
    { value: "Spades", label: "♠ Spades" },
    { value: "NoTrump", label: "No trump" },
    { value: "AllTrump", label: "All trump" }
];

export default function BiddingPanel({
    bidding,
    yourSeat,
    busy,
    onBid,
    legalActions
}: BiddingPanelProps) {
    const [contract, setContract] = useState("Clubs");

    const yourTurn = bidding.currentPlayerSeat === yourSeat;

    const actions = legalActions?.availableBidActions ?? [];
    const availableContracts =
        legalActions?.availableContracts ?? [];

    const canBid =
        yourTurn &&
        !busy &&
        actions.includes("Bid") &&
        availableContracts.includes(contract);

    const canPerform = (action: string) =>
        yourTurn && !busy && actions.includes(action);

    useEffect(() => {
        if (
            availableContracts.length > 0 &&
            !availableContracts.includes(contract)
        ) {
            setContract(availableContracts[0]);
        }
    }, [availableContracts, contract]);

    return (
        <section className="rounded-2xl border border-[#29463b] bg-[#15251f] p-5 shadow-xl shadow-black/10">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-lg font-bold">
                        Bidding
                    </h2>

                    <p className="mt-1 text-sm text-muted">
                        {yourTurn
                            ? "It's your turn to bid."
                            : `Waiting for ${bidding.currentPlayerSeat}...`}
                    </p>
                </div>

                {yourTurn && (
                    <span className="rounded-full bg-gold-500/15 px-3 py-1 text-xs font-bold text-gold-400">
                        YOUR TURN
                    </span>
                )}
            </div>

            <div className="mb-5 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg bg-felt-900 p-3">
                    <p className="mb-1 text-xs text-muted">
                        Highest bid
                    </p>
                    <strong>
                        {bidding.highestBid ?? "None"}
                    </strong>
                </div>

                <div className="rounded-lg bg-felt-900 p-3">
                    <p className="mb-1 text-xs text-muted">
                        Multiplier
                    </p>
                    <strong>×{bidding.contractMultiplier}</strong>
                </div>
            </div>

            <label
                htmlFor="contract-select"
                className="mb-2 block text-sm font-medium"
            >
                Choose contract
            </label>

            <select
                id="contract-select"
                value={contract}
                onChange={event => setContract(event.target.value)}
                disabled={!yourTurn || busy || !actions.includes("Bid")}
                className="mb-4 w-full rounded-lg border border-[#365447] bg-[#0c1b17] px-4 py-3 text-white disabled:opacity-40"
            >
                {contracts.map(item => (
                    <option
                        key={item.value}
                        value={item.value}
                        disabled={!availableContracts.includes(item.value)}
                    >
                        {item.label}
                    </option>
                ))}
            </select>

            <button
                type="button"
                disabled={!canBid}
                onClick={() => void onBid("Bid", contract)}
                className="mb-3 w-full rounded-xl bg-[#e5be78] px-5 py-3 font-bold text-[#17241d] hover:bg-[#f5d99c] disabled:cursor-not-allowed disabled:opacity-35"
            >
                Bid {contract}
            </button>

            <div className="grid grid-cols-3 gap-2">
                {(["Pass", "Contra", "Recontra"] as const).map(action => (
                    <button
                        key={action}
                        type="button"
                        disabled={!canPerform(action)}
                        onClick={() => void onBid(action)}
                        className="rounded-lg border border-[#365447] bg-[#21372c] px-2 py-3 text-sm font-semibold text-white hover:bg-[#304d3c] disabled:cursor-not-allowed disabled:opacity-35"
                    >
                        {action}
                    </button>
                ))}
            </div>

            <p className="mt-3 text-xs leading-5 text-muted">
                The server validates whether each bid,
                contra or recontra is allowed.
            </p>
        </section>
    );
}