import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyLink, downloadMedia, GeminiFiles, buildTranscriptPrompt, cleanTranscript, guessMime } from "./media.js";
import { GeminiProvider } from "./gemini.js";
import { AIGateway } from "./gateway.js";
import { SummaryJob } from "../jobs/summary.js";
import { AIError } from "./errors.js";

const res = (body, { status = 200, headers = {} } = {}) => ({
  ok: status >= 200 && status < 300, status,
  headers: { get: (k) => headers[k.toLowerCase()] ?? null },
  json: async () => body, arrayBuffer: async () => Buffer.from(body ?? ""),
});

test("links are sorted: YouTube, a file, or not a link", () => {
  assert.equal(classifyLink("https://www.youtube.com/watch?v=abc").kind, "youtube");
  assert.equal(classifyLink("https://youtu.be/abc").kind, "youtube");
  assert.equal(classifyLink("https://m.youtube.com/watch?v=abc").kind, "youtube");
  assert.equal(classifyLink("https://example.com/lecture.mp3").kind, "file");
  for (const bad of ["", "lecture.mp3", "ftp://x.com/a.mp3", null]) assert.equal(classifyLink(bad).kind, "invalid", String(bad));
});

test("a media link is downloaded; a web page or a login page is refused", async () => {
  const ok = await downloadMedia("https://x.com/a.mp3", { maxBytes: 100, fetchFn: async () => res("audio-bytes", { headers: { "content-type": "audio/mpeg" } }) });
  assert.equal(ok.mimeType, "audio/mpeg");
  assert.equal(ok.buffer.toString(), "audio-bytes");
  await assert.rejects(downloadMedia("https://x.com/p", { maxBytes: 100, fetchFn: async () => res("<html>", { headers: { "content-type": "text/html; charset=utf-8" } }) }), /sign-in/);
  await assert.rejects(downloadMedia("https://x.com/p", { maxBytes: 100, fetchFn: async () => res("", { status: 403 }) }), /403/);
  await assert.rejects(downloadMedia("https://x.com/a.mp3", { maxBytes: 3, fetchFn: async () => res("too-long", { headers: { "content-type": "audio/mpeg" } }) }), /too big/);
  await assert.rejects(downloadMedia("https://x.com/a.mp3", { maxBytes: 100, fetchFn: async () => { throw new Error("dns"); } }), /could not be opened/);
});

test("a file with no clear type gets one from its extension", async () => {
  const r = await downloadMedia("https://x.com/talk.m4a?x=1", { maxBytes: 100, fetchFn: async () => res("b", { headers: { "content-type": "application/octet-stream" } }) });
  assert.equal(r.mimeType, "audio/mp4");
  assert.equal(guessMime("movie.MP4"), "video/mp4");
});

test("upload to the Gemini Files API: start, send the bytes, wait until the file is ready", async () => {
  const calls = [];
  const states = ["PROCESSING", "ACTIVE"];
  const fetchFn = async (url, init = {}) => {
    calls.push([init.method ?? "GET", String(url).replace("https://generativelanguage.googleapis.com", ""), init.headers?.["x-goog-upload-command"]]);
    if (String(url).endsWith("/upload/v1beta/files")) return res({}, { headers: { "x-goog-upload-url": "https://upload.example/session1" } });
    if (String(url).includes("upload.example")) return res({ file: { name: "files/f1", uri: "https://g/files/f1", mimeType: "audio/mpeg", state: "PROCESSING" } });
    return res({ name: "files/f1", uri: "https://g/files/f1", mimeType: "audio/mpeg", state: states.shift() });
  };
  const files = new GeminiFiles({ apiKey: "k", fetchFn, sleep: async () => {}, pollMs: 0 });
  const f = await files.upload(Buffer.from("abc"), "audio/mpeg", "lecture");
  assert.deepEqual(f, { name: "files/f1", uri: "https://g/files/f1", mimeType: "audio/mpeg" });
  assert.equal(calls[0][2], "start");
  assert.equal(calls[1][2], "upload, finalize");
  assert.equal(calls.filter((c) => c[0] === "GET").length, 2);
  await files.remove("files/f1");
  assert.equal(calls.at(-1)[0], "DELETE");
});

test("an upload that the AI cannot read fails with a clear message; a refused upload keeps its kind", async () => {
  const failed = new GeminiFiles({ apiKey: "k", sleep: async () => {}, pollMs: 0, fetchFn: async (url) => String(url).endsWith("/upload/v1beta/files")
    ? res({}, { headers: { "x-goog-upload-url": "https://u/1" } }) : res({ file: { name: "files/x", uri: "u", state: "FAILED" } }) });
  await assert.rejects(failed.upload(Buffer.from("a"), "audio/mpeg"), /could not read/);
  const quota = new GeminiFiles({ apiKey: "k", fetchFn: async () => res({ error: { message: "Quota exceeded per day" } }, { status: 429 }) });
  await assert.rejects(quota.upload(Buffer.from("a"), "audio/mpeg"), (e) => e.kind === "quota");
});

test("the provider sends the file as a part before the instructions", async () => {
  let sent;
  const p = new GeminiProvider({ apiKey: "k", fetchFn: async (_u, init) => { sent = JSON.parse(init.body); return res({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }); } });
  await p.generate({ model: "m", prompt: "go", json: false, media: [{ fileUri: "https://g/f", mimeType: "audio/mpeg" }, { fileUri: "https://youtu.be/a" }], maxOutputTokens: 100 });
  assert.deepEqual(sent.contents[0].parts[0], { fileData: { fileUri: "https://g/f", mimeType: "audio/mpeg" } });
  assert.deepEqual(sent.contents[0].parts[1], { fileData: { fileUri: "https://youtu.be/a" } });
  assert.equal(sent.contents[0].parts[2].text, "go");
  assert.equal(sent.generationConfig.maxOutputTokens, 100);
  assert.equal(sent.generationConfig.responseMimeType, undefined);
});

test("the transcript prompt asks for time marks, and an empty transcript is refused", () => {
  assert.match(buildTranscriptPrompt(), /\[mm:ss\]/);
  assert.equal(cleanTranscript("```text\n[00:00] שלום וברוכים הבאים להרצאה\n```"), "[00:00] שלום וברוכים הבאים להרצאה");
  assert.throws(() => cleanTranscript("  "), { kind: "format" });
});

const GOOD = JSON.stringify({ overview: "o", topics: [{ title: "t", points: ["p"] }] });
const fakeRef = () => { const log = []; return { log, update: async (d) => { log.push(d); } }; };

test("a recording is transcribed, then summarized; the clean-up always runs", async () => {
  const prompts = [];
  const provider = { generate: async ({ prompt, media }) => { prompts.push({ prompt, media }); return media.length ? "[00:00] זה התמלול של ההרצאה כולה" : GOOD; } };
  const gateway = new AIGateway({ provider, models: ["m"], usage: { take: async () => {} } });
  const ref = fakeRef(); let cleaned = 0;
  await new SummaryJob(ref, { gateway, text: null, language: "same", prepareMedia: async () => ({ fileUri: "https://g/f", mimeType: "audio/mpeg" }), cleanup: async () => { cleaned++; } }).execute();
  const last = ref.log.at(-1);
  assert.equal(last.status, "done");
  assert.equal(last.result.transcript, "[00:00] זה התמלול של ההרצאה כולה");
  assert.equal(last.result.overview, "o");
  assert.match(prompts[1].prompt, /זה התמלול/);
  assert.equal(cleaned, 1);
  assert.ok(ref.log.some((u) => /Transcribing/.test(u.progress ?? "")));
});

test("when the recording cannot be prepared the job fails with the message, and the clean-up still runs", async () => {
  const gateway = new AIGateway({ provider: { generate: async () => GOOD }, models: ["m"], usage: { take: async () => {} } });
  const ref = fakeRef(); let cleaned = 0;
  await new SummaryJob(ref, { gateway, text: null, prepareMedia: async () => { throw new AIError("bad", "The link is not an audio or video file."); }, cleanup: async () => { cleaned++; } }).execute();
  assert.equal(ref.log.at(-1).status, "failed");
  assert.equal(cleaned, 1);
});

test("the lecturer sees the real reason when a link is not a media file", async () => {
  const gateway = new AIGateway({ provider: { generate: async () => GOOD }, models: ["m"], usage: { take: async () => {} } });
  const ref = fakeRef();
  const prepareMedia = () => downloadMedia("https://x.com/p", { maxBytes: 10, fetchFn: async () => res("<html>", { headers: { "content-type": "text/html" } }) });
  await new SummaryJob(ref, { gateway, text: null, prepareMedia }).execute();
  assert.match(ref.log.at(-1).error, /not an audio or video file/);
});
