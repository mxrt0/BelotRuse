import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { reportReasons } from "../src/services/reports.ts";

test("the report reasons match the server's list", async () => {
    const source = await readFile(new URL("../../backend/BelotRuse.Api/Accounts/Reports.cs", import.meta.url), "utf8");
    const list = source.match(/Reasons = new HashSet<string>\(StringComparer\.Ordinal\) \{([^}]*)\}/);
    assert.ok(list, "Reports.cs should define ReportRules.Reasons");
    const server = [...list[1].matchAll(/"([a-z]+)"/g)].map(match => match[1]);
    assert.deepEqual(reportReasons.map(reason => reason.id), server);
    assert.ok(reportReasons.every(reason => /[А-Яа-я]/.test(reason.label)), "every reason has a Bulgarian label");
});
