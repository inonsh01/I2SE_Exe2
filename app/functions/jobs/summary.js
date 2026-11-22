import { Job } from "./job.js";
import { AIError } from "../ai/errors.js";

export const MAX_TRANSCRIPT_CHARS = 800_000;     // about 90 minutes of speech, and below the size limit of a database document

/** The instructions for the AI. The answer must be JSON with a fixed shape. */
export function buildSummaryPrompt(text, { language = "same" } = {}) {
  const lang = language === "same" ? "the same language as the transcript" : language;
  return `You are summarizing a university lecture from its transcript.
Write the summary in ${lang}.
Return JSON only, with exactly these keys:
{
  "overview": "2-3 sentences about the whole lecture",
  "topics": [{ "time": "hh:mm:ss or mm:ss from the transcript, or null if the transcript has no times", "title": "short title", "points": ["key point", "..."] }],
  "concepts": [{ "term": "concept", "explanation": "one or two sentences" }],
  "questions": [{ "question": "a question asked in class", "answer": "the answer that was given" }],
  "tasks": ["homework or task that was mentioned"]
}
Rules:
- Leave out greetings, small talk and administrative chatter. Do not identify speakers.
- Use only what is in the transcript. Do not invent facts, times or questions.
- "questions" are questions that were asked in class together with the answers given. Use an empty list if there are none.
- "tasks" are homework or tasks that were mentioned. Use an empty list if there are none.

Transcript:
"""
${text}
"""`;
}

const list = (v) => (Array.isArray(v) ? v : []);
const str = (v) => (v == null ? "" : String(v).trim());

/** Reads the AI answer and returns a clean object. Throws AIError("format") if it is unusable. */
export function parseSummary(raw) {
  let data;
  try { data = JSON.parse(String(raw).replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, "").trim()); }
  catch { throw new AIError("format", "The answer is not valid JSON."); }
  if (!data || typeof data !== "object") throw new AIError("format", "The answer has no content.");

  const out = {
    overview: str(data.overview),
    topics: list(data.topics).map((t) => ({ time: str(t?.time) || null, title: str(t?.title), points: list(t?.points).map(str).filter(Boolean) })).filter((t) => t.title),
    concepts: list(data.concepts).map((c) => ({ term: str(c?.term), explanation: str(c?.explanation) })).filter((c) => c.term),
    questions: list(data.questions).map((q) => ({ question: str(q?.question), answer: str(q?.answer) })).filter((q) => q.question),
    tasks: list(data.tasks).map(str).filter(Boolean),
  };
  if (!out.overview && !out.topics.length) throw new AIError("format", "The answer has no summary.");
  return out;
}

export class SummaryJob extends Job {
  constructor(ref, { gateway, text, language }) { super(ref); this.gateway = gateway; this.text = text; this.language = language; }

  async process(progress) {
    await progress("Reading the text");
    if (this.text.length > MAX_TRANSCRIPT_CHARS) throw new AIError("bad", "The text is too long.");
    await progress("Summarizing");
    const { result, model } = await this.gateway.generate(buildSummaryPrompt(this.text, { language: this.language }), { parse: parseSummary });
    return { ...result, model };
  }
}
