import { AIError, kindFromHttp } from "./errors.js";

/** The only class that knows the Gemini web interface. Everything else talks to the AIGateway. */
export class GeminiProvider {
  constructor({ apiKey, fetchFn = fetch, timeoutMs = 120_000 }) {
    this.apiKey = apiKey; this.fetchFn = fetchFn; this.timeoutMs = timeoutMs;
  }

  /** Returns the text of the answer. Throws AIError. */
  async generate({ model, prompt, json = true, thinking = "low", media = [], maxOutputTokens }) {
    // media: [{ fileUri, mimeType }]: an uploaded file, or a public YouTube address
    const parts = [...media.map((m) => ({ fileData: { fileUri: m.fileUri, ...(m.mimeType ? { mimeType: m.mimeType } : {}) } })), { text: prompt }];
    const body = {
      contents: [{ role: "user", parts }],
      generationConfig: { ...(maxOutputTokens ? { maxOutputTokens } : {}), ...(json ? { responseMimeType: "application/json" } : {}), ...(thinking ? { thinkingConfig: { thinkingLevel: thinking } } : {}) },
    };
    try { return await this.#post(model, body); }
    catch (e) {
      // Some models do not accept a thinking level. Try once more without it.
      if (e.kind === "bad" && thinking && /thinking/i.test(e.message)) { delete body.generationConfig.thinkingConfig; return this.#post(model, body); }
      throw e;
    }
  }

  async #post(model, body) {
    let res;
    try {
      res = await this.fetchFn(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
        body: JSON.stringify(body), signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (e) { throw new AIError("overloaded", `No answer from the AI service (${e.name}).`); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { const msg = data?.error?.message ?? `HTTP ${res.status}`; throw new AIError(kindFromHttp(res.status, msg), msg); }
    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    if (!text) throw new AIError("format", "The AI service returned an empty answer.");
    return text;
  }
}
