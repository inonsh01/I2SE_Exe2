/** The attendance alert stays open for a limited time. `closesAtMs` is missing for old lectures, which stay open until closed by hand. */
export const attendanceOpenNow = (session, nowMs, graceMs = 0) =>
  !!session && session.status !== "closed" && session.attendanceOpen === true
  && (session.attendanceClosesAt == null || nowMs <= session.attendanceClosesAt.toMillis() + graceMs);
