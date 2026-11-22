import { test } from "node:test";
import assert from "node:assert/strict";
import { AIGateway, friendlyAIError } from "./gateway.js";
import { AIError, kindFromHttp } from "./errors.js";
import { Job } from "../jobs/job.js";
import { SummaryJob, parseSummary, buildSummaryPrompt, MAX_TRANSCRIPT_CHARS } from "../jobs/summary.js";

/** A provider that answers from a script, one item per call: a string (answer) or an AIError (failure). */
const fake = (script) => ({ calls: [], async generate(req) { this.calls.push(req.model); const x = script.shift(); if (x instanceof Error) throw x; return x; } });
const usage = (limit = 100) => { let n = 0; return { take: async () => { if (++n > limit) throw new AIError("limit", "cap"); } }; };
const gw = (provider, models = ["m1", "m2"], u = usage()) => new AIGateway({ provider, models, usage: u, sleep: async () => {} });

const GOOD = JSON.stringify({ overview: "About graphs", topics: [{ time: "00:10", title: "BFS", points: ["queue"] }], concepts: [], questions: [], tasks: [] });

test("kindFromHttp separates a daily quota from a short rate limit", () => {
  assert.equal(kindFromHttp(429, "GenerateRequestsPerDayPerProjectPerModel-FreeTier"), "quota");
  assert.equal(kindFromHttp(429, "slow down"), "rate");
  assert.equal(kindFromHttp(503), "overloaded");
  assert.equal(kindFromHttp(404), "unavailable");
  assert.equal(kindFromHttp(400), "bad");
});

test("gateway uses the first model when it works", async () => {
  const p = fake([GOOD]);
  const r = await gw(p).generate("x", { parse: parseSummary });
  assert.equal(r.model, "m1");
  assert.deepEqual(p.calls, ["m1"]);
});

test("gateway goes to the next model when the quota is used up", async () => {
  const p = fake([new AIError("quota", "q"), GOOD]);
  const r = await gw(p).generate("x", { parse: parseSummary });
  assert.equal(r.model, "m2");
  assert.deepEqual(p.calls, ["m1", "m2"]);
});

test("a busy model is tried once more before moving on", async () => {
  const p = fake([new AIError("overloaded", "busy"), GOOD]);
  const r = await gw(p).generate("x", { parse: parseSummary });
  assert.equal(r.model, "m1");
  assert.deepEqual(p.calls, ["m1", "m1"]);
});

test("an unusable answer moves on to the next model", async () => {
  const p = fake(["not json", GOOD]);
  assert.equal((await gw(p).generate("x", { parse: parseSummary })).model, "m2");
});

test("when every model fails, the last error is thrown", async () => {
  const p = fake([new AIError("quota", "a"), new AIError("quota", "b")]);
  await assert.rejects(() => gw(p).generate("x"), (e) => e.kind === "quota");
});

test("our own daily cap stops requests before any AI call", async () => {
  const p = fake([GOOD, GOOD]);
  const g = gw(p, ["m1"], usage(1));
  await g.generate("x");
  await assert.rejects(() => g.generate("x"), (e) => e.kind === "limit");
  assert.equal(p.calls.length, 1);
});

test("friendly messages hide technical detail", () => {
  assert.match(friendlyAIError(new AIError("quota", "x")), /free quota/);
  assert.match(friendlyAIError(new AIError("limit", "x")), /daily limit/);
  assert.match(friendlyAIError(new Error("boom")), /failed/);
});

test("parseSummary cleans the answer and removes empty items", () => {
  const raw = "```json\n" + JSON.stringify({ overview: " Hi ", topics: [{ title: "A", points: ["p", "", null] }, { title: "" }], questions: [{ question: "Why?", answer: "Because" }, {}], tasks: ["hw", 5] }) + "\n```";
  const s = parseSummary(raw);
  assert.equal(s.overview, "Hi");
  assert.deepEqual(s.topics, [{ time: null, title: "A", points: ["p"] }]);
  assert.equal(s.questions.length, 1);
  assert.deepEqual(s.tasks, ["hw", "5"]);
  assert.deepEqual(s.concepts, []);
});

test("parseSummary refuses broken or empty answers", () => {
  for (const bad of ["", "hello", "[]", "{}", '{"topics": []}']) assert.throws(() => parseSummary(bad), (e) => e.kind === "format");
});

test("the prompt contains the text, the rules and the language", () => {
  const p = buildSummaryPrompt("TRANSCRIPT-TEXT");
  assert.ok(p.includes("TRANSCRIPT-TEXT") && p.includes("small talk") && p.includes("same language"));
  assert.ok(buildSummaryPrompt("x", { language: "English" }).includes("in English"));
});

/** A fake database reference that records every update. */
const ref = () => ({ log: [], async update(d) { this.log.push(d); } });

test("a successful job goes waiting -> running -> done with the result", async () => {
  const r = ref();
  await new SummaryJob(r, { gateway: gw(fake([GOOD])), text: "hello", language: "same" }).execute();
  const states = r.log.map((u) => u.status).filter(Boolean);
  assert.deepEqual(states, ["running", "done"]);
  assert.equal(r.log.at(-1).result.overview, "About graphs");
  assert.equal(r.log.at(-1).result.model, "m1");
});

test("a failing job ends as failed with a friendly message", async () => {
  const r = ref();
  await new SummaryJob(r, { gateway: gw(fake([new AIError("quota", "a"), new AIError("quota", "b")])), text: "hello" }).execute();
  assert.equal(r.log.at(-1).status, "failed");
  assert.match(r.log.at(-1).error, /free quota/);
});

test("a text that is too long fails without calling the AI", async () => {
  const r = ref(), p = fake([GOOD]);
  await new SummaryJob(r, { gateway: gw(p), text: "x".repeat(MAX_TRANSCRIPT_CHARS + 1) }).execute();
  assert.equal(r.log.at(-1).status, "failed");
  assert.equal(p.calls.length, 0);
});

test("the base Job refuses to run without process()", async () => {
  const r = ref();
  await new Job(r).execute();
  assert.equal(r.log.at(-1).status, "failed");
});
