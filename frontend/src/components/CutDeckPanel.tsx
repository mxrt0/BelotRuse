import SuitIcon from "./SuitIcon";

export default function CutDeckPanel({ yourTurn, playerName, busy, onCut }: {
    yourTurn: boolean;
    playerName: string;
    busy: boolean;
    onCut: (position: number) => Promise<boolean>;
}) {
    return (
        <section aria-label="Цепене на картите" className="w-full max-w-lg min-w-0 px-2 text-center sm:px-4">
            {yourTurn && <h2 className="mb-2 text-2xl font-black uppercase tracking-wide text-[#f5b62d] drop-shadow-md sm:text-4xl">ТИ ЦЕПИШ</h2>}
            <p role="status" title={`${playerName} цепи картите`} className="flex min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-black/20 px-2 py-2 text-base font-bold uppercase tracking-wide text-[#f5d99c] sm:text-xl">
                <span className="min-w-0 truncate">{playerName}</span>
                <span className="shrink-0">цепи картите</span>
            </p>
            <div className="relative mx-auto mt-4 flex h-32 w-full max-w-sm pr-16 sm:h-40 sm:pr-20">
                {Array.from({ length: 31 }, (_, i) => (
                    <button key={i} type="button" aria-label={`Цепене на карта ${i + 1}`}
                        disabled={!yourTurn || busy} onClick={() => void onCut(i + 1)}
                        className="group relative h-full min-w-0 flex-1 cursor-pointer outline-none disabled:cursor-default">
                        <span aria-hidden="true" className="absolute inset-y-0 left-0 w-16 rounded-lg border-[3px] border-[#a3b4c6] bg-[#263d51] p-1 shadow-[2px_0_3px_rgba(0,0,0,0.4)] group-focus-visible:ring-2 group-focus-visible:ring-amber-300 sm:w-20">
                            <span className="flex h-full items-center justify-center rounded border border-[#8ea2b8] bg-[repeating-linear-gradient(45deg,#536877_0px,#536877_1px,#263d51_1px,#263d51_4px)] text-[#c2ced8]"><SuitIcon suit="Spades" className="h-6 w-6" /></span>
                        </span>
                    </button>
                ))}
                {yourTurn && !busy && <span aria-hidden="true" className="cut-hand pointer-events-none absolute bottom-2 left-1/2 z-40 text-4xl drop-shadow-lg">👆</span>}
            </div>
        </section>
    );
}
