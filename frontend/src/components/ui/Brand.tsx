import { brand } from "../../services/brand";

// The logo: a spade built from a green and a gold half, inside a broken triangle. public/favicon.svg is a
// simplified copy (no small triangles, thicker strokes) that stays readable at 16 and 32 px.
const green = [
    "M199 54 222 92Q207 106 199 125 191 106 175 92Z",
    "M184 153 128 171 66 266C42 312 68 370 130 371 166 370 190 352 197 328 206 354 232 371 266 371 290 371 308 361 320 344L294 305C290 326 274 337 253 337 225 337 203 316 199 279 195 316 172 337 146 337 110 337 90 302 107 272Z",
    "M194 328C194 374 176 412 128 433H268C222 412 204 374 201 328Z"
];
const gold = [
    "M166 106 138 149 187 135Q182 119 166 106Z",
    "M231 106 258 149 210 136Q215 119 231 106Z",
    "M212 154 270 172 328 264Q342 296 330 329Z",
    "M43 303 2 367H74Q45 345 43 303Z",
    "M351 300 394 367H321Q349 345 351 300Z"
];

/** The logo without the name. `mono` draws it in the text colour, for faint watermarks. */
export function LogoMark({ className = "size-9", mono = false }: { className?: string; mono?: boolean }) {
    return <svg viewBox="0 48 396 390" aria-hidden="true" className={`shrink-0 ${className}`}>
        <path d={green.join("")} fill={mono ? "currentColor" : "#22f58c"} />
        <path d={gold.join("")} fill={mono ? "currentColor" : "#e5be78"} />
    </svg>;
}

/** The site's name, with its second part in gold (`accent` picks the colour class). */
export function Wordmark({ accent = "text-gold-500" }: { accent?: string }) {
    return <>{brand.wordmark[0]}<span className={accent}>{brand.wordmark[1]}</span></>;
}

/** The logo beside the name. */
export default function Brand() {
    return <span className="flex items-center gap-2.5 max-[359px]:gap-1.5">
        <LogoMark className="size-9 max-[359px]:size-7" />
        <span className="text-xl font-bold tracking-tight max-[359px]:text-lg"><Wordmark /></span>
    </span>;
}
