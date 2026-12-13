import assert from "node:assert/strict";
import test from "node:test";
import { pagePath, parseMonitoringConfig } from "../src/services/monitoringConfig.ts";

test("monitoring stays off unless the server sends usable settings", () => {
    assert.deepEqual(parseMonitoringConfig(null), { sentryDsn: null, umami: null });
    assert.deepEqual(parseMonitoringConfig({ accounts: false, sentryDsn: null, umamiWebsiteId: null }), { sentryDsn: null, umami: null });
    assert.deepEqual(parseMonitoringConfig({ sentryDsn: "http://key@o1.ingest.sentry.io/2", umamiWebsiteId: "a b", umamiScriptUrl: "https://cloud.umami.is/script.js" }),
        { sentryDsn: null, umami: null });
    assert.deepEqual(parseMonitoringConfig({
        sentryDsn: "https://key@o1.ingest.sentry.io/2",
        umamiWebsiteId: "94db1cb1-74f4-4a40-ad6c-962362670409",
        umamiScriptUrl: "https://cloud.umami.is/script.js"
    }), {
        sentryDsn: "https://key@o1.ingest.sentry.io/2",
        umami: { websiteId: "94db1cb1-74f4-4a40-ad6c-962362670409", scriptUrl: "https://cloud.umami.is/script.js" }
    });
});

test("visits name the page but never a room code", () => {
    assert.equal(pagePath(""), "/");
    assert.equal(pagePath("#/"), "/");
    assert.equal(pagePath("#/belote?room=ABC234"), "/belote");
    assert.equal(pagePath("#/poker/rules"), "/poker/rules");
});
