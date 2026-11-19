import {
  addDoc, collection, doc, limit, onSnapshot, query, serverTimestamp, updateDoc, where,
} from "firebase/firestore";
import { db } from "./firebase.js";

// A session is one class meeting inside a course. Status: "open" or "closed".
const sessions = (courseId) => collection(db, "courses", courseId, "sessions");

export async function startSession(user, course) {
  const ref = await addDoc(sessions(course.id), {
    courseId: course.id, lecturerId: user.uid, title: course.name,
    status: "open", openedAt: serverTimestamp(),
  });
  return ref.id;
}

export function closeSession(courseId, sessionId) {
  return updateDoc(doc(db, "courses", courseId, "sessions", sessionId),
    { status: "closed", closedAt: serverTimestamp() });
}

/** Live: calls cb with the open session of the course, or null. Returns an unsubscribe function. */
export function watchOpenSession(courseId, cb, onError) {
  const q = query(sessions(courseId), where("status", "==", "open"), limit(1));
  return onSnapshot(q, (snap) => {
    const d = snap.docs[0];
    cb(d ? { id: d.id, ...d.data() } : null);
  }, onError);
}
