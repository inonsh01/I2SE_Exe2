import { onCall, HttpsError } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { setGlobalOptions } from "firebase-functions/v2";
import { logger } from "firebase-functions";
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue, Timestamp } from "firebase-admin/firestore";
import { randomBytes } from "node:crypto";
import { SETTINGS } from "./settings.js";
import { currentCode, acceptsCode, msLeft } from "./code.js";
import { normalizePrefs } from "./prefs.js";
import { pingDelayMs, answerInTime } from "./pings.js";
import { validatePoll } from "./polls.js";
import { AIError } from "./ai/errors.js";
import { GeminiProvider } from "./ai/gemini.js";
import { AIGateway } from "./ai/gateway.js";
import { SummaryJob, MAX_TRANSCRIPT_CHARS } from "./jobs/summary.js";
import { GeminiFiles, classifyLink, downloadMedia, guessMime } from "./ai/media.js";
import { getStorage } from "firebase-admin/storage";
import { ReviewJob, parseCriteria, classStats, anonComparison, buildComparisonPrompt, parseComparison } from "./jobs/review.js";
import { parseRepoList, fetchRepoFiles } from "./repo.js";
import { attendanceOpenNow } from "./attendanceWindow.js";
import { cleanPoint, decideStatus } from "./geo.js";

setGlobalOptions({ region: SETTINGS.region, maxInstances: SETTINGS.maxInstances });
initializeApp();
const db = getFirestore();

const courseRef = (id) => db.doc(`courses/${id}`);
const sessionRef = (cid, sid) => db.doc(`courses/${cid}/sessions/${sid}`);
const secretRef = (cid, sid) => db.doc(`courses/${cid}/sessions/${sid}/private/secret`);

/** The lecturer's own settings (stored by the web app), checked and limited here on the server. */
async function lecturerPrefs(uid) {
  const snap = await db.doc(`users/${uid}`).get();
  return normalizePrefs(snap.exists ? snap.data().settings : undefined);
}

/** Fields written when the attendance alert is sent. Ping mode starts at the first alert of the lecture and not again. */
const openFields = (prefs, alreadyScheduled = false) => {
  const fields = {
    attendanceOpen: true, attendanceOpenedAt: FieldValue.serverTimestamp(),
    requireCode: prefs.requireCode, codePeriodSec: prefs.codePeriodSec, maxDistanceM: prefs.maxDistanceM,
    attendanceWindowSec: prefs.attendanceWindowSec, attendanceClosesAt: Timestamp.fromMillis(Date.now() + prefs.attendanceWindowSec * 1000),
  };
  if (prefs.pingMode && !alreadyScheduled) {
    const intervalMin = prefs.devMode ? SETTINGS.devPingIntervalMin : SETTINGS.pingIntervalMin;
    fields.pingScheduled = true;
    fields.pingIntervalMin = intervalMin; fields.pingWindowSec = SETTINGS.pingWindowSec;
    fields.nextPingAt = Timestamp.fromMillis(Date.now() + pingDelayMs(intervalMin));
  }
  return fields;
};

/** The scheduler looks at this small list instead of searching every session. */
const scheduleDoc = (courseId, sessionId, fields) =>
  fields.pingScheduled ? db.doc(`activeLectures/${sessionId}`).set({ courseId, sessionId, nextPingAt: fields.nextPingAt }) : null;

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

/** Lecturer starts a lecture. Optionally the attendance alert is sent right away. The secret behind the codes is created here and never sent to students. */
export const startLecture = onCall({ minInstances: SETTINGS.warmInstances }, async (request) => {
  const uid = need(request);
  const { courseId, title, location, sendAttendance } = request.data;
  const course = await requireLecturer(courseId, uid);

  const open = await db.collection(`courses/${courseId}/sessions`).where("status", "==", "open").limit(1).get();
  if (!open.empty) return { sessionId: open.docs[0].id };

  const prefs = await lecturerPrefs(uid);
  const firstOpen = openFields(prefs);
  const ref = db.collection(`courses/${courseId}/sessions`).doc();
  const batch = db.batch();
  batch.set(ref, {
    courseId, lecturerId: uid, title: String(title || course.name).slice(0, 120), status: "open",
    openedAt: FieldValue.serverTimestamp(), codePeriodSec: prefs.codePeriodSec,
    ...(sendAttendance ? firstOpen : { attendanceOpen: false }),
  });
  batch.set(secretRef(courseId, ref.id), {
    secret: randomBytes(32).toString("hex"), lecturerLocation: sendAttendance ? cleanPoint(location) : null,
  });
  if (sendAttendance && firstOpen.pingScheduled) {
    batch.set(db.doc(`activeLectures/${ref.id}`), { courseId, sessionId: ref.id, nextPingAt: firstOpen.nextPingAt });
  }
  await batch.commit();
  return { sessionId: ref.id };
});

/** Lecturer sends the attendance alert during a lecture. Students with the course get the prompt. */
export const openAttendance = onCall({ minInstances: SETTINGS.warmInstances }, async (request) => {
  const uid = need(request);
  const { courseId, sessionId, location } = request.data;
  await requireLecturer(courseId, uid);
  const session = await sessionRef(courseId, sessionId).get();
  if (!session.exists || session.data().status !== "open") throw new HttpsError("failed-precondition", "The lecture is not running.");
  await secretRef(courseId, sessionId).set({ lecturerLocation: cleanPoint(location) }, { merge: true });
  const fields = openFields(await lecturerPrefs(uid), session.data().pingScheduled === true);
  await sessionRef(courseId, sessionId).update(fields);
  await scheduleDoc(courseId, sessionId, fields);
  return { ok: true };
});

/** The lecturer's screen asks for the code that is valid right now. */
export const getCode = onCall({ minInstances: SETTINGS.warmInstances }, async (request) => {
  const uid = need(request);
  const { courseId, sessionId } = request.data;
  await requireLecturer(courseId, uid);
  const [session, secret] = await Promise.all([sessionRef(courseId, sessionId).get(), secretRef(courseId, sessionId).get()]);
  if (!session.exists || !attendanceOpenNow(session.data(), Date.now())) throw new HttpsError("failed-precondition", "Attendance is not open.");
  const period = session.data().codePeriodSec;
  const now = Date.now();
  return { code: currentCode(secret.data().secret, now, period), msLeft: msLeft(now, period), periodSec: period };
});

/** A student sends the code they typed. The check happens here, on the server. */
export const confirmAttendance = onCall({ minInstances: SETTINGS.warmInstances }, async (request) => {
  const uid = need(request);
  const { courseId, sessionId, code, location } = request.data;
  const attRef = db.doc(`courses/${courseId}/sessions/${sessionId}/attendance/${uid}`);

  return db.runTransaction(async (tx) => {
    const [member, session, secret, att] = await Promise.all([
      tx.get(db.doc(`courses/${courseId}/members/${uid}`)),
      tx.get(sessionRef(courseId, sessionId)),
      tx.get(secretRef(courseId, sessionId)),
      tx.get(attRef),
    ]);
    if (!member.exists) throw new HttpsError("permission-denied", "Join the course first.");
    if (!session.exists || !attendanceOpenNow(session.data(), Date.now(), SETTINGS.pingGraceMs)) throw new HttpsError("failed-precondition", "Attendance is closed.");
    const prev = att.exists ? att.data() : {};
    // Verified or approved by the lecturer: nothing more to do. Otherwise the student may retry (for example after enabling location).
    if (prev.codeOk && (prev.status === "VERIFIED" || prev.overridden)) return { ok: true, already: true, status: prev.status };

    const attempts = prev.attempts ?? 0;
    if (attempts >= SETTINGS.maxWrongAttempts) return { ok: false, locked: true };

    const codeNeeded = session.data().requireCode !== false;     // the lecturer can turn the code off in settings
    if (codeNeeded && !acceptsCode(secret.data().secret, code, Date.now(), session.data().codePeriodSec, SETTINGS.graceSlices)) {
      tx.set(attRef, { uid, codeOk: prev.codeOk ?? false, attempts: attempts + 1 }, { merge: true });
      return { ok: false, remaining: SETTINGS.maxWrongAttempts - attempts - 1 };
    }

    const point = cleanPoint(location);
    const d = decideStatus(point, secret.data().lecturerLocation, session.data().maxDistanceM ?? SETTINGS.maxDistanceM);
    tx.set(attRef, {
      uid, name: member.data().name, email: member.data().email, codeOk: true,
      status: d.status, distanceM: d.distanceM, accuracyM: point?.accuracy ?? null, note: d.note,
      confirmedAt: prev.confirmedAt ?? FieldValue.serverTimestamp(), attempts,
    }, { merge: true });
    return { ok: true, status: d.status, distanceM: d.distanceM };
  });
});

/** The lecturer approves or rejects a student by hand. The record keeps a note that it was a manual decision. */
export const overrideStatus = onCall(async (request) => {
  const uid = need(request);
  const { courseId, sessionId, studentId, status } = request.data;
  await requireLecturer(courseId, uid);
  if (!["VERIFIED", "REJECTED"].includes(status)) throw new HttpsError("invalid-argument", "Bad status.");
  const ref = db.doc(`courses/${courseId}/sessions/${sessionId}/attendance/${studentId}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "No record for this student.");
  await ref.update({ status, overridden: true, note: "set by the lecturer", overriddenAt: FieldValue.serverTimestamp() });
  return { ok: true };
});

/** Every minute: send the check-in to lectures whose time has come, and pick the time of the next one. */
export const pingScheduler = onSchedule({ schedule: "every 1 minutes", maxInstances: 1 }, async () => {
  const due = await db.collection("activeLectures").where("nextPingAt", "<=", Timestamp.now()).get();
  for (const d of due.docs) {
    const { courseId, sessionId } = d.data();
    const sref = sessionRef(courseId, sessionId);
    const snap = await sref.get();
    if (!snap.exists || snap.data().status !== "open") { await d.ref.delete(); continue; }   // lecture ended
    const s = snap.data();
    const now = Date.now();
    const number = (s.pingCount ?? 0) + 1;
    const next = Timestamp.fromMillis(now + pingDelayMs(s.pingIntervalMin));
    const batch = db.batch();
    batch.set(sref.collection("pings").doc(), {
      number, createdAt: Timestamp.fromMillis(now), expiresAt: Timestamp.fromMillis(now + s.pingWindowSec * 1000),
    });
    batch.update(sref, { pingCount: number, nextPingAt: next });
    batch.update(d.ref, { nextPingAt: next });
    await batch.commit();
  }
});

/** A student answers a check-in. Location only, no code. The answer must come in time. */
export const answerPing = onCall(async (request) => {
  const uid = need(request);
  const { courseId, sessionId, pingId, location } = request.data;
  const sref = sessionRef(courseId, sessionId);
  const [member, session, secret, ping, att, old] = await Promise.all([
    db.doc(`courses/${courseId}/members/${uid}`).get(), sref.get(), secretRef(courseId, sessionId).get(),
    sref.collection("pings").doc(pingId).get(), sref.collection("attendance").doc(uid).get(),
    sref.collection("pingAnswers").doc(`${pingId}_${uid}`).get(),
  ]);
  if (!member.exists) throw new HttpsError("permission-denied", "Join the course first.");
  if (!session.exists || session.data().status !== "open" || !ping.exists) throw new HttpsError("failed-precondition", "This check-in is over.");
  if (!att.exists || !att.data().codeOk) throw new HttpsError("failed-precondition", "Confirm attendance first.");
  if (!answerInTime(ping.data().expiresAt.toMillis(), Date.now(), SETTINGS.pingGraceMs)) return { ok: false, expired: true };
  if (old.exists && old.data().status === "VERIFIED") return { ok: true, already: true, status: "VERIFIED" };

  const d = decideStatus(cleanPoint(location), secret.data().lecturerLocation, session.data().maxDistanceM ?? SETTINGS.maxDistanceM);
  await old.ref.set({
    pingId, uid, name: member.data().name, status: d.status, distanceM: d.distanceM, note: d.note,
    answeredAt: FieldValue.serverTimestamp(),
  });
  return { ok: true, status: d.status, distanceM: d.distanceM };
});

/** A student likes or un-likes a comment. Done on the server so that the counter cannot be forged. */
export const likeComment = onCall(async (request) => {
  const uid = need(request);
  const { courseId, sessionId, commentId } = request.data;
  const sref = sessionRef(courseId, sessionId);
  const commentRef = sref.collection("comments").doc(commentId);
  const likeRef = sref.collection("commentLikes").doc(`${commentId}_${uid}`);
  return db.runTransaction(async (tx) => {
    const [member, comment, like] = await Promise.all([
      tx.get(db.doc(`courses/${courseId}/members/${uid}`)), tx.get(commentRef), tx.get(likeRef),
    ]);
    if (!member.exists) throw new HttpsError("permission-denied", "Join the course first.");
    if (!comment.exists) throw new HttpsError("not-found", "The comment was removed.");
    if (like.exists) { tx.delete(likeRef); tx.update(commentRef, { likeCount: FieldValue.increment(-1) }); return { liked: false }; }
    tx.set(likeRef, { commentId, uid });
    tx.update(commentRef, { likeCount: FieldValue.increment(1) });
    return { liked: true };
  });
});

// ---------- Polls ----------
const pollRef = (cid, sid, pid) => db.doc(`courses/${cid}/sessions/${sid}/polls/${pid}`);

/** The lecturer launches a poll. Only one poll can be active in a session at a time. */
export const createPoll = onCall(async (request) => {
  const uid = need(request);
  const { courseId, sessionId, question, options } = request.data;
  await requireLecturer(courseId, uid);
  const session = await sessionRef(courseId, sessionId).get();
  if (!session.exists || session.data().status !== "open") throw new HttpsError("failed-precondition", "The lecture is not running.");
  const poll = validatePoll({ question, options });
  if (!poll.ok) throw new HttpsError("invalid-argument", poll.error);

  const active = await sessionRef(courseId, sessionId).collection("polls").where("status", "==", "active").limit(1).get();
  if (!active.empty) throw new HttpsError("failed-precondition", "Close the active poll first.");

  const ref = sessionRef(courseId, sessionId).collection("polls").doc();
  const counts = Object.fromEntries(poll.options.map((o) => [o.id, 0]));
  const batch = db.batch();
  batch.set(ref, { question: poll.question, options: poll.options, status: "active", createdAt: FieldValue.serverTimestamp() });
  batch.set(sessionRef(courseId, sessionId).collection("pollResults").doc(ref.id), { counts, total: 0 });
  await batch.commit();
  return { pollId: ref.id };
});

/** A student votes. One vote per student per poll, checked here in a transaction. */
export const votePoll = onCall(async (request) => {
  const uid = need(request);
  const { courseId, sessionId, pollId, optionId } = request.data;
  const sref = sessionRef(courseId, sessionId);
  const voteRef = sref.collection("pollVotes").doc(`${pollId}_${uid}`);
  const resultRef = sref.collection("pollResults").doc(pollId);
  return db.runTransaction(async (tx) => {
    const [member, poll, vote, session] = await Promise.all([
      tx.get(db.doc(`courses/${courseId}/members/${uid}`)), tx.get(pollRef(courseId, sessionId, pollId)), tx.get(voteRef), tx.get(sref),
    ]);
    if (!member.exists) throw new HttpsError("permission-denied", "Join the course first.");
    if (!poll.exists || poll.data().status !== "active" || session.data().status !== "open") throw new HttpsError("failed-precondition", "This poll is closed.");
    if (!poll.data().options.some((o) => o.id === optionId)) throw new HttpsError("invalid-argument", "Unknown answer.");
    if (vote.exists) return { ok: true, already: true };
    tx.set(voteRef, { pollId, uid, optionId });                       // read by the server only, never shown to anyone else
    tx.update(resultRef, { [`counts.${optionId}`]: FieldValue.increment(1), total: FieldValue.increment(1) });
    return { ok: true };
  });
});

/** The lecturer closes the poll. From then on students can see the results. */
export const closePoll = onCall(async (request) => {
  const uid = need(request);
  const { courseId, sessionId, pollId } = request.data;
  await requireLecturer(courseId, uid);
  const ref = pollRef(courseId, sessionId, pollId);
  const poll = await ref.get();
  if (!poll.exists) throw new HttpsError("not-found", "Poll not found.");
  await ref.update({ status: "closed", closedAt: FieldValue.serverTimestamp() });
  return { ok: true };
});

// ---------- AI ----------
const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");

/** Counts AI requests per day for the whole project and refuses above the cap. */
const aiUsage = {
  async take() {
    const ref = db.doc(`usage/ai-${new Date().toISOString().slice(0, 10)}`);
    await db.runTransaction(async (tx) => {
      const n = (await tx.get(ref)).data()?.count ?? 0;
      if (n >= SETTINGS.aiDailyLimit) throw new AIError("limit", "daily cap");
      tx.set(ref, { count: n + 1 });
    });
  },
};

const makeGateway = () => new AIGateway({
  provider: new GeminiProvider({ apiKey: GEMINI_API_KEY.value(), timeoutMs: SETTINGS.aiTimeoutMs }),
  models: SETTINGS.aiModels, usage: aiUsage,
});

/**
 * The lecturer gives a transcript (text), a recording uploaded to storage, or a link (YouTube, or a public audio/video file).
 * The job document is created first, so the screen shows its progress, then the work runs.
 * The browser does not need to wait for it: it watches the job document.
 */
export const createSummaryJob = onCall({ secrets: [GEMINI_API_KEY], timeoutSeconds: 540, memory: "2GiB" }, async (request) => {
  const uid = need(request);
  const { courseId, title, text, language, storagePath, mimeType, link } = request.data;
  await requireLecturer(courseId, uid);
  const body = String(text ?? "").trim();
  const source = storagePath ? "recording" : link ? "link" : "text";
  if (source === "text") {
    if (body.length < 50) throw new HttpsError("invalid-argument", "The text is too short to summarize.");
    if (body.length > MAX_TRANSCRIPT_CHARS) throw new HttpsError("invalid-argument", "The text is too long.");
  }
  if (source === "recording" && !String(storagePath).startsWith(`uploads/${courseId}/${uid}/`)) throw new HttpsError("permission-denied", "This file does not belong to you.");
  const kind = source === "link" ? classifyLink(link) : null;
  if (kind && kind.kind === "invalid") throw new HttpsError("invalid-argument", "This is not a valid web link.");

  const jobRef = db.collection(`courses/${courseId}/summaryJobs`).doc();
  await jobRef.set({
    title: String(title || "Lecture summary").slice(0, 120), status: "waiting", progress: "Waiting", source, sourceChars: body.length,
    createdAt: FieldValue.serverTimestamp(),
  });

  const files = new GeminiFiles({ apiKey: GEMINI_API_KEY.value() });
  const maxBytes = SETTINGS.maxMediaMB * 1024 * 1024;
  const cleanups = [];
  let prepareMedia;
  if (source === "recording") {
    const file = getStorage().bucket().file(storagePath);
    cleanups.push(() => file.delete({ ignoreNotFound: true }));            // the recording is kept only while it is processed
    prepareMedia = async () => {
      const [buffer] = await file.download();
      const up = await files.upload(buffer, mimeType || guessMime(storagePath), "lecture");
      cleanups.push(() => files.remove(up.name));
      return { fileUri: up.uri, mimeType: up.mimeType };
    };
  } else if (source === "link" && kind.kind === "youtube") {
    prepareMedia = async () => ({ fileUri: kind.url });
  } else if (source === "link") {
    prepareMedia = async () => {
      const { buffer, mimeType: type } = await downloadMedia(kind.url, { maxBytes });
      const up = await files.upload(buffer, type, "lecture");
      cleanups.push(() => files.remove(up.name));
      return { fileUri: up.uri, mimeType: up.mimeType };
    };
  }
  await new SummaryJob(jobRef, {
    gateway: makeGateway(), text: source === "text" ? body : null, language: language || "same", prepareMedia,
    cleanup: async () => { for (const c of cleanups) await c(); },
  }).execute();
  return { jobId: jobRef.id };
});

// ---- Homework review ----

/** The lecturer gives the assignment, the criteria and a list of repositories. Only creates the documents; runReviews does the work. */
export const createReviewBatch = onCall(async (request) => {
  const uid = need(request);
  const { courseId, title, assignment, criteria, repos, language } = request.data;
  await requireLecturer(courseId, uid);
  const list = parseRepoList(repos, SETTINGS.maxReposPerBatch);
  if (!list.items.length) throw new HttpsError("invalid-argument", "No GitHub repository links were found.");
  const batchRef = db.collection(`courses/${courseId}/reviewBatches`).doc();
  const writes = db.batch();
  writes.set(batchRef, {
    title: String(title || "Homework review").slice(0, 120), assignment: String(assignment ?? "").slice(0, 8000),
    criteria: parseCriteria(criteria), language: language || "same", status: "waiting",
    progress: { total: list.items.length, done: 0, failed: 0 }, skipped: list.skipped.slice(0, 20), tooMany: list.tooMany,
    createdAt: FieldValue.serverTimestamp(),
  });
  for (const it of list.items) {
    writes.set(db.collection(`courses/${courseId}/reviews`).doc(), {
      batchId: batchRef.id, studentEmail: it.email, repoUrl: it.url, owner: it.owner, repo: it.repo, status: "waiting", createdAt: FieldValue.serverTimestamp(),
    });
  }
  await writes.commit();
  return { batchId: batchRef.id, total: list.items.length };
});

/** Takes one waiting review for this run. Two runs can never take the same one. */
const claimReview = (ref) => db.runTransaction(async (tx) => {
  const snap = await tx.get(ref);
  if (snap.data()?.status !== "waiting") return false;
  tx.update(ref, { status: "running", startedAt: FieldValue.serverTimestamp() });
  return true;
});

async function finishBatch(courseId, batchId, batch, gateway) {
  const col = db.collection(`courses/${courseId}/reviews`);
  const done = (await col.where("batchId", "==", batchId).where("status", "==", "done").get()).docs;
  const totals = done.map((d) => d.data().result?.total);
  const stats = classStats(totals);
  const writes = db.batch();
  done.forEach((d) => writes.update(d.ref, { anon: anonComparison(d.data().result?.total, totals) }));
  await writes.commit();
  let comparison = null;
  if (done.length >= 2) {
    try { comparison = (await gateway.generate(buildComparisonPrompt(done.map((d) => d.data().result), { language: batch.language }), { parse: parseComparison })).result; }
    catch { comparison = null; }                      // the class comparison is a bonus; it never blocks the reviews
  }
  await db.doc(`courses/${courseId}/reviewBatches/${batchId}`).update({ status: "done", stats, comparison, finishedAt: FieldValue.serverTimestamp() });
}

/** Works through the waiting reviews of a batch for a limited time. The screen calls it again while `remaining` is above zero. */
export const runReviews = onCall({ secrets: [GEMINI_API_KEY], timeoutSeconds: 540, memory: "1GiB" }, async (request) => {
  const uid = need(request);
  const { courseId, batchId } = request.data;
  await requireLecturer(courseId, uid);
  const batchRef = db.doc(`courses/${courseId}/reviewBatches/${batchId}`);
  const batchSnap = await batchRef.get();
  if (!batchSnap.exists) throw new HttpsError("not-found", "Batch not found.");
  const batch = batchSnap.data();
  if (batch.status === "done") return { remaining: 0, status: "done" };

  const col = db.collection(`courses/${courseId}/reviews`);
  const gateway = makeGateway();
  const stale = Timestamp.fromMillis(Date.now() - SETTINGS.reviewStaleMin * 60_000);
  for (const d of (await col.where("batchId", "==", batchId).where("status", "==", "running").get()).docs) {
    if (!d.data().startedAt || d.data().startedAt < stale) await d.ref.update({ status: "waiting" });
  }
  await batchRef.update({ status: "running" });

  const queue = (await col.where("batchId", "==", batchId).where("status", "==", "waiting").get()).docs.map((d) => d.ref);
  const deadline = Date.now() + SETTINGS.reviewRunSeconds * 1000;
  const worker = async () => {
    while (queue.length && Date.now() < deadline) {
      const ref = queue.shift();
      if (!(await claimReview(ref))) continue;
      const r = (await ref.get()).data();
      await new ReviewJob(ref, {
        gateway, fetchRepo: (args) => fetchRepoFiles(args), owner: r.owner, repo: r.repo, assignment: batch.assignment,
        criteria: batch.criteria, budgetChars: SETTINGS.reviewBudgetChars, language: batch.language,
      }).execute();
    }
  };
  await Promise.all(Array.from({ length: SETTINGS.reviewConcurrency }, worker));

  const all = (await col.where("batchId", "==", batchId).get()).docs.map((d) => d.data().status);
  const count = (s) => all.filter((x) => x === s).length;
  const remaining = count("waiting") + count("running");
  await batchRef.update({ progress: { total: all.length, done: count("done"), failed: count("failed") } });
  if (remaining === 0) { await finishBatch(courseId, batchId, batch, gateway); return { remaining: 0, status: "done" }; }
  return { remaining, status: "running" };
});

/** Deletes a course with everything inside it (lectures, attendance, comments, polls, reviews, class list) and removes it from its students. */
export const deleteCourse = onCall({ timeoutSeconds: 300 }, async (request) => {
  const uid = need(request);
  const { courseId } = request.data;
  await requireLecturer(courseId, uid);
  try {
  const members = await db.collection(`courses/${courseId}/members`).get();
  for (let i = 0; i < members.docs.length; i += 400) {
    const batch = db.batch();
    members.docs.slice(i, i + 400).forEach((m) => batch.delete(db.doc(`users/${m.id}/memberships/${courseId}`)));
    await batch.commit();
  }
  const active = await db.collection("activeLectures").where("courseId", "==", courseId).get();
  await Promise.all(active.docs.map((d) => d.ref.delete()));
  await db.recursiveDelete(courseRef(courseId));
  return { ok: true };
  } catch (e) {
    logger.error("deleteCourse failed", { courseId, message: e?.message, code: e?.code });
    throw new HttpsError("internal", `The course could not be deleted (${e?.message ?? "unknown error"}). Try again.`);
  }
});

/** Starts the course again from zero: deletes the lectures and everything in them, the summaries and the homework reviews. Optionally the students too. */
export const resetCourse = onCall({ timeoutSeconds: 300 }, async (request) => {
  const uid = need(request);
  const { courseId, removeStudents } = request.data;
  await requireLecturer(courseId, uid);
  try {
    const parts = ["sessions", "summaryJobs", "reviewBatches", "reviews"];
    if (removeStudents === true) parts.push("roster");
    for (const name of parts) await db.recursiveDelete(db.collection(`courses/${courseId}/${name}`));
    const active = await db.collection("activeLectures").where("courseId", "==", courseId).get();
    await Promise.all(active.docs.map((d) => d.ref.delete()));
    if (removeStudents === true) {
      const members = await db.collection(`courses/${courseId}/members`).get();
      for (let i = 0; i < members.docs.length; i += 200) {
        const batch = db.batch();
        members.docs.slice(i, i + 200).forEach((m) => { batch.delete(db.doc(`users/${m.id}/memberships/${courseId}`)); batch.delete(m.ref); });
        await batch.commit();
      }
    }
    return { ok: true };
  } catch (e) {
    logger.error("resetCourse failed", { courseId, message: e?.message, code: e?.code });
    throw new HttpsError("internal", `The course could not be reset (${e?.message ?? "unknown error"}). Try again.`);
  }
});
