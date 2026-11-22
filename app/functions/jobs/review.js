import { Job } from "./job.js";
import { AIError } from "../ai/errors.js";
import { selectFiles } from "../repo.js";

export const DEFAULT_CRITERIA = [
  { name: "Requirements are met", weight: 4 },
  { name: "Code quality and structure", weight: 3 },
  { name: "Tests", weight: 2 },
  { name: "Documentation", weight: 1 },
];

const str = (v) => (v == null ? "" : String(v).trim());
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/** Criteria as an array of { name, weight } or as text, one per line: "name: weight" (weight is optional, default 1). */
export function parseCriteria(input, max = 10) {
  const rows = Array.isArray(input) ? input : String(input ?? "").split(/\r?\n/).map((line) => {
    const m = line.trim().match(/^(.*?)(?:\s*[:=]\s*(\d+(?:\.\d+)?))?$/);
    return { name: m?.[1], weight: m?.[2] };
  });
  const out = rows.map((r) => ({ name: str(r?.name).slice(0, 80), weight: clamp(Number(r?.weight) || 1, 1, 10) })).filter((r) => r.name);
  return out.length ? out.slice(0, max) : DEFAULT_CRITERIA.map((c) => ({ ...c }));
}

export function buildReviewPrompt({ assignment, criteria, files, paths = [], language = "same" }) {
  const lang = language === "same" ? "the same language as the assignment" : language;
  const listing = paths.slice(0, 200).join("\n");
  const body = files.map((f) => `=== ${f.path}${f.truncated ? " (cut)" : ""} ===\n${f.text}`).join("\n\n");
  return `You are reviewing a student's homework project from its GitHub repository. Write in ${lang}.
Assignment:
"""
${str(assignment) || "(no text was given; judge general quality)"}
"""
Criteria (score each from 0 to 100):
${criteria.map((c, i) => `${i + 1}. ${c.name} (weight ${c.weight})`).join("\n")}
Return JSON only, with exactly these keys:
{
  "summary": "2-3 sentences about the project",
  "scores": [{ "criterion": "the criterion name as written above", "score": 0-100, "comment": "one or two sentences with evidence" }],
  "strengths": ["..."],
  "improvements": ["a concrete suggestion", "..."]
}
Rules:
- Use only what is in the files. If something is missing from the files, say it is missing; do not guess.
- Be fair, specific and kind. Give one entry in "scores" for every criterion.
- Some files were cut or left out because of size.

All paths in the repository:
${listing}

Files:
${body}`;
}

/** Reads the AI answer, keeps one score per criterion, and computes the weighted total itself (the AI is not trusted with arithmetic). */
export function parseReview(raw, criteria) {
  let data;
  try { data = JSON.parse(String(raw).replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, "").trim()); }
  catch { throw new AIError("format", "The answer is not valid JSON."); }
  if (!data || typeof data !== "object") throw new AIError("format", "The answer has no content.");
  const given = Array.isArray(data.scores) ? data.scores : [];
  const scores = criteria.map((c) => {
    const g = given.find((x) => str(x?.criterion).toLowerCase() === c.name.toLowerCase()) ?? given[criteria.indexOf(c)];
    const n = Number(g?.score);
    return { criterion: c.name, weight: c.weight, score: Number.isFinite(n) ? Math.round(clamp(n, 0, 100)) : null, comment: str(g?.comment) };
  });
  const scored = scores.filter((s) => s.score !== null);
  if (!scored.length) throw new AIError("format", "The answer has no scores.");
  const weights = scored.reduce((a, s) => a + s.weight, 0);
  const total = Math.round(scored.reduce((a, s) => a + s.score * s.weight, 0) / weights);
  const list = (v) => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
  return { summary: str(data.summary), scores, total, strengths: list(data.strengths), improvements: list(data.improvements) };
}

/** One review: fetch the repository, pick the files, ask the AI. `fetchRepo` is injected so tests need no network. */
export class ReviewJob extends Job {
  constructor(ref, { gateway, fetchRepo, owner, repo, assignment, criteria, budgetChars, language }) {
    super(ref);
    Object.assign(this, { gateway, fetchRepo, owner, repo, assignment, criteria, budgetChars, language });
  }

  async process(progress) {
    await progress("Downloading the repository");
    const { paths, files } = await this.fetchRepo({ owner: this.owner, repo: this.repo });
    const chosen = selectFiles(files, { budgetChars: this.budgetChars });
    await progress("Reviewing");
    const prompt = buildReviewPrompt({ assignment: this.assignment, criteria: this.criteria, files: chosen, paths, language: this.language });
    const { result, model } = await this.gateway.generate(prompt, { parse: (raw) => parseReview(raw, this.criteria) });
    return { ...result, model, filesRead: chosen.length, filesTotal: paths.length };
  }
}

const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };

/** Numbers about the whole class, from the totals of the finished reviews. */
export function classStats(totals) {
  const t = totals.filter(Number.isFinite);
  if (!t.length) return null;
  return { count: t.length, average: Math.round(t.reduce((a, b) => a + b, 0) / t.length), median: median(t), min: Math.min(...t), max: Math.max(...t) };
}

/** Where one student stands, without names: rank and percent of the class at or below this total. */
export function anonComparison(total, totals) {
  const t = totals.filter(Number.isFinite);
  if (!t.length || !Number.isFinite(total)) return null;
  const below = t.filter((x) => x < total).length, same = t.filter((x) => x === total).length;
  return { total, ofCount: t.length, rank: t.filter((x) => x > total).length + 1, percentile: Math.round(((below + same / 2) / t.length) * 100), average: classStats(t).average };
}

export function buildComparisonPrompt(reviews, { language = "same" } = {}) {
  const lang = language === "same" ? "the same language as the reviews" : language;
  const rows = reviews.map((r, i) => `#${i + 1} total ${r.total}: ${r.summary} Improve: ${r.improvements.slice(0, 3).join("; ")}`).join("\n");
  return `Below are short reviews of a whole class's homework projects (no names). Write in ${lang}.
Return JSON only: { "overview": "2-3 sentences", "commonStrengths": ["..."], "commonIssues": ["..."], "teachingTips": ["what to repeat in class"] }
Reviews:
${rows}`;
}

export function parseComparison(raw) {
  let data;
  try { data = JSON.parse(String(raw).replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, "").trim()); }
  catch { throw new AIError("format", "The answer is not valid JSON."); }
  const list = (v) => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
  const out = { overview: str(data?.overview), commonStrengths: list(data?.commonStrengths), commonIssues: list(data?.commonIssues), teachingTips: list(data?.teachingTips) };
  if (!out.overview) throw new AIError("format", "The answer has no overview.");
  return out;
}
