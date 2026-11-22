import { test } from "node:test";
import assert from "node:assert/strict";
import { ratePercent, averageRate, breakdown } from "./statsMath.js";

test("rate is a rounded percent, capped at 100, zero without students", () => {
  assert.equal(ratePercent(3, 4), 75);
  assert.equal(ratePercent(1, 3), 33);
  assert.equal(ratePercent(5, 4), 100);       // students who left the course after the lecture
  assert.equal(ratePercent(2, 0), 0);
});

test("average ignores missing values and is null with no lectures", () => {
  assert.equal(averageRate([100, 50]), 75);
  assert.equal(averageRate([100, NaN, 50]), 75);
  assert.equal(averageRate([]), null);
});

test("breakdown counts statuses and the students who did not confirm", () => {
  const recs = [{ status: "VERIFIED" }, { status: "VERIFIED" }, { status: "REJECTED" }, { status: "UNVERIFIED_LOCATION" }];
  assert.deepEqual(breakdown(recs, 6), { verified: 2, unverified: 1, rejected: 1, missing: 2 });
  assert.equal(breakdown(recs, 2).missing, 0);
});
