export default function SuitIcon({ suit, className = "", colored = false }: {
    suit: string;
    className?: string;
    colored?: boolean;
}) {
    const color = suit === "Hearts" || suit === "Diamonds" ? "text-[#be2940]" : "text-[#17241d]";
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor" className={`block shrink-0 ${colored ? color : ""} ${className}`}>
            {suit === "Hearts" && <path d="M12 21 3.6 12.7C-1.5 7.5 5.7-.5 12 6c6.3-6.5 13.5 1.5 8.4 6.7Z" />}
            {suit === "Diamonds" && <path d="m12 2 9 10-9 10L3 12Z" />}
            {suit === "Spades" && <path d="M12 2c-2 3-9 7.2-9 12a5 5 0 0 0 8 3.8C10.8 20 10 21 8 22h8c-2-1-2.8-2-3-4.2A5 5 0 0 0 21 14c0-4.8-7-9-9-12Z" />}
            {suit === "Clubs" && <>
                <circle cx="12" cy="6" r="4" /><circle cx="6" cy="13" r="4" /><circle cx="18" cy="13" r="4" />
                <path d="M10 9h4v6c0 4 0 5 3 7H7c3-2 3-3 3-7Z" />
            </>}
        </svg>
    );
}
