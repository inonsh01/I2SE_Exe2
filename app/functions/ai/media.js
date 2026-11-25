import { AIError, kindFromHttp } from "./errors.js";

/** An error whose text is safe and useful to show to the lecturer as it is. */
const clear = (kind, message) => Object.assign(new AIError(kind, message), { userMessage: message });

const API = "https://generativelanguage.googleapis.com";

/** What kind of link did the lecturer give? A YouTube link goes to Gemini as it is; any other link must be a direct file we can download. */
export function classifyLink(raw) {
  let url;
  try { url = new URL(String(raw ?? "").trim()); } catch { return { kind: "invalid" }; }
  if (!/^https?:$/.test(url.protocol)) return { kind: "invalid" };
  const host = url.hostname.replace(/^www\./, "").replace(/^m\./, "");
  if (host === "youtube.com" || host === "youtu.be") return { kind: "youtube", url: url.toString() };
  return { kind: "file", url: url.toString() };
}

/** Downloads a public media file. A page that needs a sign-in (a login page, a meeting recording behind a password) is not a media file and is refused with a clear message. */
export async function downloadMedia(url, { maxBytes, fetchFn = fetch, timeoutMs = 120_000 } = {}) {
  let res;
  try { res = await fetchFn(url, { redirect: "follow", signal: AbortSignal.timeout(timeoutMs) }); }
  catch { throw clear("bad", "The link could not be opened."); }
  if (!res.ok) throw clear("bad", `The link could not be opened (${res.status}). A link that needs a sign-in is not supported.`);
  const type = String(res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!/^(audio|video)\//.test(type) && type !== "application/octet-stream") throw clear("bad", "The link is not an audio or video file. A link that needs a sign-in is not supported.");
  const declared = Number(res.headers.get("content-length") ?? 0);
  if (declared > maxBytes) throw clear("bad", "The file is too big.");
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length > maxBytes) throw clear("bad", "The file is too big.");
  return { buffer, mimeType: type === "application/octet-stream" ? guessMime(url) : type };
}

const MIME_BY_EXT = { mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", ogg: "audio/ogg", aac: "audio/aac", flac: "audio/flac", mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", mkv: "video/x-matroska" };
export const guessMime = (nameOrUrl) => MIME_BY_EXT[String(nameOrUrl).split("?")[0].split(".").pop().toLowerCase()] ?? "audio/mpeg";

/** The Gemini Files API: a large recording is uploaded once and then referred to by its address. */
export class GeminiFiles {
  constructor({ apiKey, fetchFn = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), pollMs = 3000, maxWaitMs = 240_000 }) {
    Object.assign(this, { apiKey, fetchFn, sleep, pollMs, maxWaitMs });
  }

  async #call(url, init, what) {
    let res;
    try { res = await this.fetchFn(url, init); } catch (e) { throw new AIError("overloaded", `${what}: no answer from the AI service.`); }
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      const msg = data?.error?.message ?? `HTTP ${res.status}`;
      throw new AIError(kindFromHttp(res.status, msg), `${what}: ${msg}`);
    }
    return res;
  }

  /** Uploads the bytes and waits until the file is ready. Returns { name, uri, mimeType }. */
  async upload(buffer, mimeType, displayName = "recording") {
    const key = { "x-goog-api-key": this.apiKey };
    const start = await this.#call(`${API}/upload/v1beta/files`, {
      method: "POST",
      headers: { ...key, "x-goog-upload-protocol": "resumable", "x-goog-upload-command": "start", "x-goog-upload-header-content-length": String(buffer.length), "x-goog-upload-header-content-type": mimeType, "content-type": "application/json" },
      body: JSON.stringify({ file: { display_name: displayName } }),
    }, "Upload start");
    const target = start.headers.get("x-goog-upload-url");
    if (!target) throw clear("bad", "The AI service gave no upload address.");
    const done = await this.#call(target, {
      method: "POST", headers: { ...key, "content-length": String(buffer.length), "x-goog-upload-offset": "0", "x-goog-upload-command": "upload, finalize" }, body: buffer,
    }, "Upload");
    let file = (await done.json()).file;
    const until = Date.now() + this.maxWaitMs;
    while (file.state === "PROCESSING") {
      if (Date.now() > until) throw new AIError("overloaded", "The AI service took too long to prepare the file.");
      await this.sleep(this.pollMs);
      file = await (await this.#call(`${API}/v1beta/${file.name}`, { headers: key }, "File status")).json();
    }
    if (file.state === "FAILED") throw clear("bad", "The AI service could not read this file. Try another format.");
    return { name: file.name, uri: file.uri, mimeType: file.mimeType ?? mimeType };
  }

  /** Removes the file from the AI service. Never throws: this is clean-up. */
  async remove(name) {
    try { await this.fetchFn(`${API}/v1beta/${name}`, { method: "DELETE", headers: { "x-goog-api-key": this.apiKey } }); } catch { /* ignore */ }
  }
}

export function buildTranscriptPrompt({ language = "same" } = {}) {
  const lang = language === "same" ? "the language that is spoken" : language;
  return `Transcribe this lecture recording completely, in ${lang}.
Rules:
- Write what is said, as plain text. Do not summarize and do not translate.
- Start a new paragraph at every change of subject, and begin each paragraph with its time in the recording as [mm:ss] (or [h:mm:ss] after one hour).
- Do not identify speakers. Leave out sounds like [music] and [laughter].
- If a part is unclear, write [unclear] instead of guessing.
Return only the transcript.`;
}

/** The AI answer must hold real text. */
export function cleanTranscript(raw) {
  const text = String(raw ?? "").replace(/^\s*```(?:text|markdown)?/i, "").replace(/```\s*$/, "").trim();
  if (text.length < 20) throw new AIError("format", "The transcript is empty. The recording may have no speech.");
  return text;
}
