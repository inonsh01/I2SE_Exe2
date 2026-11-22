// Pure validation of a new poll. The server uses it, and it is tested without a database.

export const POLL_LIMITS = { minOptions: 2, maxOptions: 4, maxQuestion: 200, maxOption: 80 };

/** Returns { ok: true, question, options: [{id, text}] } or { ok: false, error }. */
export function validatePoll(input) {
  const question = String(input?.question ?? "").trim();
  if (!question) return { ok: false, error: "The question is empty." };
  if (question.length > POLL_LIMITS.maxQuestion) return { ok: false, error: "The question is too long." };

  const texts = (Array.isArray(input?.options) ? input.options : []).map((t) => String(t ?? "").trim()).filter(Boolean);
  if (texts.length < POLL_LIMITS.minOptions) return { ok: false, error: `A poll needs at least ${POLL_LIMITS.minOptions} answers.` };
  if (texts.length > POLL_LIMITS.maxOptions) return { ok: false, error: `A poll can have at most ${POLL_LIMITS.maxOptions} answers.` };
  if (texts.some((t) => t.length > POLL_LIMITS.maxOption)) return { ok: false, error: "An answer is too long." };
  if (new Set(texts.map((t) => t.toLowerCase())).size !== texts.length) return { ok: false, error: "Two answers are the same." };

  return { ok: true, question, options: texts.map((text, i) => ({ id: `o${i}`, text })) };
}
