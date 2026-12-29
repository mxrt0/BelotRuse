import { Fragment } from "react";
import type { VisibleCallout } from "../types/game";
import { gameNames } from "../services/localization";
import { declarationName, isSuitContract, tableEmojis } from "../services/callouts";
import AnimatedEmoji from "./AnimatedEmoji";
import SuitIcon from "./SuitIcon";
import { locale, t } from "../services/i18n";

const placements = {
    above: "bottom-full left-1/2 mb-2 -translate-x-1/2 after:top-full after:left-1/2 after:-translate-x-1/2 after:border-t-[#dff9fa] after:border-b-0",
    below: "top-full left-1/2 mt-2 -translate-x-1/2 after:bottom-full after:left-1/2 after:-translate-x-1/2 after:border-b-[#dff9fa] after:border-t-0",
    // For a player at the table's left edge: below lg the bubble starts at the avatar's edge, so it can't run off the screen.
    aboveStart: "bottom-full left-0 mb-2 after:top-full after:left-[22px] after:-translate-x-1/2 after:border-t-[#dff9fa] after:border-b-0 lg:left-1/2 lg:-translate-x-1/2 lg:after:left-1/2",
    belowStart: "top-full left-0 mt-2 after:bottom-full after:left-[22px] after:-translate-x-1/2 after:border-b-[#dff9fa] after:border-t-0 lg:left-1/2 lg:-translate-x-1/2 lg:after:left-1/2",
    left: "right-full top-1/2 mr-2 -translate-y-1/2 after:left-full after:top-1/2 after:-translate-y-1/2 after:border-l-[#dff9fa] after:border-r-0",
    right: "left-full top-1/2 ml-2 -translate-y-1/2 after:right-full after:top-1/2 after:-translate-y-1/2 after:border-r-[#dff9fa] after:border-l-0"
};

const isTierce = (call: VisibleCallout) => call.kind === "Sequence" && call.text === declarationName(false, 3);

export default function PlayerSpeechBubble({ callouts, name, position = "above" }: {
    callouts: VisibleCallout[];
    name: string;
    position?: keyof typeof placements;
}) {
    const tierceCount = callouts.filter(call => isTierce(call)).length;
    const firstTierce = callouts.find(call => isTierce(call));
    const shown = callouts.filter(call => !isTierce(call) || call === firstTierce)
        .map(call => call === firstTierce && tierceCount > 1 ? { ...call, text: t("{tierceCount} терци", { tierceCount }) } : call);
    const text = shown.map(call => call.text).join(" · ");
    // Belote's side players leave little room on a phone; a bubble that starts at the edge has the width for its longest word.
    const width = position === "aboveStart" || position === "belowStart" ? "max-w-[200px] break-words" : "max-w-[112px] break-words sm:max-w-[200px]";
    const hasQuickChat = shown.some(call => call.kind === "Reaction" && !tableEmojis.some(emoji => emoji.id === call.reaction));
    return (
        <div role="status" aria-label={`${name}: ${text}`} className={`pointer-events-none absolute z-40 w-max rounded-xl bg-[#dff9fa] px-2.5 py-2 text-center text-sm font-semibold leading-snug text-[#233844] shadow-lg after:absolute after:border-[8px] after:border-transparent sm:px-4 sm:text-base ${hasQuickChat ? "" : width} ${placements[position]}`}>
            {shown.map((call, index) => (
                <Fragment key={call.id}>
                    {index > 0 && (hasQuickChat ? <br /> : " · ")}
                    {call.kind === "Bid" && isSuitContract(call.contract) ? (
                        <span className="inline-flex items-center gap-1 align-middle">
                            <SuitIcon suit={call.contract} colored className="size-4" />
                            {gameNames[call.contract].toLocaleUpperCase(locale)}
                        </span>
                    ) : call.kind === "Reaction" ? (
                        tableEmojis.some(emoji => emoji.id === call.reaction)
                            ? <AnimatedEmoji id={call.reaction!} />
                            : <span className="whitespace-nowrap text-[10px] sm:text-sm">{call.text}</span>
                    ) : call.text.toLocaleUpperCase(locale)}
                </Fragment>
            ))}
        </div>
    );
}
