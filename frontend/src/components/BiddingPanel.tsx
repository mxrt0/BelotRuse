import { useState } from "react";
import type { BiddingSnapshot } from "../types/game";

type BidAction = "Pass" | "Bid" | "Contra" | "Recontra";

interface BiddingPanelProps {
    bidding: BiddingSnapshot;
    yourSeat: string;
    busy: boolean;
    onBid: (
        action: BidAction,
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
    onBid
}: BiddingPanelProps) {
    const [contract, setContract] = useState("Clubs");

    const yourTurn =
        bidding.currentPlayerSeat === yourSeat;

    const disabled = !yourTurn || busy;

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
                onChange={(event) =>
                    setContract(event.target.value)
                }
                disabled={disabled}
                className="mb-4 w-full rounded-lg border border-felt-700 bg-felt-900 px-4 py-3 text-slate-100 outline-none focus:border-gold-500 disabled:opacity-50"
            >
                {contracts.map((item) => (
                    <option key={item.value} value={item.value}>
                        {item.label}
                    </option>
                ))}
            </select>

            <button
                type="button"
                disabled={disabled}
                onClick={() => void onBid("Bid", contract)}
                className="mb-3 w-full cursor-pointer rounded-lg bg-gold-500 px-5 py-3 font-bold text-felt-950 transition hover:bg-gold-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
                Bid {contract}
            </button>

            <div className="grid grid-cols-3 gap-2">
                {(["Pass", "Contra", "Recontra"] as const).map(
                    (action) => (
                        <button
                            key={action}
                            type="button"
                            disabled={disabled}
                            onClick={() => void onBid(action)}
                            className="cursor-pointer rounded-lg border border-felt-700 bg-felt-900 px-2 py-3 text-sm font-semibold transition hover:bg-felt-700 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            {action}
                        </button>
                    )
                )}
            </div>

            <p className="mt-3 text-xs leading-5 text-muted">
                The server validates whether each bid,
                contra or recontra is allowed.
            </p>
        </section>
    );
}