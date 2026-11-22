import { collection, doc, getDocs, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "./firebase.js";

export const POLL_MAX_OPTIONS = 4;   // same limits as functions/polls.js
export const POLL_MIN_OPTIONS = 2;

const call = (name) => async (data) => (await httpsCallable(functions, name)(data)).data;
export const createPoll = call("createPoll");
export const votePoll = call("votePoll");
export const closePoll = call("closePoll");

const part = (courseId, sessionId, name) => collection(db, "courses", courseId, "sessions", sessionId, name);

/** Live: the polls of a session, newest first. */
export const watchPolls = (courseId, sessionId, cb) =>
  onSnapshot(query(part(courseId, sessionId, "polls"), orderBy("createdAt", "desc")),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))));

/** Live: all results of a session (lecturer only). Returns { pollId: {counts, total} }. */
export const watchAllResults = (courseId, sessionId, cb) =>
  onSnapshot(part(courseId, sessionId, "pollResults"),
    (snap) => cb(Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]))));

/** Live: the result of one poll. A student is allowed to read it only after the poll is closed. */
export const watchResult = (courseId, sessionId, pollId, cb) =>
  onSnapshot(doc(db, "courses", courseId, "sessions", sessionId, "pollResults", pollId), (d) => cb(d.exists() ? d.data() : null), () => cb(null));

/** Live: the polls this student has voted in. */
export const watchMyVotes = (courseId, sessionId, uid, cb) =>
  onSnapshot(query(part(courseId, sessionId, "pollVotes"), where("uid", "==", uid)),
    (snap) => cb(new Map(snap.docs.map((d) => [d.data().pollId, d.data().optionId]))));

/** History for the lecturer: sessions of the course, newest first, each with its polls and results. */
export async function getPollHistory(courseId, maxSessions = 30) {
  const sessions = await getDocs(query(collection(db, "courses", courseId, "sessions"), orderBy("openedAt", "desc"), limit(maxSessions)));
  const out = [];
  for (const s of sessions.docs) {
    const [polls, results] = await Promise.all([
      getDocs(query(part(courseId, s.id, "polls"), orderBy("createdAt"))), getDocs(part(courseId, s.id, "pollResults")),
    ]);
    if (polls.empty) continue;
    const res = Object.fromEntries(results.docs.map((d) => [d.id, d.data()]));
    out.push({ session: { id: s.id, ...s.data() }, polls: polls.docs.map((d) => ({ id: d.id, ...d.data(), result: res[d.id] })) });
  }
  return out;
}

/** Closes every active poll of a session. Used when the lecture ends. */
export async function closeActivePolls(courseId, sessionId) {
  const snap = await getDocs(query(part(courseId, sessionId, "polls"), where("status", "==", "active")));
  await Promise.all(snap.docs.map((d) => closePoll({ courseId, sessionId, pollId: d.id })));
}
