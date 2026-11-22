import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "./firebase.js";

// The server works up to 9 minutes. The browser does not wait: it watches the job document instead.
const create = httpsCallable(functions, "createSummaryJob", { timeout: 540_000 });
export const createSummaryJob = async (data) => (await create(data)).data;

/** Live: the summary jobs of a course, newest first (lecturer only). */
export const watchSummaryJobs = (courseId, cb) =>
  onSnapshot(query(collection(db, "courses", courseId, "summaryJobs"), orderBy("createdAt", "desc")),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))));
