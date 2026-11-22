import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCsv, parseRoster, mergeMembers } from "./rosterMath.js";

const moodle = [["שם פרטי", "שם משפחה", 'דוא"ל', "קבוצות"], ["גיא", "אביב", "Guy@Gmail.com", 3], ["ליאל", "אבידור", "liel@x.co", 3], ["", "בלי מייל", "", 3], ["גיא", "כפול", "guy@gmail.com", 3]];

test("a Moodle list in Hebrew is read, e-mails lower-cased, bad and duplicate rows dropped", () => {
  const r = parseRoster(moodle);
  assert.deepEqual(r.students, [{ email: "guy@gmail.com", name: "גיא אביב", group: "3" }, { email: "liel@x.co", name: "ליאל אבידור", group: "3" }]);
  assert.deepEqual(r.skipped, ["בלי מייל"]);
});

test("English headers and a single name column work", () => {
  const r = parseRoster([["Name", "E-mail"], ["Dana Levi", "d@x.com"]]);
  assert.deepEqual(r.students, [{ email: "d@x.com", name: "Dana Levi", group: "" }]);
});

test("without a known header the e-mail column is found by its content", () => {
  const r = parseRoster([["a", "b"], ["Dana", "d@x.com"], ["Avi", "a@x.com"]]);
  assert.equal(r.students.length, 2);
  assert.equal(parseRoster([["a"], ["b"]]).error, "No e-mail column was found.");
});

test("csv with quotes and a BOM", () => {
  assert.deepEqual(parseCsv('﻿a,b\r\n"x, y","say ""hi"""\n'), [["a", "b"], ["x, y", 'say "hi"']]);
});

test("joined students take the roster name; the others are added as not joined", () => {
  const roster = [{ email: "guy@gmail.com", name: "גיא אביב", group: "3" }, { email: "liel@x.co", name: "ליאל אבידור", group: "3" }];
  const m = mergeMembers([{ id: "u1", name: "Guy A", email: "Guy@gmail.com" }, { id: "u2", name: "Visitor", email: "v@x.com" }], roster);
  assert.equal(m.length, 3);
  assert.deepEqual([m[0].name, m[0].inRoster], ["גיא אביב", true]);
  assert.equal(m[1].inRoster, false);
  assert.deepEqual([m[2].id, m[2].notJoined], ["roster:liel@x.co", true]);
});
