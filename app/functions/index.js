import { onCall, HttpsError } from "firebase-functions/v2/https";
import { setGlobalOptions } from "firebase-functions/v2";
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { randomBytes } from "node:crypto";
import { SETTINGS } from "./settings.js";
import { currentCode, acceptsCode, secondsLeft } from "./code.js";

setGlobalOptions({ region: SETTINGS.region, maxInstances: SETTINGS.maxInstances });
initializeApp();
const db = getFirestore();

const courseRef = (id) => db.doc(`courses/${id}`);
const sessionRef = (cid, sid) => db.doc(`courses/${cid}/sessions/${sid}`);
const secretRef = (cid, sid) => db.doc(`courses/${cid}/sessions/${sid}/private/secret`);

function need(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  return request.auth.uid;
}

async function requireLecturer(courseId, uid) {
  const course = await courseRef(courseId).get();
  if (!course.exists) throw new HttpsError("not-found", "Course not found.");
  if (course.data().lecturerId !== uid) throw new HttpsError("permission-denied", "Lecturers of this course only.");
  return course.data();
}

/** Lecturer opens attendance. The secret behind the codes is created here and never sent to students. */
export const startAttendance = onCall(async (request) => {
  const uid = need(request);
  const { courseId } = request.data;
  const course = await requireLecturer(courseId, uid);

  const open = await db.collection(`courses/${courseId}/sessions`).where("status", "==", "open").limit(1).get();
  if (!open.empty) return { sessionId: open.docs[0].id };

  const ref = db.collection(`courses/${courseId}/sessions`).doc();
  const batch = db.batch();
  batch.set(ref, {
    courseId, lecturerId: uid, title: course.name, status: "open",
    openedAt: FieldValue.serverTimestamp(), codePeriodSec: SETTINGS.codePeriodSec,
  });
  batch.set(secretRef(courseId, ref.id), { secret: randomBytes(32).toString("hex") });
  await batch.commit();
  return { sessionId: ref.id };
});

/** The lecturer's screen asks for the code that is valid right now. */
export const getCode = onCall(async (request) => {
  const uid = need(request);
  const { courseId, sessionId } = request.data;
  await requireLecturer(courseId, uid);
  const [session, secret] = await Promise.all([sessionRef(courseId, sessionId).get(), secretRef(courseId, sessionId).get()]);
  if (!session.exists || session.data().status !== "open") throw new HttpsError("failed-precondition", "Attendance is not open.");
  const period = session.data().codePeriodSec;
  const now = Date.now();
  return { code: currentCode(secret.data().secret, now, period), secondsLeft: secondsLeft(now, period), periodSec: period };
});

/** A student sends the code they typed. The check happens here, on the server. */
export const confirmAttendance = onCall(async (request) => {
  const uid = need(request);
  const { courseId, sessionId, code } = request.data;
  const attRef = db.doc(`courses/${courseId}/sessions/${sessionId}/attendance/${uid}`);

  return db.runTransaction(async (tx) => {
    const [member, session, secret, att] = await Promise.all([
      tx.get(db.doc(`courses/${courseId}/members/${uid}`)),
      tx.get(sessionRef(courseId, sessionId)),
      tx.get(secretRef(courseId, sessionId)),
      tx.get(attRef),
    ]);
    if (!member.exists) throw new HttpsError("permission-denied", "Join the course first.");
    if (!session.exists || session.data().status !== "open") throw new HttpsError("failed-precondition", "Attendance is closed.");
    if (att.exists && att.data().codeOk) return { ok: true, already: true };

    const attempts = att.exists ? att.data().attempts ?? 0 : 0;
    if (attempts >= SETTINGS.maxWrongAttempts) return { ok: false, locked: true };

    if (acceptsCode(secret.data().secret, code, Date.now(), session.data().codePeriodSec, SETTINGS.graceSlices)) {
      tx.set(attRef, {
        uid, name: member.data().name, email: member.data().email,
        codeOk: true, status: "UNVERIFIED_LOCATION", note: "location not checked yet",
        confirmedAt: FieldValue.serverTimestamp(), attempts,
      });
      return { ok: true };
    }
    tx.set(attRef, { uid, codeOk: false, attempts: attempts + 1 }, { merge: true });
    return { ok: false, remaining: SETTINGS.maxWrongAttempts - attempts - 1 };
  });
});
