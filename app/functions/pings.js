// Pure logic for periodic check-ins ("pings").

/** Time until the next check-in, in milliseconds. */
export const pingDelayMs = (intervalMin) => intervalMin * 60_000;

/** True if an answer that arrives at nowMs is still in time (a few seconds of grace for the network). */
export const answerInTime = (expiresAtMs, nowMs, graceMs) => nowMs <= expiresAtMs + graceMs;
