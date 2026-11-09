const placements = {
    above: "bottom-full left-1/2 mb-2 -translate-x-1/2 after:top-full after:left-1/2 after:-translate-x-1/2 after:border-t-[#dff9fa] after:border-b-0",
    below: "top-full left-1/2 mt-2 -translate-x-1/2 after:bottom-full after:left-1/2 after:-translate-x-1/2 after:border-b-[#dff9fa] after:border-t-0",
    left: "right-full top-1/2 mr-2 -translate-y-1/2 after:left-full after:top-1/2 after:-translate-y-1/2 after:border-l-[#dff9fa] after:border-r-0",
    right: "left-full top-1/2 ml-2 -translate-y-1/2 after:right-full after:top-1/2 after:-translate-y-1/2 after:border-r-[#dff9fa] after:border-l-0"
};

export default function PlayerSpeechBubble({ text, name, position = "above" }: {
    text: string;
    name: string;
    position?: keyof typeof placements;
}) {
    return (
        <div role="status" aria-label={`${name}: ${text}`} className={`pointer-events-none absolute z-40 w-max max-w-[112px] break-words rounded-xl bg-[#dff9fa] px-3 py-2 text-center text-sm font-semibold leading-snug text-[#233844] shadow-lg after:absolute after:border-[8px] after:border-transparent sm:max-w-[200px] sm:px-4 sm:py-3 sm:text-base ${placements[position]}`}>
            {text.toLocaleUpperCase("bg-BG")}
        </div>
    );
}
