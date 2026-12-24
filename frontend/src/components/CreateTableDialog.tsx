import type { NewTableRules } from "../services/ruleSets";
import { differsFromPreset, houseRuleDefaults, withHouseRule } from "../services/ruleSets";
import type { NewRoom } from "../services/publicRooms";
import type { GameSection } from "../services/siteNav";
import { createLabels } from "../services/siteNav";
import { labels } from "../services/uiText";
import { NewRoomVisibility } from "./RoomListing";
import RuleSetPicker from "./RuleSetPicker";
import Sheet from "./ui/Sheet";
import { pillPrimary } from "./ui/styles";

export type TableDraft = { isPublic: boolean; name: string; rules: NewTableRules };

/** The create form, over the lobby: who sees the table and, for Belote, its rules. */
export default function CreateTableDialog({ game, draft, onDraft, disabled, onCreate, onClose }: {
    game: GameSection;
    /** Kept by the lobby, so closing the form doesn't lose the choices. */
    draft: TableDraft;
    onDraft: (change: (draft: TableDraft) => TableDraft) => void;
    disabled: boolean;
    onCreate: (listing: NewRoom) => void;
    onClose: () => void;
}) {
    const { rules } = draft;
    return <Sheet title={createLabels[game]} wide={game === "belote"} onClose={onClose}>
        <div className="grid gap-5">
            <NewRoomVisibility isPublic={draft.isPublic} name={draft.name}
                onToggle={isPublic => onDraft(current => ({ ...current, isPublic }))} onName={name => onDraft(current => ({ ...current, name }))} />
            {game === "belote" && <RuleSetPicker inForm isHost busy={disabled} ruleSet={rules.ruleSet} houseRules={rules.houseRules} isCustom={differsFromPreset(rules)}
                onChange={ruleSet => onDraft(current => ({ ...current, rules: { ruleSet, houseRules: houseRuleDefaults[ruleSet] } }))}
                onHouseRule={(rule, value) => onDraft(current => ({ ...current, rules: { ...current.rules, houseRules: withHouseRule(current.rules.houseRules, rule, value) } }))} />}
            <button type="button" disabled={disabled} className={`${pillPrimary} w-full`}
                onClick={() => onCreate({ isPublic: draft.isPublic, name: draft.name, rules: game === "belote" ? rules : undefined })}>
                {labels.createRoom}
            </button>
            <p className="-mt-2 text-center text-xs text-muted">След това каниш приятели с кода на масата.</p>
        </div>
    </Sheet>;
}
