import SuitIcon from "./SuitIcon";

export default function CardBack({ className = "" }: { className?: string }) {
    return (
        <span aria-hidden="true" className={`block h-full w-full rounded border-2 border-[var(--back-border)] bg-[var(--back-bg)] p-0.5 shadow-md ${className}`}>
            <span className="flex h-full w-full items-center justify-center rounded-sm border border-[var(--back-inner)] bg-[repeating-linear-gradient(45deg,var(--back-stripe)_0px,var(--back-stripe)_1px,var(--back-bg)_1px,var(--back-bg)_4px)] text-[var(--back-icon)]">
                <SuitIcon suit="Spades" className="h-3 w-3" />
            </span>
        </span>
    );
}
