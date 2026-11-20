import { createHmac, timingSafeEqual } from "node:crypto";

// Pure functions, no database and no clock of their own: easy to test.

/** Which time slice a moment belongs to. A new slice starts every periodSec seconds. */
export const sliceOf = (nowMs, periodSec) => Math.floor(nowMs / (periodSec * 1000));

/** The 6-digit code for a slice: HMAC of the session secret and the slice number. */
export function codeFor(secret, slice) {
  const digest = createHmac("sha256", secret).update(String(slice)).digest();
  return String(digest.readUInt32BE(0) % 1_000_000).padStart(6, "0");
}

export const currentCode = (secret, nowMs, periodSec) => codeFor(secret, sliceOf(nowMs, periodSec));

export const secondsLeft = (nowMs, periodSec) =>
  Math.ceil((periodSec * 1000 - (nowMs % (periodSec * 1000))) / 1000);

/** True if input equals the current code or one of the previous graceSlices codes. */
export function acceptsCode(secret, input, nowMs, periodSec, graceSlices = 1) {
  const now = sliceOf(nowMs, periodSec);
  const given = Buffer.from(String(input));
  let ok = false;
  for (let i = 0; i <= graceSlices; i++) {
    const expected = Buffer.from(codeFor(secret, now - i));
    if (expected.length === given.length && timingSafeEqual(expected, given)) ok = true;
  }
  return ok;
}

/** Milliseconds until the current code stops being the newest one. */
export const msLeft = (nowMs, periodSec) => periodSec * 1000 - (nowMs % (periodSec * 1000));
