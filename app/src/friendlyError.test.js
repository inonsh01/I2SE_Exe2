import { test } from "node:test";
import assert from "node:assert/strict";
import { friendlyError } from "./friendlyError.js";

test("a bare 'internal' becomes a message a person can act on", () => {
  const m = friendlyError({ code: "functions/internal", message: "internal" });
  assert.match(m, /could not finish/);
  assert.doesNotMatch(m, /^internal$/);
});

test("a specific server message is kept", () => {
  assert.equal(friendlyError({ code: "functions/internal", message: "The course could not be deleted (x). Try again." }), "The course could not be deleted (x). Try again.");
  assert.equal(friendlyError({ code: "functions/failed-precondition", message: "Attendance is closed." }), "Attendance is closed.");
});

test("common codes have their own text", () => {
  assert.match(friendlyError({ code: "permission-denied", message: "Missing or insufficient permissions." }), /permission/);
  assert.match(friendlyError({ code: "functions/unavailable", message: "unavailable" }), /did not answer/);
  assert.match(friendlyError({ code: "functions/not-found", message: "not-found" }), /not updated|deploy/);
  assert.equal(friendlyError(new Error("Plain")), "Plain");
  assert.match(friendlyError({}), /Something went wrong/);
});
