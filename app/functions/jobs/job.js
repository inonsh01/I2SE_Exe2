import { friendlyAIError } from "../ai/gateway.js";

/**
 * A background job with a visible state: waiting, running, done, failed.
 * SummaryJob and ReviewJob extend it and only write `process`.
 * `ref` is anything with update(), so tests can use a simple fake.
 */
export class Job {
  constructor(ref, stamp = () => new Date()) { this.ref = ref; this.stamp = stamp; }

  async execute() {
    try {
      await this.ref.update({ status: "running", progress: "Starting" });
      const result = await this.process((progress) => this.ref.update({ progress }));
      await this.ref.update({ status: "done", progress: "Done", result, finishedAt: this.stamp() });
    } catch (e) {
      await this.ref.update({ status: "failed", error: e?.userMessage ?? (e?.kind ? friendlyAIError(e) : "Something went wrong. Try again."), finishedAt: this.stamp() });
    }
  }

  async process() { throw new Error("process() is not implemented"); }
}
