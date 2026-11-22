import { createGunzip } from "node:zlib";
import { Readable } from "node:stream";
import { finished } from "node:stream/promises";
import tarStream from "tar-stream";

/** An error whose text is safe to show to the lecturer. */
export class RepoError extends Error {
  constructor(message) { super(message); this.name = "RepoError"; this.kind = "repo"; this.userMessage = message; }
}

/** "https://github.com/owner/repo", with .git, /tree/main, a trailing slash or www. Returns { owner, repo } or null. */
export function parseRepoUrl(url) {
  const m = String(url ?? "").trim().match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i);
  return m ? { owner: m[1], repo: m[2] } : null;
}

const EMAIL = /[^\s,;]+@[^\s,;]+\.[^\s,;]+/;

/**
 * One repository per line. A line may start with the student's e-mail (so the student can see their own review):
 * "url", "email url" or "email,url". Returns [{ email, url, owner, repo }] without duplicates, and a list of lines that were skipped.
 */
export function parseRepoList(text, max = 40) {
  const items = [], skipped = [], seen = new Set();
  for (const raw of String(text ?? "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const url = line.split(/[\s,;]+/).find((t) => /github\.com/i.test(t));
    const parsed = parseRepoUrl(url);
    if (!parsed) { skipped.push(line); continue; }
    const key = `${parsed.owner}/${parsed.repo}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({ email: (line.match(EMAIL)?.[0] ?? "").toLowerCase() || null, url: `https://github.com/${parsed.owner}/${parsed.repo}`, ...parsed });
  }
  return { items: items.slice(0, max), skipped, tooMany: items.length > max };
}

const CODE_EXT = /\.(js|jsx|ts|tsx|mjs|cjs|py|java|kt|c|h|cpp|hpp|cc|cs|go|rs|rb|php|swift|dart|sql|sh|html|css|scss|vue|svelte|json|yml|yaml|toml|md|txt|ipynb)$/i;
const SKIP_DIR = /(^|\/)(node_modules|dist|build|out|target|vendor|venv|\.venv|__pycache__|\.git|\.idea|\.vscode|coverage|\.next|bin|obj)\//i;
const SKIP_FILE = /(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|composer\.lock|poetry\.lock|Cargo\.lock|\.min\.(js|css)|\.map)$/i;
const NO_EXT_OK = /(^|\/)(README|LICENSE|Makefile|Dockerfile)$/i;

/** Is this file worth reading? Code and documents, not libraries, builds, locks or images. */
export function isRelevantPath(path) {
  if (SKIP_DIR.test(path) || SKIP_FILE.test(path)) return false;
  return CODE_EXT.test(path) || NO_EXT_OK.test(path);
}

const rank = (path) => {
  if (/(^|\/)README/i.test(path)) return 0;
  if (/(^|\/)docs?\//i.test(path) || /\.md$/i.test(path)) return 1;
  if (/(^|\/)(tests?|__tests__|spec)\//i.test(path) || /(\.|_)(test|spec)\./i.test(path)) return 2;
  if (/\.(json|ya?ml|toml|txt)$/i.test(path)) return 4;
  return 3;
};

/** Picks the files to send to the AI inside a size budget: README and docs first, then tests, then source. */
export function selectFiles(files, { budgetChars = 120_000, maxPerFile = 12_000 } = {}) {
  const sorted = files.filter((f) => isRelevantPath(f.path)).sort((a, b) => rank(a.path) - rank(b.path) || a.text.length - b.text.length);
  const chosen = []; let used = 0;
  for (const f of sorted) {
    const text = f.text.length > maxPerFile ? f.text.slice(0, maxPerFile) : f.text;
    if (used + text.length > budgetChars) continue;
    chosen.push({ path: f.path, text, truncated: text.length < f.text.length });
    used += text.length;
  }
  return chosen;
}

/** Downloads the repository as one archive (public repositories only) and reads the relevant text files. */
export async function fetchRepoFiles({ owner, repo, fetchFn = fetch, maxArchiveBytes = 60_000_000, maxFileBytes = 200_000 }) {
  let res;
  try { res = await fetchFn(`https://codeload.github.com/${owner}/${repo}/tar.gz/HEAD`, { signal: AbortSignal.timeout(60_000) }); }
  catch { throw new RepoError("GitHub did not answer in time."); }
  if (res.status === 404) throw new RepoError("The repository was not found, or it is private.");
  if (!res.ok || !res.body) throw new RepoError(`GitHub answered with an error (${res.status}).`);

  const paths = [], files = [];
  let bytes = 0, tooBig = false;
  const extract = tarStream.extract();
  extract.on("entry", (header, stream, next) => {
    const path = header.name.split("/").slice(1).join("/");
    if (header.type !== "file" || !path) { stream.resume(); return next(); }
    paths.push(path);
    if (!isRelevantPath(path) || header.size > maxFileBytes) { stream.resume(); return next(); }
    const chunks = [];
    stream.on("data", (c) => chunks.push(c));
    stream.on("end", () => { const buf = Buffer.concat(chunks); if (!buf.includes(0)) files.push({ path, text: buf.toString("utf8") }); next(); });
  });
  const source = Readable.fromWeb(res.body);
  source.on("data", (c) => { bytes += c.length; if (bytes > maxArchiveBytes) { tooBig = true; source.destroy(); } });
  try { await finished(source.pipe(createGunzip()).pipe(extract)); }
  catch { throw new RepoError(tooBig ? "The repository is too big to review." : "The repository could not be read."); }
  if (!files.length) throw new RepoError("No code or documents were found in the repository.");
  return { paths, files };
}
