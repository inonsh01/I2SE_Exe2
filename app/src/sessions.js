import {
  collection, doc, limit, onSnapshot, query, serverTimestamp, updateDoc, where,
} from "firebase/firestore";
import { db } from "./firebase.js";

// A session is one class meeting inside a course. Status: "open" or "closed".
const sessions = (courseId) => collection(db, "courses", courseId, "sessions");

/** End the lecture (attendance closes with it). */
export function closeSession(courseId, sessionId) {
  return updateDoc(doc(db, "courses", courseId, "sessions", sessionId),
    { status: "closed", attendanceOpen: false, closedAt: serverTimestamp() });
}

export function closeAttendance(courseId, sessionId) {
  return updateDoc(doc(db, "courses", courseId, "sessions", sessionId), { attendanceOpen: false });
}

/** Live: calls cb with the open session of the course, or null. Returns an unsubscribe function. */
export function watchOpenSession(courseId, cb, onError) {
  const q = query(sessions(courseId), where("status", "==", "open"), limit(1));
  return onSnapshot(q, (snap) => {
    const d = snap.docs[0];
    cb(d ? { id: d.id, ...d.data() } : null);
  }, onError);
}

/** The number of the next lecture of the course: lectures so far plus one. */
export async function nextLessonNumber(courseId) {
  const { getCountFromServer } = await import("firebase/firestore");
  return (await getCountFromServer(sessions(courseId))).data().count + 1;
}
