const stored = {
    "belotruse_session": "sessionStorage",
    "belotruse_poker_session": "sessionStorage",
    "belotruse_santase_session": "sessionStorage",
    "belotruse.guest-name": "sessionStorage",
    "belotruse_mutes": "sessionStorage",
    "belotruse_chunk_reload": "sessionStorage",
    "belotruse.settings": "localStorage",
    "belotruse.language": "localStorage",
    "belotruse.auth": "localStorage",
    "belotruse.auth-code-verifier": "localStorage"
} as const;

/** What the site keeps in the browser. Every language explains the same list. */
export function StoredList({ why }: { why: Record<keyof typeof stored, string> }) {
    return <dl className="divide-y divide-felt-700 rounded-xl border border-felt-700">
        {Object.entries(stored).map(([name, where]) => <div key={name} className="px-4 py-3">
            <dt className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-mono text-xs text-ink">{name}</span>
                <span className="text-xs text-muted">{where}</span>
            </dt>
            <dd className="mt-1 text-sm">{why[name as keyof typeof stored]}</dd>
        </div>)}
    </dl>;
}
