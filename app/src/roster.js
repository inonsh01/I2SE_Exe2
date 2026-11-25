import { collection, doc, onSnapshot, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "./firebase.js";

const col = (courseId) => collection(db, "courses", courseId, "roster");

/** Live: the class list of a course (lecturer only). */
export const watchRoster = (courseId, cb) =>
  onSnapshot(col(courseId), (snap) => cb(snap.docs.map((d) => d.data())), () => cb([]));

/** Adds students from a file. Nobody is removed; an e-mail that is already on the list is updated. Batches hold 500 writes, so the work is cut into pieces. */
export async function addToRoster(courseId, students) {
  for (let i = 0; i < students.length; i += 400) {
    const b = writeBatch(db);
    for (const s of students.slice(i, i + 400)) {
      b.set(doc(col(courseId), s.email), { email: s.email, name: s.name, group: s.group, addedAt: serverTimestamp() });
    }
    await b.commit();
  }
}

/** Removes one student from the course: from the class list, and, if the student joined, from the course members. */
export async function removeStudent(courseId, member) {
  const b = writeBatch(db);
  if (member.email) b.delete(doc(col(courseId), String(member.email).toLowerCase()));
  if (!String(member.id).startsWith("roster:")) {
    b.delete(doc(db, "courses", courseId, "members", member.id));
    b.delete(doc(db, "users", member.id, "memberships", courseId));
  }
  await b.commit();
}

/** Reads .xlsx (in the browser) or .csv and returns rows of cells. */
export async function readRosterFile(file) {
  if (/\.csv$|\.txt$/i.test(file.name)) { const { parseCsv } = await import("./rosterMath.js"); return parseCsv(await file.text()); }
  const { default: readXlsxFile } = await import("read-excel-file/browser");
  return readXlsxFile(file);
}
