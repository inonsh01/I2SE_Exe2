/** Rounds a time to the nearest half hour: 14:10 gives 14:00, 14:20 gives 14:30, 14:50 gives 15:00. A tie (14:15) rounds up. */
export function roundToHalfHour(date) {
  const d = new Date(date.getTime());
  const total = d.getHours() * 60 + d.getMinutes();
  const rounded = Math.floor((total + 15) / 30) * 30;
  d.setHours(0, rounded, 0, 0);
  return d;
}

const two = (n) => String(n).padStart(2, "0");

/** "25/11 14:30" from a Date, rounded to the half hour. */
export function lessonWhen(date) {
  const d = roundToHalfHour(date);
  return `${two(d.getDate())}/${two(d.getMonth() + 1)} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

export const lessonTitle = (number) => `Lesson ${number}`;

/** "Lesson 3 · 25/11 14:30" for a session ({ title, openedAt }) with a Firestore timestamp. */
export function lessonLabel(session) {
  const date = session?.openedAt?.toDate?.();
  return date ? `${session.title} · ${lessonWhen(date)}` : String(session?.title ?? "");
}
