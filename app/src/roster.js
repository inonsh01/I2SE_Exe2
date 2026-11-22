import { collection, doc, getDocs, onSnapshot, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "./firebase.js";

const col = (courseId) => collection(db, "courses", courseId, "roster");

/** Live: the class list of a course (lecturer only). */
export const watchRoster = (courseId, cb) =>
  onSnapshot(col(courseId), (snap) => cb(snap.docs.map((d) => d.data())), () => cb([]));

/** Replaces the class list. A batch holds 500 writes, so the work is cut into pieces. */
export async function saveRoster(courseId, students) {
  const old = (await getDocs(col(courseId))).docs.map((d) => d.id);
  const keep = new Set(students.map((s) => s.email));
  const ops = [
    ...old.filter((id) => !keep.has(id)).map((id) => ({ del: id })),
    ...students.map((s) => ({ set: s })),
  ];
  for (let i = 0; i < ops.length; i += 400) {
    const b = writeBatch(db);
    for (const op of ops.slice(i, i + 400)) {
      if (op.del) b.delete(doc(col(courseId), op.del));
      else b.set(doc(col(courseId), op.set.email), { email: op.set.email, name: op.set.name, group: op.set.group, addedAt: serverTimestamp() });
    }
    await b.commit();
  }
}

/** Reads .xlsx (in the browser) or .csv and returns rows of cells. */
export async function readRosterFile(file) {
  if (/\.csv$|\.txt$/i.test(file.name)) { const { parseCsv } = await import("./rosterMath.js"); return parseCsv(await file.text()); }
  const { default: readXlsxFile } = await import("read-excel-file/browser");
  return readXlsxFile(file);
}
