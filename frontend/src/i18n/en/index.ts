// Every English text, by the Bulgarian it replaces. Files here may import only types from the app (see services/i18n.ts).
import type { Dictionary } from "../../services/i18n.ts";
import { account } from "./account.ts";
import { lesson } from "./lesson.ts";
import { lobby } from "./lobby.ts";
import { pages } from "./pages.ts";
import { server } from "./server.ts";
import { site } from "./site.ts";
import { tables } from "./tables.ts";

export const parts = { account, lesson, lobby, pages, server, site, tables };
const en: Dictionary = Object.assign({}, ...Object.values(parts));
export default en;
