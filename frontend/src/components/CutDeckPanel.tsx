import SuitIcon from "./SuitIcon";

export default function CutDeckPanel({ yourTurn, playerName, busy, onCut }: {
    yourTurn: boolean;
    playerName: string;
    busy: boolean;
    onCut: (position: number) => Promise<boolean>;
}) {
    return (
        <section aria-label="Cut the deck" className="w-full max-w-lg px-4 pb-6 text-center sm:px-8">
            <h2 className="text-2xl font-bold uppercase tracking-wide text-[#e5be78] sm:text-3xl">{yourTurn ? "Your cut" : "Cutting the deck"}</h2>
            <p role="status" className="mt-2 text-sm text-emerald-50">{yourTurn ? "Click a card to split the deck" : `${playerName} is cutting the cards…`}</p>
            <div className="relative mx-auto mb-4 mt-9 flex h-36 pr-14 sm:h-44 sm:pr-20">
                {Array.from({ length: 31 }, (_, i) => (
                    <button key={i} type="button" aria-label={`Cut at card ${i + 1}`}
                        disabled={!yourTurn || busy} onClick={() => void onCut(i + 1)}
                        className="group relative h-32 min-w-0 flex-1 cursor-pointer outline-none disabled:cursor-default sm:h-40">
                        <span aria-hidden="true" className="absolute inset-y-0 left-0 w-16 rounded-lg border-[3px] border-[#a3b4c6] bg-[#263d51] p-1 shadow-[2px_2px_4px_rgba(0,0,0,0.5)] transition-transform group-enabled:group-hover:-translate-y-4 group-focus-visible:-translate-y-4 group-focus-visible:ring-2 group-focus-visible:ring-amber-300 sm:w-20">
                            <span className="flex h-full items-center justify-center rounded border border-[#8ea2b8] bg-[repeating-linear-gradient(45deg,#536877_0px,#536877_1px,#263d51_1px,#263d51_4px)] text-[#c2ced8]"><SuitIcon suit="Spades" className="h-6 w-6" /></span>
                        </span>
                    </button>
                ))}
            </div>
        </section>
    );
}
