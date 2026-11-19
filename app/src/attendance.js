import { collection, doc, onSnapshot } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "./firebase.js";

const call = (name) => async (data) => (await httpsCallable(functions, name)(data)).data;
export const startAttendance = call("startAttendance");
export const getCode = call("getCode");
export const confirmAttendance = call("confirmAttendance");

/** Live: confirmed students of a session (lecturer). */
export function watchAttendance(courseId, sessionId, cb) {
  return onSnapshot(collection(db, "courses", courseId, "sessions", sessionId, "attendance"),
    (snap) => cb(snap.docs.map((d) => d.data()).filter((a) => a.codeOk)));
}

/** Live: this student's own record in a session, or null. */
export function watchMyAttendance(courseId, sessionId, uid, cb) {
  return onSnapshot(doc(db, "courses", courseId, "sessions", sessionId, "attendance", uid),
    (snap) => cb(snap.exists() && snap.data().codeOk ? snap.data() : null));
}
