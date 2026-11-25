import { collection, getCountFromServer, getDocs, limit, orderBy, query, where } from "firebase/firestore";
import { db } from "./firebase.js";

const cache = new Map();   // courseId -> { at, data }. The overview is opened often, the numbers change slowly.

/** Forgets the saved numbers of a course (after a reset). */
export const clearStats = (courseId) => cache.delete(courseId);

/** Numbers for the overview: lectures, summaries, and attendance of the latest lectures (oldest first). */
export async function loadStats(courseId, { maxLectures = 8, maxAgeMs = 30_000 } = {}) {
  const hit = cache.get(courseId);
  if (hit && Date.now() - hit.at < maxAgeMs) return hit.data;

  const sessionsCol = collection(db, "courses", courseId, "sessions");
  const [recent, total, summaries] = await Promise.all([
    getDocs(query(sessionsCol, orderBy("openedAt", "desc"), limit(maxLectures))),
    getCountFromServer(sessionsCol),
    getCountFromServer(query(collection(db, "courses", courseId, "summaryJobs"), where("status", "==", "done"))),
  ]);
  const lectures = await Promise.all(recent.docs.map(async (d) => {
    const att = await getDocs(query(collection(sessionsCol, d.id, "attendance"), where("codeOk", "==", true)));
    return { id: d.id, title: d.data().title, openedAt: d.data().openedAt, records: att.docs.map((x) => x.data()) };
  }));
  const data = { lectureCount: total.data().count, summaryCount: summaries.data().count, lectures: lectures.reverse() };
  cache.set(courseId, { at: Date.now(), data });
  return data;
}
