import test from "node:test";
import assert from "node:assert/strict";
import { authReturnUrl, cleanAuthUrl, hasPasswordLogin, nameFromProfile, readAuthRedirect } from "../src/services/authRedirect.ts";

test("reset links are recognised, and Supabase failures are reported", () => {
    assert.deepEqual(readAuthRedirect("https://site.test/?reset&code=abc#/"), { reset: true, confirm: false, failed: false });
    assert.deepEqual(readAuthRedirect("https://site.test/?google&code=abc"), { reset: false, confirm: false, failed: false });
    assert.deepEqual(readAuthRedirect("https://site.test/?reset&error=access_denied&error_code=otp_expired#/profile"), { reset: true, confirm: false, failed: true });
    assert.deepEqual(readAuthRedirect("https://site.test/?confirm&code=abc"), { reset: false, confirm: true, failed: false });
});

test("a link without a marker is an email confirmation, never Google", () => {
    assert.deepEqual(readAuthRedirect("https://site.test/?code=abc"), { reset: false, confirm: true, failed: false });
    assert.deepEqual(readAuthRedirect("https://site.test/#error=access_denied&error_code=otp_expired&sb="), { reset: false, confirm: true, failed: true });
    assert.deepEqual(readAuthRedirect("https://site.test/?error=invalid_request&error_code=bad_oauth_state"), { reset: false, confirm: false, failed: true });
});

test("an email link's error arrives in the hash", () => {
    const hash = "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&sb=";
    assert.deepEqual(readAuthRedirect(`https://site.test/?confirm${hash}`), { reset: false, confirm: true, failed: true });
    assert.deepEqual(readAuthRedirect(`https://site.test/?reset${hash}`), { reset: true, confirm: false, failed: true });
    assert.equal(cleanAuthUrl(`https://site.test/?confirm${hash}`), "https://site.test/");
});

test("cleaning the address drops the sign-in parameters and keeps the hash route", () => {
    assert.equal(cleanAuthUrl("https://site.test/?reset&code=abc#/belote?room=ABCDE"), "https://site.test/#/belote?room=ABCDE");
    assert.equal(cleanAuthUrl("https://site.test/?error=x&error_description=Link+expired&keep=1#/"), "https://site.test/?keep=1#/");
    assert.equal(cleanAuthUrl("https://site.test/#/poker"), null);
});

test("return addresses point at the site's root", () => {
    assert.equal(authReturnUrl("https://site.test/", "google"), "https://site.test/?google");
    assert.equal(authReturnUrl("https://site.test/en/", "google"), "https://site.test/en/?google");
    assert.equal(authReturnUrl("https://site.test/", "reset"), "https://site.test/?reset");
    assert.equal(authReturnUrl("https://site.test/", "confirm"), "https://site.test/?confirm");
    assert.equal(cleanAuthUrl("https://site.test/?confirm&code=abc#/"), "https://site.test/#/");
});

test("a Google name is cleaned and trimmed to the 24 characters the server allows", () => {
    assert.equal(nameFromProfile({ full_name: "  Мартин   Терзиев " }), "Мартин Терзиев");
    assert.equal(nameFromProfile({ name: "Ivan" }), "Ivan");
    assert.equal(nameFromProfile({ full_name: "Александър Константинов Петров" }).length, 23);
    assert.equal(nameFromProfile({ full_name: "Bad\u0007Name" }), "BadName");
    assert.equal(nameFromProfile(null), "");
    assert.equal(nameFromProfile({ full_name: 5 }), "");
});

test("only Google-only accounts lose the password form", () => {
    assert.equal(hasPasswordLogin({ provider: "email", providers: ["email"] }), true);
    assert.equal(hasPasswordLogin({ provider: "google", providers: ["google"] }), false);
    assert.equal(hasPasswordLogin({ provider: "google", providers: ["google", "email"] }), true);
    assert.equal(hasPasswordLogin(undefined), true);
});
