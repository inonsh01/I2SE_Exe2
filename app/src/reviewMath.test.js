import { test } from "node:test";
import assert from "node:assert/strict";
import { reviewsToCsv, standingText } from "./reviewMath.js";

const batch = { criteria: [{ name: "Tests" }, { name: "Docs" }] };

test("the csv has a column per criterion and the best total first", () => {
  const csv = reviewsToCsv(batch, [
    { repoUrl: "u1", status: "done", result: { total: 60, scores: [{ criterion: "Tests", score: 50 }, { criterion: "Docs", score: 80 }], summary: "a" } },
    { repoUrl: "u2", status: "done", studentEmail: "x@y.z", result: { total: 90, scores: [{ criterion: "Tests", score: 90 }], summary: "b" } },
    { repoUrl: "u3", status: "failed", error: "private" },
  ]);
  const lines = csv.replace("﻿", "").split("\r\n");
  assert.equal(lines[0], '"Repository","Student email","Status","Total","Tests","Docs","Summary","Error"');
  assert.ok(lines[1].startsWith('"u2","x@y.z","done","90","90",""'));
  assert.ok(lines[2].startsWith('"u1"'));
  assert.ok(lines[3].includes('"private"'));
});

test("standing text", () => {
  assert.equal(standingText(null), "");
  assert.equal(standingText({ rank: 2, ofCount: 4, average: 78 }), "Rank 2 of 4 · class average 78");
});
