import { test } from "node:test";
import assert from "node:assert/strict";
import { attendanceOpenNow } from "./attendanceWindow.js";

const at = (ms) => ({ toMillis: () => ms });

test("open before the end, closed after it, grace allowed", () => {
  const s = { status: "open", attendanceOpen: true, attendanceClosesAt: at(1000) };
  assert.equal(attendanceOpenNow(s, 999), true);
  assert.equal(attendanceOpenNow(s, 1000), true);
  assert.equal(attendanceOpenNow(s, 1001), false);
  assert.equal(attendanceOpenNow(s, 3000, 3000), true);
});

test("closed by hand, ended lecture or missing session is closed", () => {
  assert.equal(attendanceOpenNow({ status: "open", attendanceOpen: false, attendanceClosesAt: at(9e12) }, 0), false);
  assert.equal(attendanceOpenNow({ status: "closed", attendanceOpen: true }, 0), false);
  assert.equal(attendanceOpenNow(null, 0), false);
});

test("an old lecture without an end time stays open until closed", () => {
  assert.equal(attendanceOpenNow({ status: "open", attendanceOpen: true }, 9e12), true);
});
