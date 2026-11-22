import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_CRITERIA, parseCriteria, buildReviewPrompt, parseReview, ReviewJob, classStats, anonComparison, parseComparison } from "./review.js";
import { RepoError } from "../repo.js";

const crit = [{ name: "A", weight: 3 }, { name: "B", weight: 1 }];
const fakeRef = () => { const log = []; return { log, update: async (d) => { log.push(d); } }; };

test("criteria text becomes weighted criteria, and empty gives the defaults", () => {
  assert.deepEqual(parseCriteria("Tests: 3\nStyle\n\nDocs = 2"), [{ name: "Tests", weight: 3 }, { name: "Style", weight: 1 }, { name: "Docs", weight: 2 }]);
  assert.deepEqual(parseCriteria(""), DEFAULT_CRITERIA);
  assert.equal(parseCriteria("x: 99")[0].weight, 10);
});

test("the prompt holds the assignment, the criteria and the files", () => {
  const p = buildReviewPrompt({ assignment: "Build a calculator", criteria: crit, files: [{ path: "a.js", text: "code" }], paths: ["a.js"] });
  for (const s of ["Build a calculator", "A (weight 3)", "=== a.js ===", "code"]) assert.ok(p.includes(s), s);
});

test("the total is computed here as a weighted average", () => {
  const r = parseReview(JSON.stringify({ summary: "s", scores: [{ criterion: "A", score: 80, comment: "c" }, { criterion: "B", score: 40 }], strengths: ["x"], improvements: [] }), crit);
  assert.equal(r.total, 70);
  assert.equal(r.scores[0].comment, "c");
});

test("scores are clamped, a missing score is skipped, and no scores is an error", () => {
  const r = parseReview(JSON.stringify({ scores: [{ criterion: "A", score: 250 }] }), crit);
  assert.equal(r.scores[0].score, 100);
  assert.equal(r.scores[1].score, null);
  assert.equal(r.total, 100);
  assert.throws(() => parseReview(JSON.stringify({ scores: [] }), crit), { kind: "format" });
  assert.throws(() => parseReview("nope", crit), { kind: "format" });
});

test("a review job stores the result", async () => {
  const ref = fakeRef();
  const gateway = { generate: async (_p, { parse }) => ({ result: parse(JSON.stringify({ summary: "ok", scores: [{ criterion: "A", score: 90 }, { criterion: "B", score: 70 }] })), model: "m" }) };
  const fetchRepo = async () => ({ paths: ["a.js", "b.js"], files: [{ path: "a.js", text: "x" }] });
  await new ReviewJob(ref, { gateway, fetchRepo, owner: "o", repo: "r", assignment: "", criteria: crit, budgetChars: 1000 }).execute();
  const last = ref.log.at(-1);
  assert.equal(last.status, "done");
  assert.equal(last.result.total, 85);
  assert.equal(last.result.filesRead, 1);
  assert.equal(last.result.filesTotal, 2);
});

test("a repository problem shows its own message", async () => {
  const ref = fakeRef();
  const fetchRepo = async () => { throw new RepoError("The repository was not found, or it is private."); };
  await new ReviewJob(ref, { gateway: {}, fetchRepo, owner: "o", repo: "r", criteria: crit }).execute();
  assert.equal(ref.log.at(-1).status, "failed");
  assert.match(ref.log.at(-1).error, /private/);
});

test("class numbers and anonymous standing", () => {
  assert.deepEqual(classStats([60, 80, 100, 70]), { count: 4, average: 78, median: 75, min: 60, max: 100 });
  assert.equal(classStats([]), null);
  const c = anonComparison(80, [60, 80, 100, 70]);
  assert.equal(c.rank, 2);
  assert.equal(c.percentile, 63);
  assert.equal(c.ofCount, 4);
  assert.equal(anonComparison(null, [1]), null);
});

test("the class comparison needs an overview", () => {
  assert.equal(parseComparison(JSON.stringify({ overview: "o", commonIssues: ["i"] })).commonIssues[0], "i");
  assert.throws(() => parseComparison("{}"), { kind: "format" });
});
