// Pure helpers for the overview statistics.

/** Attendance of one lecture in percent of the students in the course (never above 100). */
export const ratePercent = (confirmed, members) => (members > 0 ? Math.min(100, Math.round((confirmed / members) * 100)) : 0);

/** Average of the rates of the given lectures, or null when there are none. */
export function averageRate(rates) {
  const list = rates.filter((r) => Number.isFinite(r));
  return list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null;
}

/** How the students of the course split in one lecture. `missing` are students who did not confirm. */
export function breakdown(records, members) {
  const count = (st) => records.filter((r) => r.status === st).length;
  const verified = count("VERIFIED"), unverified = count("UNVERIFIED_LOCATION"), rejected = count("REJECTED");
  return { verified, unverified, rejected, missing: Math.max(0, members - verified - unverified - rejected) };
}
