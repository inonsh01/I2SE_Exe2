import { AIError } from "./errors.js";

/**
 * The single door to the AI. It tries the models in order, retries a busy model once,
 * skips a model whose daily quota is used, and refuses when our own daily cap is reached.
 * Tests give it a fake provider, so no real AI is needed.
 */
export class AIGateway {
  constructor({ provider, models, usage, retryWaitMs = 4000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
    this.provider = provider; this.models = models; this.usage = usage; this.retryWaitMs = retryWaitMs; this.sleep = sleep;
  }

  /** `parse` turns the text into the wanted object and throws if it is unusable. */
  async generate(prompt, { parse = (t) => t, json = true, media = [], maxOutputTokens } = {}) {
    await this.usage.take();                                   // our own daily cap, for cost protection
    let last = new AIError("unavailable", "No AI model is available.");
    for (const model of this.models) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const text = await this.provider.generate({ model, prompt, json, media, maxOutputTokens });
          return { result: parse(text), model };
        } catch (e) {
          last = e instanceof AIError ? e : new AIError("format", e.message);
          if (last.kind === "overloaded" && attempt === 0) { await this.sleep(this.retryWaitMs); continue; }   // busy: wait and try once more
          break;                                                                                                   // anything else: next model
        }
      }
    }
    throw last;
  }
}

/** Plain message for the lecturer, without technical detail. */
export function friendlyAIError(e) {
  switch (e?.kind) {
    case "limit": return "The daily limit of AI requests was reached. Try again tomorrow.";
    case "quota": return "The free quota of the AI service is used up for today. Try again later.";
    case "rate": case "overloaded": return "The AI service is busy right now. Try again in a few minutes.";
    case "format": return "The AI answer could not be used. Try again.";
    default: return "The AI request failed. Try again.";
  }
}
