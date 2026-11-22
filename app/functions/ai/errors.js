/** An error from the AI service. `kind` tells the gateway what to do next. */
export class AIError extends Error {
  /** kind: "quota" (daily limit), "rate" (too many requests now), "overloaded", "unavailable" (model gone), "bad" (our request), "limit" (our own daily cap), "format" (answer unusable) */
  constructor(kind, message) { super(message); this.name = "AIError"; this.kind = kind; }
}

/** Maps an HTTP answer of the Gemini API to an AIError kind. */
export function kindFromHttp(status, message = "") {
  if (status === 429) return /PerDay|per day/i.test(message) ? "quota" : "rate";
  if (status === 503 || status === 500 || status === 504) return "overloaded";
  if (status === 404) return "unavailable";
  return "bad";
}
