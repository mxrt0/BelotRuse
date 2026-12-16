import { ruleSetHint, ruleSetNames, ruleSets, type RuleSet } from "../services/ruleSets";

/** Lobby control for the scoring rules: the host switches, everyone else sees the choice. Quick rooms always play Ruse rules. */
export default function RuleSetPicker({ ruleSet, isHost, busy, onChange }: {
    ruleSet: RuleSet;
    isHost: boolean;
    busy: boolean;
    onChange: (ruleSet: RuleSet) => void;
}) {
    return (
        <fieldset className="mt-4" disabled={!isHost || busy}>
            <legend className="mb-2 w-full text-center text-sm font-medium text-slate-200">Правила</legend>
            <div role="radiogroup" aria-label="Правила за точките"
                className="grid grid-cols-2 gap-1 rounded-xl border border-felt-700 bg-felt-900 p-1">
                {ruleSets.map(option => {
                    const selected = option === ruleSet;
                    return (
                        <button key={option} type="button" role="radio" aria-checked={selected}
                            onClick={() => { if (!selected) onChange(option); }}
                            className={`min-h-10 rounded-lg text-sm font-semibold transition ${selected
                                ? "bg-gold-500 text-felt-950"
                                : "text-slate-300 enabled:cursor-pointer enabled:hover:bg-white/10"} disabled:cursor-default`}>
                            {ruleSetNames[option]}
                        </button>
                    );
                })}
            </div>
            <p className="mt-2 text-center text-xs text-muted">
                {ruleSetHint(ruleSet)}
                {!isHost && " Домакинът избира правилата."}
            </p>
        </fieldset>
    );
}

/** A small marker for Classic tables; Ruse is the default and needs none. */
export function ClassicChip({ className = "" }: { className?: string }) {
    return <span title="Класически правила"
        className={`rounded-full bg-sky-400/15 px-1.5 py-px text-[10px] font-semibold text-sky-200 ${className}`}>
        Класически
    </span>;
}
