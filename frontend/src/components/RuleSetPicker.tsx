import { useState } from "react";
import {
    capotChoices, houseRuleDefaults, ruleSetNames, ruleSets, ruleSetScoring, tableRuleChoices, tableRulesNames,
    type HouseRule, type HouseRules, type RuleSet, type TableRules
} from "../services/ruleSets";

/**
 * Lobby control for the scoring rules: "Правила на масата" offers Русенски, Класически or Персонализирани.
 * Персонализирани opens "Настройки на правилата": the preset it starts from and the three single rules on top.
 * Picking Русенски or Класически again restores that preset's own rules (SetRuleSet resets the single rules).
 * The host switches; everyone else sees the same controls, read-only. Quick rooms always play Ruse rules.
 */
export default function RuleSetPicker({ ruleSet, houseRules, isCustom, isHost, busy, onChange, onHouseRule }: {
    ruleSet: RuleSet;
    houseRules: HouseRules;
    isCustom: boolean;
    isHost: boolean;
    busy: boolean;
    onChange: (ruleSet: RuleSet) => void;
    onHouseRule: (rule: HouseRule, value: number) => void;
}) {
    // The host may open the settings before changing anything; the table only becomes custom once a rule differs.
    const [editing, setEditing] = useState(false);
    const custom = isCustom || editing;
    const choice: TableRules = custom ? "custom" : ruleSet;
    const pick = (option: TableRules) => {
        if (option === "custom") { setEditing(true); return; }
        setEditing(false);
        if (option !== ruleSet || isCustom) onChange(option);
    };

    return (
        <fieldset className="mt-4" disabled={!isHost || busy}>
            <legend className="w-full text-center text-sm font-medium text-slate-200">Правила на масата</legend>
            <p className="mb-2.5 mt-0.5 text-center text-xs text-muted">Избери готов вариант или настрой отделните правила.</p>
            <div role="radiogroup" aria-label="Правила на масата"
                className="grid grid-cols-3 gap-1 rounded-xl border border-felt-700 bg-felt-900 p-1">
                {tableRuleChoices.map(option => {
                    const selected = option === choice;
                    return (
                        <button key={option} type="button" role="radio" aria-checked={selected}
                            onClick={() => { if (!selected) pick(option); }}
                            className={`min-h-11 rounded-lg px-1 text-[13px] font-semibold transition sm:text-sm ${selected
                                ? "bg-gold-500 text-felt-950"
                                : "text-slate-300 enabled:cursor-pointer enabled:hover:bg-white/10"} disabled:cursor-default`}>
                            {tableRulesNames[option]}
                        </button>
                    );
                })}
            </div>

            {custom && <section aria-label="Настройки на правилата" className="mt-2.5 rounded-xl border border-white/10 bg-black/15 px-3 pb-1 pt-2.5">
                <h3 className="text-xs font-semibold text-soft">Настройки на правилата</h3>
                <div className="mt-2 flex min-h-11 items-center justify-between gap-3">
                    <span className="min-w-0">
                        <span className="block text-sm text-ink">Точкуване</span>
                        <span className="block text-xs text-muted">Основата, върху която променяш</span>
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
            </section>}

            <p className="mt-2 text-center text-xs text-muted">
                {isCustom ? "Персонализирани правила: мачът не влиза в рейтинга."
                    : custom ? "Промени отделно правило, за да персонализираш масата." : `${ruleSetNames[ruleSet]} правила, както в описанието.`}
                {!isHost && " Домакинът избира правилата."}
            </p>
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
