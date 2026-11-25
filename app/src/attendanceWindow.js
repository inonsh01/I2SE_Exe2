/** The attendance alert stays open for a limited time. `closesAtMs` is missing for old lectures, which stay open until closed by hand. */
export const attendanceOpenNow = (session, nowMs, graceMs = 0) =>
  !!session && session.status !== "closed" && session.attendanceOpen === true
  && (session.attendanceClosesAt == null || nowMs <= session.attendanceClosesAt.toMillis() + graceMs);

export const isAttendanceOpen = (session, nowMs) => attendanceOpenNow(session, nowMs);

/** Seconds as m:ss, for the countdown. */
export const formatLeft = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
