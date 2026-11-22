import { test } from "node:test";
import assert from "node:assert/strict";
import { validatePoll } from "./polls.js";

test("a good poll is accepted and answers get ids", () => {
  const r = validatePoll({ question: " Is it clear? ", options: ["Yes", " No "] });
  assert.equal(r.ok, true);
  assert.equal(r.question, "Is it clear?");
  assert.deepEqual(r.options, [{ id: "o0", text: "Yes" }, { id: "o1", text: "No" }]);
});

test("empty answers are ignored, so 2 real answers are enough", () =>
  assert.equal(validatePoll({ question: "Q", options: ["A", "", "B", "  "] }).options.length, 2));

test("a poll needs a question and 2 to 4 answers", () => {
  assert.equal(validatePoll({ question: "", options: ["A", "B"] }).ok, false);
  assert.equal(validatePoll({ question: "Q", options: ["A"] }).ok, false);
  assert.equal(validatePoll({ question: "Q", options: ["A", "B", "C", "D"] }).ok, true);
  assert.equal(validatePoll({ question: "Q", options: ["A", "B", "C", "D", "E"] }).ok, false);
});

test("duplicate answers are refused, also with different letter case", () =>
  assert.equal(validatePoll({ question: "Q", options: ["Yes", "yes"] }).ok, false));

test("bad input does not crash", () => {
  assert.equal(validatePoll(null).ok, false);
  assert.equal(validatePoll({ question: "Q", options: "AB" }).ok, false);
});

test("too long text is refused", () => {
  assert.equal(validatePoll({ question: "x".repeat(201), options: ["A", "B"] }).ok, false);
  assert.equal(validatePoll({ question: "Q", options: ["A", "x".repeat(81)] }).ok, false);
});
