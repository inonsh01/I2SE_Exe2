import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizePrefs, PREF_DEFAULTS } from "./prefs.js";

test("empty or missing input gives the defaults", () => {
  assert.deepEqual(normalizePrefs(), PREF_DEFAULTS);
  assert.deepEqual(normalizePrefs(null), PREF_DEFAULTS);
  assert.deepEqual(normalizePrefs({}), PREF_DEFAULTS);
});

test("the code can be turned off, nothing else turns it off", () => {
  assert.equal(normalizePrefs({ requireCode: false }).requireCode, false);
  assert.equal(normalizePrefs({ requireCode: "no" }).requireCode, true);
});

test("numbers are rounded and kept inside the limits", () => {
  assert.equal(normalizePrefs({ codePeriodSec: 1 }).codePeriodSec, 5);
  assert.equal(normalizePrefs({ codePeriodSec: 9999 }).codePeriodSec, 60);
  assert.equal(normalizePrefs({ maxDistanceM: 10 }).maxDistanceM, 20);
  assert.equal(normalizePrefs({ maxDistanceM: 250.4 }).maxDistanceM, 250);
});

test("garbage numbers fall back to the defaults", () => {
  assert.equal(normalizePrefs({ codePeriodSec: "abc" }).codePeriodSec, 15);
  assert.equal(normalizePrefs({ maxDistanceM: NaN }).maxDistanceM, 150);
});

test("ping mode is off unless explicitly turned on", () => {
  assert.equal(normalizePrefs({}).pingMode, false);
  assert.equal(normalizePrefs({ pingMode: "yes" }).pingMode, false);
  assert.equal(normalizePrefs({ pingMode: true }).pingMode, true);
});

test("developer mode is off unless explicitly turned on", () => {
  assert.equal(normalizePrefs({}).devMode, false);
  assert.equal(normalizePrefs({ devMode: 1 }).devMode, false);
  assert.equal(normalizePrefs({ devMode: true }).devMode, true);
});
