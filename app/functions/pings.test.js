import { test } from "node:test";
import assert from "node:assert/strict";
import { pingDelayMs, answerInTime } from "./pings.js";

test("delay is the interval in milliseconds", () => {
  assert.equal(pingDelayMs(20), 20 * 60_000);
  assert.equal(pingDelayMs(1), 60_000);
});

test("answers are in time until the window ends, plus grace", () => {
  assert.equal(answerInTime(10_000, 9_000, 3_000), true);
  assert.equal(answerInTime(10_000, 12_999, 3_000), true);
  assert.equal(answerInTime(10_000, 13_001, 3_000), false);
});
