import { tableEmojis } from "../services/callouts";

export default function AnimatedEmoji({ id }: { id: string }) {
    const emoji = tableEmojis.find(item => item.id === id);
    if (!emoji) return null;

    return (
        <span aria-hidden="true" className="reaction-emoji relative inline-block text-[1.6rem] leading-none"
            data-emoji={emoji.id}>
            {id === "GoldTooth" ? (
                <svg viewBox="0 0 32 32" className="size-[1.6rem]">
                    <circle cx="16" cy="16" r="15" fill="#ffd45e" />
                    <path d="M8 12q2-5 5 0m6 0q2-5 5 0" fill="none" stroke="#57330e" strokeWidth="2" strokeLinecap="round" />
                    <path d="M7 17h18q-1 9-9 9t-9-9Z" fill="#57330e" />
                    <path d="M8 17h16l-1 4H9Z" fill="#fff9e9" />
                    <path className="reaction-gold-tooth" d="M17 17h4v4h-4Z" fill="#e9a113" />
                </svg>
            ) : emoji.text}
            {id === "Cry" && <span className="reaction-tear absolute left-[22%] top-[52%] block size-[0.32rem] rounded-[50%_0_50%_50%] bg-sky-400 rotate-[-45deg]" />}
            {id === "Snore" &&<span className="reaction-snore absolute -right-1 -top-1 text-[0.55rem] font-black text-sky-600">zZ</span>}
        </span>
    );
}
