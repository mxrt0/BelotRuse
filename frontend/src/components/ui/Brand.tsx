import { brand } from "../../services/brand";

/** The site's name, with its second part in gold (`accent` picks the colour class). */
export function Wordmark({ accent = "text-gold-500" }: { accent?: string }) {
    return <>{brand.wordmark[0]}<span className={accent}>{brand.wordmark[1]}</span></>;
}

/** The wordmark with its spade. */
export default function Brand({ size = "md" }: { size?: "sm" | "md" }) {
    return <span className="flex items-center gap-3">
        <span aria-hidden="true" className={`${size === "sm" ? "text-2xl" : "text-4xl"} text-gold-500`}>♠</span>
        <span className={`${size === "sm" ? "text-xl" : "text-2xl"} font-bold tracking-tight`}>
            <Wordmark />
        </span>
    </span>;
}
