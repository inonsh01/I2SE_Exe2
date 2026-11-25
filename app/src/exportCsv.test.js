import { test } from "node:test";
import assert from "node:assert/strict";
import { toTable, toCsv, buildRows } from "./exportCsv.js";

test("the table has the header first, one row per student, and the same cells as the csv", () => {
  const table = toTable([{ uid: "u1", name: "Dana", email: "d@x.com", status: "VERIFIED", distanceM: 12 }]);
  assert.deepEqual(table[0].slice(0, 3), ["Name", "Email", "Status"]);
  assert.deepEqual(table[1].slice(0, 5), ["Dana", "d@x.com", "Verified", "", "12"]);
  assert.equal(table.length, 2);
});

test("csv starts with a byte-order mark so Excel reads Hebrew, and quotes every cell", () => {
  const csv = toCsv([{ uid: "u1", name: "דנה", email: "d@x.com", status: "NOT_CONFIRMED" }]);
  assert.ok(csv.startsWith("\ufeff\"Name\""));
  assert.ok(csv.includes('"דנה","d@x.com","Not confirmed"'));
});

test("members who did not confirm appear as not confirmed", () => {
  const rows = buildRows([{ uid: "u1", name: "A", status: "VERIFIED" }], [{ id: "u1", name: "A" }, { id: "roster:b@x.com", name: "B", email: "b@x.com" }]);
  assert.deepEqual(rows.map((r) => r.status), ["VERIFIED", "NOT_CONFIRMED"]);
});
