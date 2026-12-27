// Every English text, by the Bulgarian it replaces. Files here may import only types from the app (see services/i18n.ts).
import type { Dictionary } from "../../services/i18n.ts";
import { account } from "./account.ts";
import { lobby } from "./lobby.ts";
import { site } from "./site.ts";

export const parts = { account, lobby, site };
const en: Dictionary = Object.assign({}, ...Object.values(parts));
export default en;
