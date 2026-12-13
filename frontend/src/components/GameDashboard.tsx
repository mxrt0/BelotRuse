import { useAccount } from "../services/account";
import AccountButton from "./AccountButton";
import PlayingCard from "./PlayingCard";
import SiteFooter from "./ui/SiteFooter";

const displayHand = [
    { suit: "Clubs", rank: "Jack" },
    { suit: "Diamonds", rank: "Jack" },
    { suit: "Hearts", rank: "Jack" },
    { suit: "Spades", rank: "Jack" }
];

function PokerChipStack({ color, className }: { color: string; className: string }) {
    return <svg viewBox="0 0 100 80" className={className} fill={color}>
        {[52, 44, 36, 28].map(y => <g key={y}>
            <ellipse cx="50" cy={y + 5} rx="43" ry="19" fill="#100e17" opacity=".5" />
            <ellipse cx="50" cy={y} rx="43" ry="19" stroke="#f7e9d0" strokeWidth="2" />
            <ellipse cx="50" cy={y} rx="39" ry="16" fill="none" stroke="#f7e9d0" strokeWidth="6" strokeDasharray="10 13" />
        </g>)}
        <ellipse cx="50" cy="28" rx="28" ry="11" stroke="#f7e9d0" strokeWidth="1.5" />
        <path d="m50 21 7 7-7 7-7-7Z" fill="#f7e9d0" />
    </svg>;
}

export default function GameDashboard({ onChooseBelote, onChoosePoker }: {
    onChooseBelote: () => void;
    onChoosePoker: () => void;
}) {
    const account = useAccount();
    return (
        <main className="min-h-dvh bg-[#0b1413] px-5 text-[#f6f4eb] selection:bg-amber-400/30 sm:px-8">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(ellipse_at_top,#193d30_0%,transparent_75%)]" />
            <div className="relative mx-auto max-w-5xl">
                <header className="relative flex h-20 items-center justify-center border-b border-[#29463b]">
                    {account.status !== "off" && account.status !== "loading" && <a href="#/leaderboard" aria-label="Класиране" title="Класиране"
                        className="absolute left-0 flex min-h-10 items-center gap-2 rounded-full border border-white/10 px-3 text-sm font-medium text-[#c9d4cd] transition hover:border-[#e5be78]/50 hover:text-[#f6f4eb]">
                        <svg viewBox="0 0 20 20" aria-hidden="true" className="size-[18px] text-[#e5be78]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M6 3.5h8v4a4 4 0 0 1-8 0Zm0 1.5H3.5v1A2.5 2.5 0 0 0 6 8.5M14 5h2.5v1A2.5 2.5 0 0 1 14 8.5M10 11.5V14m-3 2.5h6M8 14h4v2.5H8Z" />
                        </svg>
                        <span className="hidden sm:inline">Класиране</span>
                    </a>}
                    <AccountButton className="absolute right-0" />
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
                            className="group relative flex min-h-80 cursor-pointer flex-col overflow-hidden rounded-3xl border border-[#956473] bg-[#39232c] p-6 text-left shadow-xl transition-[transform,border-color,box-shadow] duration-300 hover:border-[#e5be78] hover:shadow-[0_16px_40px_#10091080,0_0_30px_#d39a5520] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5be78] motion-safe:hover:-translate-y-1 sm:min-h-[400px] sm:p-8">
                            <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_55%_30%,#ad657c55,transparent_70%)]" />
                            <div aria-hidden="true" className="pointer-events-none relative flex flex-1 items-center justify-center pb-6 pt-3">
                                <div className="relative h-36 w-56 transition-transform duration-300 motion-safe:group-hover:-translate-y-1 motion-safe:group-hover:rotate-2 sm:h-44">
                                    <div className="absolute left-[68px] top-0 -rotate-12 transition-transform duration-300 motion-safe:group-hover:-rotate-[17deg]">
                                        <PlayingCard card={{ suit: "Hearts", rank: "Ace" }} />
                                    </div>
                                    <div className="absolute left-[114px] top-0 rotate-12 transition-transform duration-300 motion-safe:group-hover:rotate-[17deg]">
                                        <PlayingCard card={{ suit: "Clubs", rank: "Ace" }} />
                                    </div>
                                    <PokerChipStack color="#a3475d" className="absolute -left-1 bottom-0 w-24 drop-shadow-lg sm:w-28" />
                                    <PokerChipStack color="#bd914d" className="absolute bottom-[-10px] left-12 w-24 drop-shadow-lg sm:left-14 sm:w-28" />
                                    <svg viewBox="0 0 24 24" className="absolute -top-3 left-6 size-5 text-[#f5d99c]" fill="currentColor"><path d="m12 0 3 9 9 3-9 3-3 9-3-9-9-3 9-3Z" /></svg>
                                </div>
                            </div>
                            <div className="relative flex items-end justify-between gap-4">
                                <div>
                                    <h2 id="poker-title" className="text-3xl font-semibold sm:text-4xl">Покер</h2>
                                </div>
                                <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-[#e5be78] text-[#35212b] shadow-[0_4px_16px_#0003] transition-transform duration-300 motion-safe:group-hover:translate-x-1">
                                    <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
                                </span>
                            </div>
                        </button>
                    </div>
                </section>
                <SiteFooter />
            </div>
        </main>
    );
}
