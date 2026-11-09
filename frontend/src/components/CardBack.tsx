import SuitIcon from "./SuitIcon";

export default function CardBack({ className = "" }: { className?: string }) {
    return (
        <span aria-hidden="true" className={`block h-full w-full rounded border-2 border-[#a3b4c6] bg-[#263d51] p-0.5 shadow-md ${className}`}>
            <span className="flex h-full w-full items-center justify-center rounded-sm border border-[#8ea2b8]/70 bg-[repeating-linear-gradient(45deg,#536877_0px,#536877_1px,#263d51_1px,#263d51_4px)] text-[#c2ced8]">
                <SuitIcon suit="Spades" className="h-3 w-3" />
            </span>
        </span>
    );
}
