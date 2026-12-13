/** The BelotRuse wordmark with its spade. */
export default function Brand({ size = "md" }: { size?: "sm" | "md" }) {
    return <span className="flex items-center gap-3">
        <span aria-hidden="true" className={`${size === "sm" ? "text-2xl" : "text-4xl"} text-gold-500`}>♠</span>
        <span className={`${size === "sm" ? "text-xl" : "text-2xl"} font-bold tracking-tight`}>
            Belot<span className="text-gold-500">Ruse</span>
        </span>
    </span>;
}
