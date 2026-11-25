import {
  addDoc, collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, serverTimestamp, where,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "./firebase.js";
import { sortComments } from "./commentSort.js";
import { esc, timeOf, friendlyError } from "./ui.js";

export const MAX_COMMENT_LENGTH = 300;   // the security rules use the same limit

const commentsOf = (courseId, sessionId) => collection(db, "courses", courseId, "sessions", sessionId, "comments");
const likeCall = httpsCallable(functions, "likeComment");

/** Writes straight to the database, so it also works offline: it is sent when the connection returns. */
function postComment(user, courseId, sessionId, text, anonymous) {
  const base = { text, createdAt: serverTimestamp(), likeCount: 0, anonymous };
  return addDoc(commentsOf(courseId, sessionId), anonymous ? base : { ...base, authorId: user.uid, authorName: user.displayName ?? "" });
}

function watchComments(courseId, sessionId, cb) {
  return onSnapshot(query(commentsOf(courseId, sessionId), orderBy("createdAt", "desc"), limit(200)),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }), pending: d.metadata.hasPendingWrites }))));
}

const watchMyLikes = (courseId, sessionId, uid, cb) =>
  onSnapshot(query(collection(db, "courses", courseId, "sessions", sessionId, "commentLikes"), where("uid", "==", uid)),
    (snap) => cb(new Set(snap.docs.map((d) => d.data().commentId))));

export const watchLatestSession = (courseId, cb) =>
  onSnapshot(query(collection(db, "courses", courseId, "sessions"), orderBy("openedAt", "desc"), limit(1)),
    (snap) => cb(snap.docs[0] ? { id: snap.docs[0].id, ...snap.docs[0].data() } : null));

const authorOf = (c) => c.anonymous ? '<span class="muted">Anonymous</span>' : esc(c.authorName || "Student");

// ---------- Student: write comments and see the class feed ----------
export function mountStudentComments(box, user, course) {
  box.hidden = false;
  let stops = [], session = null;
  const stopAll = () => { stops.forEach((f) => f()); stops = []; };

  const show = (s) => {
    stopAll(); session = s;
    if (!s) { box.innerHTML = `<h3>💬 Comments</h3><p class="muted">Comments open when the lecturer starts a lecture.</p>`; return; }
    box.innerHTML = `<h3>💬 Comments</h3><p class="muted">${esc(s.title)}</p>
      <textarea id="ctext" maxlength="${MAX_COMMENT_LENGTH}" rows="2" placeholder="Write a comment or a question"></textarea>
      <label class="check"><input type="checkbox" id="canon"><span>Post anonymously</span></label>
      <div class="actions"><button id="csend" class="primary">Send</button></div>
      <div id="cfeed"></div>`;
    let comments = [], likes = new Set();
    const render = () => {
      document.getElementById("cfeed").innerHTML = comments.length ? comments.map((c) => `
        <div class="comment">
          <div>${esc(c.text)}</div>
          <div class="meta">${authorOf(c)} · ${timeOf(c.createdAt)}${c.pending ? " · sending..." : ""}
            <button class="like ${likes.has(c.id) ? "liked" : ""}" data-id="${esc(c.id)}">♥ ${c.likeCount || 0}</button></div>
        </div>`).join("") : '<p class="muted" style="margin-top:1rem">No comments yet.</p>';
    };
    document.getElementById("csend").onclick = () => {
      const input = document.getElementById("ctext"), text = input.value.trim();
      if (!text) return;
      const anonymous = document.getElementById("canon").checked;
      input.value = "";                                   // cleared at once; the comment shows as "sending..." until it is saved
      postComment(user, course.id, s.id, text, anonymous).catch((e) => alert(`The comment was not sent: ${friendlyError(e)}`));
    };
    document.getElementById("cfeed").onclick = (e) => {
      const b = e.target.closest("button.like"); if (!b) return;
      return likeCall({ courseId: course.id, sessionId: s.id, commentId: b.dataset.id }).catch(() => {});
    };
    stops = [
      watchComments(course.id, s.id, (list) => { comments = sortComments(list, "new"); render(); }),
      watchMyLikes(course.id, s.id, user.uid, (set) => { likes = set; render(); }),
    ];
  };
  const stopSession = watchLatestSession(course.id, (s) => { if (!session || !s || s.id !== session.id) show(s); });
  return () => { stopSession(); stopAll(); };
}

// ---------- Lecturer: live list, sort by likes, remove ----------
export function mountLecturerComments(box, course, sessionId) {
  let comments = [], mode = "new";
  box.innerHTML = `<h3>💬 Live comments</h3>
    <div class="actions" style="margin:0 0 .6rem"><select id="csort"><option value="new">Newest first</option><option value="likes">Most liked first</option></select></div>
    <div id="cfeed"><p class="muted">No comments yet.</p></div>`;
  const render = () => {
    const sorted = sortComments(comments, mode);
    document.getElementById("cfeed").innerHTML = sorted.length ? sorted.map((c) => `
      <div class="comment"><div>${esc(c.text)}</div>
        <div class="meta">${authorOf(c)} · ${timeOf(c.createdAt)} · ♥ ${c.likeCount || 0}
          <button class="like" data-del="${esc(c.id)}" title="Remove">✖</button></div></div>`).join("") : '<p class="muted">No comments yet.</p>';
  };
  document.getElementById("csort").onchange = (e) => { mode = e.target.value; render(); };
  document.getElementById("cfeed").onclick = (e) => {
    const id = e.target.closest("[data-del]")?.dataset.del;
    if (id) return deleteDoc(doc(db, "courses", course.id, "sessions", sessionId, "comments", id)).catch(() => {});
  };
  return watchComments(course.id, sessionId, (list) => { comments = list; render(); });
}
