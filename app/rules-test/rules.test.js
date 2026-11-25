// Security rules tests, run against the Firestore emulator: npm run test:rules
import { test, before, after, beforeEach } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, deleteDoc, updateDoc, serverTimestamp } from "firebase/firestore";

let env;
const C = "courses/c1", S = `${C}/sessions/s1`;

before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-rules", firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 } });
});
after(async () => { await env.cleanup(); });

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const put = (path, data) => setDoc(doc(db, path), data);
    await put("users/lec", { role: "lecturer", name: "Lecturer" });
    await put("users/s1", { role: "student", name: "Dana" });
    await put("users/s2", { role: "student", name: "Avi" });
    await put("users/other", { role: "lecturer", name: "Other lecturer" });
    await put(C, { lecturerId: "lec", name: "Course" });
    await put(`${C}/members/s1`, { name: "Dana", email: "dana@x.com" });
    await put(`${C}/members/s2`, { name: "Avi", email: "avi@x.com" });
    await put(`users/s1/memberships/c1`, { courseName: "Course" });
    await put(S, { lecturerId: "lec", status: "open", attendanceOpen: true });
    await put(`${S}/private/secret`, { secret: "abc", lecturerLocation: { lat: 1, lng: 1 } });
    await put(`${S}/attendance/s1`, { uid: "s1", status: "VERIFIED" });
    await put(`${S}/attendance/s2`, { uid: "s2", status: "REJECTED" });
    await put(`${S}/comments/k1`, { text: "hi", anonymous: true, likeCount: 0 });
    await put(`${S}/polls/open`, { question: "q", status: "open" });
    await put(`${S}/polls/closed`, { question: "q", status: "closed" });
    await put(`${S}/pollResults/open`, { counts: { a: 3 } });
    await put(`${S}/pollResults/closed`, { counts: { a: 3 } });
    await put(`${S}/pollVotes/s1_open`, { uid: "s1", optionId: "a" });
    await put(`${C}/reviews/r1`, { studentEmail: "dana@x.com", status: "done", result: { total: 80 } });
    await put(`${C}/reviews/r2`, { studentEmail: "avi@x.com", status: "done", result: { total: 60 } });
    await put(`${C}/reviews/r3`, { studentEmail: "dana@x.com", status: "running" });
    await put(`${C}/summaryJobs/j1`, { status: "done" });
    await put(`${C}/reviewBatches/b1`, { title: "hw" });
    await put(`${C}/roster/dana@x.com`, { email: "dana@x.com", name: "Dana", group: "1" });
  });
});

const as = (uid, claims = {}) => env.authenticatedContext(uid, claims).firestore();
const anon = () => env.unauthenticatedContext().firestore();

test("nobody on the web reads the secret behind the codes, not even the lecturer", async () => {
  await assertFails(getDoc(doc(as("lec"), `${S}/private/secret`)));
  await assertFails(getDoc(doc(as("s1"), `${S}/private/secret`)));
});

test("a signed-out visitor reads nothing", async () => {
  await assertFails(getDoc(doc(anon(), S)));
  await assertFails(getDoc(doc(anon(), `${C}/members/s1`)));
});

test("sessions: lecturer and members read, outsiders do not; nobody creates one", async () => {
  await assertSucceeds(getDoc(doc(as("lec"), S)));
  await assertSucceeds(getDoc(doc(as("s1"), S)));
  await assertFails(getDoc(doc(as("outsider"), S)));
  await assertFails(setDoc(doc(as("lec"), `${C}/sessions/new`), { status: "open" }));
});

test("attendance: a student reads only their own record; only the lecturer reads all; nobody writes from the web", async () => {
  await assertSucceeds(getDoc(doc(as("s1"), `${S}/attendance/s1`)));
  await assertFails(getDoc(doc(as("s1"), `${S}/attendance/s2`)));
  await assertSucceeds(getDoc(doc(as("lec"), `${S}/attendance/s2`)));
  await assertFails(setDoc(doc(as("s1"), `${S}/attendance/s1`), { uid: "s1", status: "VERIFIED", codeOk: true }));
  await assertFails(updateDoc(doc(as("s2"), `${S}/attendance/s2`), { status: "VERIFIED" }));
  await assertFails(setDoc(doc(as("lec"), `${S}/attendance/s3`), { status: "VERIFIED" }));
});

test("a student cannot change a session; the lecturer of another course cannot either", async () => {
  await assertFails(updateDoc(doc(as("s1"), S), { attendanceOpen: false }));
  await assertFails(updateDoc(doc(as("other"), S), { attendanceOpen: false }));
  await assertSucceeds(updateDoc(doc(as("lec"), S), { attendanceOpen: false }));
});

test("comments: anonymous has no author field; named carries the real author; limits are enforced", async () => {
  const col = (db, id) => doc(db, `${S}/comments/${id}`);
  const base = { createdAt: serverTimestamp(), likeCount: 0 };
  await assertSucceeds(setDoc(col(as("s1"), "a1"), { ...base, text: "ok", anonymous: true }));
  await assertFails(setDoc(col(as("s1"), "a2"), { ...base, text: "ok", anonymous: true, authorId: "s1" }));
  await assertSucceeds(setDoc(col(as("s1"), "n1"), { ...base, text: "ok", anonymous: false, authorId: "s1", authorName: "Dana" }));
  await assertFails(setDoc(col(as("s1"), "n2"), { ...base, text: "ok", anonymous: false, authorId: "s2", authorName: "Avi" }));
  await assertFails(setDoc(col(as("s1"), "n3"), { ...base, text: "ok", anonymous: false, authorId: "s1", authorName: "Someone else" }));
  await assertFails(setDoc(col(as("s1"), "long"), { ...base, text: "x".repeat(301), anonymous: true }));
  await assertFails(setDoc(col(as("s1"), "empty"), { ...base, text: "", anonymous: true }));
  await assertFails(setDoc(col(as("s1"), "likes"), { ...base, likeCount: 99, text: "ok", anonymous: true }));
  await assertFails(setDoc(col(as("outsider"), "out"), { ...base, text: "ok", anonymous: true }));
});

test("comments: students cannot edit or delete; the lecturer can delete", async () => {
  await assertFails(updateDoc(doc(as("s1"), `${S}/comments/k1`), { likeCount: 5 }));
  await assertFails(deleteDoc(doc(as("s1"), `${S}/comments/k1`)));
  await assertSucceeds(deleteDoc(doc(as("lec"), `${S}/comments/k1`)));
});

test("polls: counts are hidden from students until the poll is closed; votes are private", async () => {
  await assertSucceeds(getDoc(doc(as("s1"), `${S}/polls/open`)));
  await assertFails(getDoc(doc(as("s1"), `${S}/pollResults/open`)));
  await assertSucceeds(getDoc(doc(as("s1"), `${S}/pollResults/closed`)));
  await assertSucceeds(getDoc(doc(as("lec"), `${S}/pollResults/open`)));
  await assertSucceeds(getDoc(doc(as("s1"), `${S}/pollVotes/s1_open`)));
  await assertFails(getDoc(doc(as("s2"), `${S}/pollVotes/s1_open`)));
  await assertFails(getDoc(doc(as("lec"), `${S}/pollVotes/s1_open`)));
  await assertFails(setDoc(doc(as("s2"), `${S}/pollVotes/s2_open`), { uid: "s2", optionId: "a" }));
});

test("homework reviews: a student reads only their own finished review; the lecturer reads all", async () => {
  const dana = as("s1", { email: "Dana@X.com" });          // the e-mail is compared in lower case
  await assertSucceeds(getDoc(doc(dana, `${C}/reviews/r1`)));
  await assertFails(getDoc(doc(dana, `${C}/reviews/r2`)));
  await assertFails(getDoc(doc(dana, `${C}/reviews/r3`)));  // not finished yet
  await assertFails(getDoc(doc(as("s1"), `${C}/reviews/r1`)));   // a token without an e-mail
  await assertSucceeds(getDoc(doc(as("lec"), `${C}/reviews/r2`)));
  await assertFails(updateDoc(doc(dana, `${C}/reviews/r1`), { "result.total": 100 }));
});

test("lecturer-only data stays closed to students", async () => {
  for (const p of [`${C}/summaryJobs/j1`, `${C}/reviewBatches/b1`, `${C}/roster/dana@x.com`]) {
    await assertFails(getDoc(doc(as("s1"), p)));
    await assertSucceeds(getDoc(doc(as("lec"), p)));
  }
  await assertFails(setDoc(doc(as("s1"), `${C}/roster/me@x.com`), { email: "me@x.com", name: "Me", group: "" }));
});

test("roster: the lecturer writes only valid documents", async () => {
  const lec = as("lec");
  await assertSucceeds(setDoc(doc(lec, `${C}/roster/new@x.com`), { email: "new@x.com", name: "New", group: "2", addedAt: serverTimestamp() }));
  await assertFails(setDoc(doc(lec, `${C}/roster/a@x.com`), { email: "b@x.com", name: "Wrong id", group: "" }));
  await assertFails(setDoc(doc(lec, `${C}/roster/c@x.com`), { email: "c@x.com", name: "N", group: "", extra: 1 }));
  await assertFails(setDoc(doc(as("other"), `${C}/roster/d@x.com`), { email: "d@x.com", name: "N", group: "" }));
});

test("courses: only a lecturer creates one; only its lecturer changes or deletes it", async () => {
  await assertSucceeds(setDoc(doc(as("lec"), "courses/new"), { lecturerId: "lec", name: "New" }));
  await assertFails(setDoc(doc(as("s1"), "courses/new2"), { lecturerId: "s1", name: "New" }));
  await assertFails(setDoc(doc(as("lec"), "courses/new3"), { lecturerId: "other", name: "Not mine" }));
  await assertFails(updateDoc(doc(as("s1"), C), { name: "Hacked" }));
  await assertFails(deleteDoc(doc(as("other"), C)));
  await assertSucceeds(deleteDoc(doc(as("lec"), C)));
});

test("joining: a user adds only themselves; only the lecturer removes a student", async () => {
  await assertSucceeds(setDoc(doc(as("s3"), `${C}/members/s3`), { name: "New", email: "n@x.com" }));
  await assertFails(setDoc(doc(as("s3"), `${C}/members/s4`), { name: "Fake", email: "f@x.com" }));
  await assertFails(deleteDoc(doc(as("s2"), `${C}/members/s1`)));
  await assertFails(deleteDoc(doc(as("other"), `${C}/members/s1`)));
  await assertSucceeds(deleteDoc(doc(as("lec"), `${C}/members/s1`)));
  await assertSucceeds(deleteDoc(doc(as("lec"), "users/s1/memberships/c1")));
  await assertFails(getDoc(doc(as("s2"), "users/s1/memberships/c1")));
});
