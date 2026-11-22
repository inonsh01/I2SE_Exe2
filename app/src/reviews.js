import { collection, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "./firebase.js";

// One run works for up to 9 minutes on the server; the screen calls again while reviews remain.
const create = httpsCallable(functions, "createReviewBatch");
const run = httpsCallable(functions, "runReviews", { timeout: 540_000 });
export const createReviewBatch = async (data) => (await create(data)).data;
export const runReviews = async (data) => (await run(data)).data;

/** Live: the batches of a course, newest first (lecturer only). */
export const watchBatches = (courseId, cb) =>
  onSnapshot(query(collection(db, "courses", courseId, "reviewBatches"), orderBy("createdAt", "desc")),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))));

/** Live: the reviews of one batch (lecturer only). */
export const watchBatchReviews = (courseId, batchId, cb) =>
  onSnapshot(query(collection(db, "courses", courseId, "reviews"), where("batchId", "==", batchId)),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))));

/** Live: finished reviews that carry this student's e-mail. The rules allow only these. */
export const watchMyReviews = (courseId, email, cb) =>
  onSnapshot(query(collection(db, "courses", courseId, "reviews"), where("studentEmail", "==", String(email).toLowerCase()), where("status", "==", "done")),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0))),
    () => cb([]));
