import { useState } from "react";
import {
    capotChoices, houseRuleDefaults, ruleSetNames, ruleSets, ruleSetScoring, tableRuleChoices, tableRulesNames,
    type HouseRule, type HouseRules, type RuleSet, type TableRules
} from "../services/ruleSets";

/**
 * Lobby control for the scoring rules: "Правила на масата" offers Русенски, Класически or Персонализирани.
 * "Настройки на правилата" (the preset it starts from and the three single rules on top) stays folded until opened,
 * or until Персонализирани is picked.
 * Picking Русенски or Класически again restores that preset's own rules (SetRuleSet resets the single rules).
 * The host switches; everyone else sees the same controls, read-only. Quick rooms always play Ruse rules.
 */
export default function RuleSetPicker({ ruleSet, houseRules, isCustom, isHost, busy, inForm = false, onChange, onHouseRule }: {
    ruleSet: RuleSet;
    houseRules: HouseRules;
    isCustom: boolean;
    isHost: boolean;
    busy: boolean;
    /** In the create form: left-aligned, without the lobby's top margin. */
    inForm?: boolean;
    onChange: (ruleSet: RuleSet) => void;
    onHouseRule: (rule: HouseRule, value: number) => void;
}) {
    // The host may open the settings before changing anything; the table only becomes custom once a rule differs.
    const [editing, setEditing] = useState(false);
    // Opened or closed by hand; until then it follows the choice.
    const [opened, setOpened] = useState<boolean | null>(null);
    const custom = isCustom || editing;
    const showSettings = opened ?? custom;
    const choice: TableRules = custom ? "custom" : ruleSet;
    const pick = (option: TableRules) => {
        setOpened(null);
        if (option === "custom") { setEditing(true); return; }
        setEditing(false);
        if (option !== ruleSet || isCustom) onChange(option);
    };

    return (
        <fieldset className={`min-w-0 ${inForm ? "" : "mt-4"}`} disabled={!isHost || busy}>
            <legend className={`w-full text-sm font-medium text-slate-200 ${inForm ? "" : "text-center"}`}>Правила на масата</legend>
            <p className={`mb-2.5 mt-0.5 text-xs text-muted ${inForm ? "" : "text-center"}`}>Избери готов вариант или настрой отделните правила.</p>
            <div role="radiogroup" aria-label="Правила на масата"
                className="grid grid-cols-[1fr_1fr_1.4fr] gap-1 rounded-xl border border-felt-700 bg-felt-900 p-1">
                {tableRuleChoices.map(option => {
                    const selected = option === choice;
                    return (
                        <button key={option} type="button" role="radio" aria-checked={selected}
                            onClick={() => { if (!selected) pick(option); }}
                            className={`min-h-11 rounded-lg px-0.5 text-xs font-semibold transition min-[360px]:text-[13px] ${selected
                                ? "bg-gold-500 text-felt-950"
                                : "text-slate-300 enabled:cursor-pointer enabled:hover:bg-white/10"} disabled:cursor-default`}>
                            {tableRulesNames[option]}
                        </button>
                    );
                })}
            </div>

            {/* A summary, unlike a button, still opens inside the disabled fieldset, so guests can read the rules. */}
            <details open={showSettings} className="group/rules mt-2.5 rounded-xl border border-white/10 bg-black/15">
                <summary onClick={event => { event.preventDefault(); setOpened(!showSettings); }}
                    className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-3 text-sm font-semibold text-soft transition hover:text-ink focus-visible:outline-2 focus-visible:outline-gold-400 [&::-webkit-details-marker]:hidden">
                    Настройки на правилата
                    <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4 shrink-0 text-muted transition-transform group-open/rules:rotate-180 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 7.5 5 5 5-5" /></svg>
                </summary>
                <div className="px-3 pb-1">
                <div className="flex min-h-11 items-center justify-between gap-3">
                    <span className="min-w-0">
                        <span className="block text-sm text-ink">Точкуване</span>
                        <span className="block text-xs text-muted">Базов вариант</span>
                    </span>
                    <span role="radiogroup" aria-label="Точкуване" className="flex shrink-0 gap-1 rounded-lg bg-felt-900 p-0.5">
                        {ruleSets.map(option => {
                            const selected = option === ruleSet;
                            return <button key={option} type="button" role="radio" aria-checked={selected}
                                onClick={() => { if (!selected) onChange(option); }}
                                className={`min-h-9 rounded-md px-2.5 text-xs font-semibold transition ${selected
                                    ? "bg-white/15 text-ink"
                                    : "text-slate-300 enabled:cursor-pointer enabled:hover:bg-white/10"} disabled:cursor-default`}>
                                {ruleSetNames[option]}
                            </button>;
                        })}
                    </span>
                </div>
                <ul className="divide-y divide-white/5 border-t border-white/5">
                    <SwitchRow label="Кертик" detail="Наказание за паднала игра и капо"
                        checked={houseRules.kertik} changed={houseRules.kertik !== houseRuleDefaults[ruleSet].kertik}
                        onToggle={on => onHouseRule("kertik", on ? 1 : 0)} />
                    <SwitchRow label="4 аса в Без коз" detail={`${ruleSetScoring.ruse.fourAcesNoTrump} точки`}
                        checked={houseRules.fourAces} changed={houseRules.fourAces !== houseRuleDefaults[ruleSet].fourAces}
                        onToggle={on => onHouseRule("fourAces", on ? 1 : 0)} />
                    <li className="flex min-h-12 items-center justify-between gap-3 py-1.5">
                        <span className="min-w-0">
                            <span className="block text-sm text-ink">Капо в Без коз<ChangedDot show={houseRules.noTrumpCapot !== houseRuleDefaults[ruleSet].noTrumpCapot} /></span>
                            <span className="block text-xs text-muted">Точки за мача, на 0</span>
                        </span>
                        <span role="radiogroup" aria-label="Капо в Без коз" className="flex shrink-0 gap-1 rounded-lg bg-felt-900 p-0.5">
                            {capotChoices.map(points => {
                                const selected = houseRules.noTrumpCapot === points;
                                return <button key={points} type="button" role="radio" aria-checked={selected}
                                    onClick={() => { if (!selected) onHouseRule("capot", points); }}
                                    className={`min-h-9 min-w-11 rounded-md text-sm font-semibold tabular-nums transition ${selected
                                        ? "bg-gold-500 text-felt-950"
                                        : "text-slate-300 enabled:cursor-pointer enabled:hover:bg-white/10"} disabled:cursor-default`}>
                                    {points}
                                </button>;
                            })}
                        </span>
                    </li>
                </ul>
                </div>
            </details>

            {(!inForm || custom) && <p className={`mt-2 text-xs text-muted ${inForm ? "" : "text-center"}`}>
                {isCustom ? "Персонализирани правила: мачът не влиза в рейтинга."
                    : custom ? "Промени отделно правило, за да персонализираш масата." : `${ruleSetNames[ruleSet]} правила, както в описанието.`}
                {!isHost && " Домакинът избира правилата."}
            </p>}
        </fieldset>
    );
}

function SwitchRow({ label, detail, checked, changed, onToggle }: {
    label: string;
    detail: string;
    checked: boolean;
    changed: boolean;
    onToggle: (on: boolean) => void;
}) {
    return (
        <li className="flex min-h-12 items-center justify-between gap-3 py-1.5">
            <span className="min-w-0">
                <span className="block text-sm text-ink">{label}<ChangedDot show={changed} /></span>
                <span className="block text-xs text-muted">{detail}</span>
            </span>
            <button type="button" role="switch" aria-checked={checked} aria-label={label}
                onClick={() => onToggle(!checked)}
                className={`relative h-7 w-12 shrink-0 rounded-full transition enabled:cursor-pointer disabled:cursor-default ${checked ? "bg-gold-500" : "bg-white/15"}`}>
                <span aria-hidden="true" className={`absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform motion-reduce:transition-none ${checked ? "translate-x-5" : ""}`} />
            </button>
        </li>
    );
}

/** Marks a rule that differs from the preset, so the table can see what was changed. */
function ChangedDot({ show }: { show: boolean }) {
    if (!show) return null;
    return <span title="Променено спрямо правилата" className="ml-1.5 inline-block size-1.5 rounded-full bg-amber-300 align-middle" />;
}

/** A small marker for Classic and personalised tables; plain Ruse is the default and needs none. */
export function RuleSetChip({ rules, className = "" }: { rules: TableRules; className?: string }) {
    if (rules === "ruse") return null;
    const custom = rules === "custom";
    return <span title={custom ? "Персонализирани правила" : "Класически правила"}
        className={`rounded-full px-1.5 py-px text-[10px] font-semibold ${custom ? "bg-amber-300/15 text-amber-200" : "bg-sky-400/15 text-sky-200"} ${className}`}>
        {custom ? "Персонализирани" : "Класически"}
    </span>;
}
