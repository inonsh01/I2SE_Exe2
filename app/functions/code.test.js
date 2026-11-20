import { test } from "node:test";
import assert from "node:assert/strict";
import { codeFor, currentCode, acceptsCode, sliceOf, secondsLeft, msLeft } from "./code.js";

const SECRET = "test-secret";
const T = 1_700_000_000_000;

test("code has 6 digits", () => {
  for (let i = 0; i < 200; i++) assert.match(codeFor(SECRET, i), /^\d{6}$/);
});

test("same slice gives the same code, another secret gives another code", () => {
  const start = sliceOf(T, 15) * 15_000;
  assert.equal(currentCode(SECRET, start + 1000, 15), currentCode(SECRET, start + 14_000, 15));
  assert.notEqual(codeFor("other", 5), codeFor(SECRET, 5));
});

test("code changes in the next slice", () => {
  const a = currentCode(SECRET, T, 15);
  const b = currentCode(SECRET, T + 15_000, 15);
  assert.notEqual(a, b);
});

test("current code accepted", () => {
  assert.equal(acceptsCode(SECRET, currentCode(SECRET, T, 15), T, 15), true);
});

test("previous code accepted, older code refused", () => {
  const prev = codeFor(SECRET, sliceOf(T, 15) - 1);
  const older = codeFor(SECRET, sliceOf(T, 15) - 2);
  assert.equal(acceptsCode(SECRET, prev, T, 15, 1), true);
  assert.equal(acceptsCode(SECRET, older, T, 15, 1), false);
});

test("wrong or malformed input refused", () => {
  assert.equal(acceptsCode(SECRET, "000000x", T, 15), false);
  assert.equal(acceptsCode(SECRET, "", T, 15), false);
});

test("secondsLeft is between 1 and the period", () => {
  for (let ms = 0; ms < 40_000; ms += 777) {
    const s = secondsLeft(T + ms, 15);
    assert.ok(s >= 1 && s <= 15);
  }
});

test("msLeft counts down inside a slice and restarts at the next one", () => {
  const start = sliceOf(T, 15) * 15_000;
  assert.equal(msLeft(start, 15), 15_000);
  assert.equal(msLeft(start + 4_000, 15), 11_000);
  assert.equal(msLeft(start + 14_999, 15), 1);
});
