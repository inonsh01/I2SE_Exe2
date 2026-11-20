import { collection, doc, getDocs, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "./firebase.js";

const call = (name) => async (data) => (await httpsCallable(functions, name)(data)).data;
export const startLecture = call("startLecture");
export const openAttendance = call("openAttendance");
export const getCode = call("getCode");
export const confirmAttendance = call("confirmAttendance");
export const overrideStatus = call("overrideStatus");
export const answerPing = call("answerPing");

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

const sessionPath = (courseId, sessionId, name) => collection(db, "courses", courseId, "sessions", sessionId, name);

/** Live: all check-ins of a session, oldest first (lecturer). */
export const watchPings = (courseId, sessionId, cb) =>
  onSnapshot(query(sessionPath(courseId, sessionId, "pings"), orderBy("number")),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))));

/** Live: the newest check-in of a session (student). */
export const watchLatestPing = (courseId, sessionId, cb) =>
  onSnapshot(query(sessionPath(courseId, sessionId, "pings"), orderBy("number", "desc"), limit(1)),
    (snap) => cb(snap.docs[0] ? { id: snap.docs[0].id, ...snap.docs[0].data() } : null));

/** Live: all answers to check-ins (lecturer). */
export const watchPingAnswers = (courseId, sessionId, cb) =>
  onSnapshot(sessionPath(courseId, sessionId, "pingAnswers"), (snap) => cb(snap.docs.map((d) => d.data())));

/** Live: this student's own answers. */
export const watchMyPingAnswers = (courseId, sessionId, uid, cb) =>
  onSnapshot(query(sessionPath(courseId, sessionId, "pingAnswers"), where("uid", "==", uid)),
    (snap) => cb(snap.docs.map((d) => d.data())));

/** The most recent session of the course with its attendance records and check-ins, or null. */
export async function getLastSession(courseId) {
  const snap = await getDocs(query(collection(db, "courses", courseId, "sessions"), orderBy("openedAt", "desc"), limit(1)));
  if (snap.empty) return null;
  const session = { id: snap.docs[0].id, ...snap.docs[0].data() };
  const [att, pings, answers] = await Promise.all([
    getDocs(sessionPath(courseId, session.id, "attendance")),
    getDocs(query(sessionPath(courseId, session.id, "pings"), orderBy("number"))),
    getDocs(sessionPath(courseId, session.id, "pingAnswers")),
  ]);
  return {
    session, records: att.docs.map((d) => d.data()).filter((a) => a.codeOk),
    ping: { pings: pings.docs.map((d) => ({ id: d.id, ...d.data() })), answers: answers.docs.map((d) => d.data()) },
  };
}
