const choices = [5, 8, 10, 15, 20, 30, 45];

export default function TurnTimerPicker({ seconds, isHost, busy, onChange }: {
    seconds: number;
    isHost: boolean;
    busy: boolean;
    onChange: (seconds: number) => void;
}) {
    return (
        <fieldset className="mt-6" disabled={!isHost || busy}>
            <legend className="mb-2 w-full text-center text-sm font-medium text-slate-200">Време за ход</legend>
            <div role="radiogroup" aria-label="Време за ход в секунди"
                className="grid grid-cols-7 gap-1 rounded-xl border border-felt-700 bg-felt-900 p-1">
                {choices.map(choice => {
                    const selected = choice === seconds;
                    return (
                        <button key={choice} type="button" role="radio" aria-checked={selected}
                            aria-label={`${choice} секунди`}
                            onClick={() => { if (!selected) onChange(choice); }}
                            className={`min-h-10 rounded-lg text-sm font-semibold tabular-nums transition ${selected
                                ? "bg-gold-500 text-felt-950"
                                : "text-slate-300 enabled:cursor-pointer enabled:hover:bg-white/10"} disabled:cursor-default`}>
                            {choice}с
                        </button>
                    );
                })}
            </div>
            {!isHost && <p className="mt-2 text-center text-xs text-muted">Домакинът избира времето за ход.</p>}
        </fieldset>
    );
}
