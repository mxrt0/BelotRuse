import PlayingCard from "./PlayingCard";

const displayHand = [
    { suit: "Clubs", rank: "Jack" },
    { suit: "Diamonds", rank: "Jack" },
    { suit: "Hearts", rank: "Jack" },
    { suit: "Spades", rank: "Jack" }
];

export default function GameDashboard({ onChooseBelote, onChoosePoker }: {
    onChooseBelote: () => void;
    onChoosePoker: () => void;
}) {
    return (
        <main className="min-h-dvh bg-[#0b1413] px-5 text-[#f6f4eb] selection:bg-amber-400/30 sm:px-8">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(ellipse_at_top,#193d30_0%,transparent_75%)]" />
            <div className="relative mx-auto max-w-5xl">
                <header className="flex h-20 items-center justify-center border-b border-[#29463b]">
                    <span className="mr-3 text-3xl text-[#e5be78]" aria-hidden="true">♠</span>
                    <span className="text-2xl font-bold tracking-tight">Belot<span className="text-[#e5be78]">Ruse</span></span>
                </header>
                <section aria-labelledby="games-title" className="pb-10 pt-10 sm:pb-16 sm:pt-16">
                    <h1 id="games-title" className="mb-7 text-3xl font-semibold tracking-tight sm:mb-10 sm:text-4xl">Избери игра</h1>
                    <div className="grid gap-5 sm:grid-cols-[1.25fr_1fr] sm:gap-6">
                        <button type="button" onClick={onChooseBelote}
                            aria-label="Играй белот"
                            className="group relative flex min-h-80 cursor-pointer flex-col overflow-hidden rounded-3xl border border-[#6d8c72] bg-[#174733] p-6 text-left shadow-xl transition duration-200 hover:border-[#e5be78] hover:bg-[#1d553c] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5be78] sm:min-h-[400px] sm:p-8">
                            <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_65%_25%,#41835b55,transparent_75%)]" />
                            <div aria-hidden="true" className="pointer-events-none relative flex flex-1 items-center justify-center pb-6 pt-3">
                                <div className="relative h-36 w-56 transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transition-none sm:h-44">
                                    {displayHand.map((card, index) => (
                                        <div key={card.suit} className="absolute left-1/2 top-0 -ml-[34px] origin-[50%_130%] sm:-ml-[46px]"
                                            style={{ transform: `translateX(${(index - 1.5) * 29}px) rotate(${(index - 1.5) * 12}deg)` }}>
                                            <PlayingCard card={card} />
                                        </div>
                                    ))}
                                </div>
                            </div>
                            <div className="relative flex items-end justify-between gap-4">
                                <div>
                                    <h2 className="text-3xl font-semibold sm:text-4xl">Белот</h2>
                                </div>
                                <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[#e5be78] text-[#17241d] shadow-[0_4px_16px_#0003] transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden="true">
                                    <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M5 12h14m-6-6 6 6-6 6" />
                                    </svg>
                                </span>
                            </div>
                        </button>
                        <button type="button" onClick={onChoosePoker} aria-label="Играй покер"
                            className="group relative flex min-h-44 cursor-pointer flex-col justify-end overflow-hidden rounded-3xl border border-[#754d58] bg-[#39232c] p-6 text-left transition hover:border-[#e5be78] sm:min-h-[400px] sm:p-8">
                            <span aria-hidden="true" className="absolute right-6 top-4 text-8xl leading-none text-[#d4ab8d]/20 sm:right-8 sm:top-14 sm:text-[160px]">♠</span>
                            <div className="relative flex items-end justify-between gap-4">
                                <div>
                                    <h2 id="poker-title" className="text-3xl font-semibold sm:text-4xl">Покер</h2>
                                </div>
                                <span aria-hidden="true" className="grid size-12 place-items-center rounded-full border border-[#d6b99a]/50 text-[#e5be78]">
                                    <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
                                </span>
                            </div>
                        </button>
                    </div>
                </section>
            </div>
        </main>
    );
}
