import {
  addDoc, collection, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, setDoc, where,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "./firebase.js";

// The data model supports many courses. The demo screens use only the first one.

export async function createCourse(user, name) {
  const ref = await addDoc(collection(db, "courses"), {
    name, lecturerId: user.uid, lecturerName: user.displayName ?? "", createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function getLecturerCourses(uid) {
  const snap = await getDocs(query(collection(db, "courses"), where("lecturerId", "==", uid)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function getCourse(courseId) {
  const snap = await getDoc(doc(db, "courses", courseId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

/** Student joins a course once. Stored on both sides: course members, and the student's own list. */
export async function joinCourse(user, course) {
  // Already a member: nothing to do (opening the link again is harmless).
  const mine = await getDoc(doc(db, "users", user.uid, "memberships", course.id));
  if (mine.exists()) return;
  await setDoc(doc(db, "courses", course.id, "members", user.uid), {
    name: user.displayName ?? "", email: user.email ?? "", joinedAt: serverTimestamp(),
  });
  await setDoc(doc(db, "users", user.uid, "memberships", course.id), {
    courseName: course.name, joinedAt: serverTimestamp(),
  });
}

export async function getMemberships(uid) {
  const snap = await getDocs(collection(db, "users", uid, "memberships"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/** Live list of students in a course (lecturer only). Returns an unsubscribe function. */
export function watchMembers(courseId, cb) {
  return onSnapshot(collection(db, "courses", courseId, "members"),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))));
}

export const joinLink = (courseId) => `${location.origin}/?course=${courseId}`;

/** Deletes the course and everything in it. Done on the server, which can remove all the nested data. */
export const deleteCourse = async (courseId) => (await httpsCallable(functions, "deleteCourse", { timeout: 300_000 })({ courseId })).data;

/** Resets a course: deletes the lectures and everything in them; optionally the students and the class list too. */
export const resetCourse = async (courseId, removeStudents) => (await httpsCallable(functions, "resetCourse", { timeout: 300_000 })({ courseId, removeStudents })).data;
