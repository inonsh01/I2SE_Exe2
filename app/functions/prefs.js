// Lecturer preferences: validation and limits. Pure functions, easy to test.

export const PREF_DEFAULTS = { requireCode: true, codePeriodSec: 15, maxDistanceM: 150, attendanceWindowSec: 60, pingMode: false, devMode: false };
export const PREF_LIMITS = { codePeriodSec: [5, 60], maxDistanceM: [20, 1000], attendanceWindowSec: [10, 600] };

const clampInt = (value, [min, max], fallback) => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

/** Takes whatever is stored and returns safe values. Missing or wrong values fall back to the defaults. */
export function normalizePrefs(raw = {}) {
  return {
    requireCode: raw?.requireCode === false ? false : PREF_DEFAULTS.requireCode,
    codePeriodSec: clampInt(raw?.codePeriodSec ?? PREF_DEFAULTS.codePeriodSec, PREF_LIMITS.codePeriodSec, PREF_DEFAULTS.codePeriodSec),
    maxDistanceM: clampInt(raw?.maxDistanceM ?? PREF_DEFAULTS.maxDistanceM, PREF_LIMITS.maxDistanceM, PREF_DEFAULTS.maxDistanceM),
    attendanceWindowSec: clampInt(raw?.attendanceWindowSec ?? PREF_DEFAULTS.attendanceWindowSec, PREF_LIMITS.attendanceWindowSec, PREF_DEFAULTS.attendanceWindowSec),
    pingMode: raw?.pingMode === true,
    devMode: raw?.devMode === true,
  };
}
