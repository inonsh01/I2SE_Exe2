import { test } from "node:test";
import assert from "node:assert/strict";
import { percent, winners } from "./pollMath.js";

test("percent rounds and handles zero votes", () => {
  assert.equal(percent(1, 3), 33);
  assert.equal(percent(2, 3), 67);
  assert.equal(percent(0, 0), 0);
  assert.equal(percent(5, 5), 100);
});

test("winners lists the top answers, all of them on a tie, none without votes", () => {
  const options = [{ id: "o0" }, { id: "o1" }, { id: "o2" }];
  assert.deepEqual(winners(options, { o0: 1, o1: 4, o2: 2 }), ["o1"]);
  assert.deepEqual(winners(options, { o0: 3, o1: 3, o2: 0 }), ["o0", "o1"]);
  assert.deepEqual(winners(options, { o0: 0, o1: 0, o2: 0 }), []);
  assert.deepEqual(winners(options, undefined), []);
});
