import type { ReactNode } from "react";
import type { AchievementIcon } from "../../services/achievements";

const art: Record<AchievementIcon, ReactNode> = {
    spade: <path d="M12 4c3 3.6 6 5.4 6 8.4a3 3 0 0 1-5 2.2L14 18h-4l1-3.400a3 3 0 0 1-5-2.200C6 9.400 9 7.600 12 4Z" fill="currentColor" />,
    crown: <path d="m5 8 3.500 3L12 6l3.500 5L19 8l-1.300 8.500H6.300Z" fill="currentColor" />,
    chip: <><circle cx="12" cy="12" r="6.500" stroke="currentColor" strokeWidth="2.600" strokeDasharray="4 2.800" /><circle cx="12" cy="12" r="2.600" fill="currentColor" /></>,
    "66": <text x="12" y="15.600" textAnchor="middle" fontSize="10" fontWeight="800" fill="currentColor">66</text>,
    cards: <><rect x="5.500" y="7" width="7" height="10.500" rx="1.200" transform="rotate(-12 9 12)" fill="currentColor" opacity=".55" /><rect x="11" y="6.500" width="7" height="10.500" rx="1.200" transform="rotate(10 14.500 12)" fill="currentColor" /></>,
    medal: <path d="M8 5h8v3.500a4 4 0 0 1-8 0ZM11.200 12.500h1.600V15H15v2H9v-2h2.200Z" fill="currentColor" />,
    star: <path d="m12 5 2.100 4.500 4.900.6-3.600 3.400.9 4.900-4.300-2.400-4.300 2.400.9-4.900L5 10.100l4.900-.6Z" fill="currentColor" />,
    flame: <path d="M12.500 4c.4 3 4.500 4.600 4.500 9a5 5 0 0 1-10 0c0-2 1-3.300 2-4.200.2 1.300.7 2 1.500 2.400C10.300 8.700 10.800 6 12.500 4Z" fill="currentColor" />,
    times: <text x="12" y="15.600" textAnchor="middle" fontSize="10" fontWeight="800" fill="currentColor">×2</text>,
    lock: <><rect x="6.500" y="11" width="11" height="7.500" rx="1.500" fill="currentColor" /><path d="M9 11V8.500a3 3 0 0 1 6 0V11" stroke="currentColor" strokeWidth="1.800" /></>
};

/** The hexagon of an achievement: gold once earned, grey before. */
export default function AchievementBadge({ icon, earned, className = "size-12" }: { icon: AchievementIcon; earned: boolean; className?: string }) {
    return <span aria-hidden="true" className={`relative grid shrink-0 place-items-center ${earned ? "text-gold-400" : "text-white/35"} ${className}`}>
        <svg viewBox="0 0 48 52" className="absolute inset-0 size-full" strokeWidth="2.500" strokeLinejoin="round"><path d="M24 3 44 14.500v23L24 49 4 37.500v-23Z" fill={earned ? "#17452f" : "#1b2723"} stroke="currentColor" /></svg>
        <svg viewBox="0 0 24 24" className="relative size-[58%]" fill="none">{art[icon]}</svg>
    </span>;
}
