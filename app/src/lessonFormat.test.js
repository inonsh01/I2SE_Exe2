import { test } from "node:test";
import assert from "node:assert/strict";
import { roundToHalfHour, lessonWhen, lessonLabel, lessonTitle } from "./lessonFormat.js";

const at = (h, m) => new Date(2026, 10, 25, h, m);
const hhmm = (d) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;

test("times round to the nearest half hour", () => {
  assert.equal(hhmm(roundToHalfHour(at(14, 0))), "14:00");
  assert.equal(hhmm(roundToHalfHour(at(14, 14))), "14:00");
  assert.equal(hhmm(roundToHalfHour(at(14, 15))), "14:30");
  assert.equal(hhmm(roundToHalfHour(at(14, 44))), "14:30");
  assert.equal(hhmm(roundToHalfHour(at(14, 45))), "15:00");
  assert.equal(hhmm(roundToHalfHour(at(23, 50))), "0:00");
});

test("date and time are written as dd/mm hh:mm", () => {
  assert.equal(lessonWhen(at(9, 5)), "25/11 09:00");
  assert.equal(lessonWhen(at(23, 50)), "26/11 00:00");
});

test("a lesson label has the title and the rounded time", () => {
  assert.equal(lessonTitle(3), "Lesson 3");
  assert.equal(lessonLabel({ title: "Lesson 3", openedAt: { toDate: () => at(14, 20) } }), "Lesson 3 · 25/11 14:30");
  assert.equal(lessonLabel({ title: "Old title" }), "Old title");
});
