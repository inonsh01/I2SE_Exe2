import QRCode from "qrcode";
import { esc, page, stopWatching, watchers, timeOf, showError, badge } from "./ui.js";
import { createCourse, getLecturerCourses, watchMembers, joinLink } from "./courses.js";
import { closeSession, closeAttendance, watchOpenSession } from "./sessions.js";
import { startLecture, openAttendance, getCode, overrideStatus, watchAttendance, getLastSession, watchPings, watchPingAnswers } from "./attendance.js";
import { getLocation } from "./location.js";
import { mountLecturerComments } from "./comments.js";
import { showSummaries } from "./summaryView.js";
import { mountLecturerPolls, closeActivePoll, showPollHistory } from "./pollsView.js";
import { getPrefs, savePrefs, PREF_LIMITS } from "./prefs.js";
import { buildRows, toCsv, downloadCsv } from "./exportCsv.js";

let user, switchRole, courseMembers = [];
let livePing = { pings: [], answers: [] };   // check-ins of the running lecture, for the export

export function lecturerHome(u, onSwitchRole) {
  user = u; switchRole = onSwitchRole;
  return showCourses();
}

// ---------- Home: the list of courses ----------
async function showCourses() {
  stopWatching();
  page(`<h1>Your courses</h1>
    <p class="sub">Choose a course, or create a new one.</p>
    <div id="courses" class="grid"><p class="muted">Loading...</p></div>
    <div id="newcourse" class="stack"></div>`, user, "lecturer", "courses");
  try {
    const courses = await getLecturerCourses(user.uid);
    const grid = document.getElementById("courses");
    grid.innerHTML = courses.map((c) => `
      <div class="card role" data-id="${esc(c.id)}"><div class="icon">📚</div><h3>${esc(c.name)}</h3><p>Open course</p></div>`).join("")
      + `<div class="card role dashed" id="add"><div class="icon">＋</div><h3>New course</h3></div>`;
    grid.onclick = (e) => {
      const card = e.target.closest("[data-id]");
      if (card) showCourse(courses.find((c) => c.id === card.dataset.id));
    };
    document.getElementById("add").onclick = newCourseForm;
    if (!courses.length) newCourseForm();
  } catch (e) { showError(e); }
}

function newCourseForm() {
  const box = document.getElementById("newcourse");
  box.innerHTML = `<div class="card"><h3>New course</h3>
    <label class="field">Course name<input id="cname" value="Introduction to Software Engineering"></label>
    <div class="actions"><button id="create" class="primary">Create course</button> <button id="cancel">Cancel</button></div></div>`;
  document.getElementById("cname").focus();
  document.getElementById("cancel").onclick = () => { box.innerHTML = ""; };
  document.getElementById("create").onclick = async (e) => {
    const name = document.getElementById("cname").value.trim();
    if (!name) return;
    e.target.disabled = true;
    try { await createCourse(user, name); showCourses(); } catch (err) { showError(err); }
  };
}

// ---------- A course: link, QR, start a lecture ----------
function showQr(course, link) {
  const el = document.createElement("div");
  el.id = "qrfull";
  el.className = "overlay qr";
  el.innerHTML = `<div><h1>${esc(course.name)}</h1><canvas id="bigqr"></canvas><p>Scan to join the course</p><p class="muted">${esc(link)}</p></div>`;
  document.body.appendChild(el);
  const size = Math.floor(Math.min(innerWidth, innerHeight) * 0.65);
  QRCode.toCanvas(document.getElementById("bigqr"), link, { width: size, margin: 1 });
  const close = () => { el.remove(); removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  addEventListener("keydown", onKey);
  el.onclick = close;
}

function showCourse(course) {
  stopWatching();
  const link = joinLink(course.id);
  page(`<button id="back" class="link">← Courses</button>
    <h1>${esc(course.name)}</h1>
    <p class="sub">Students joined: <strong id="count">0</strong></p>
    <div class="actions" style="margin:0 0 1.4rem"><button id="copy">🔗 Copy link</button><button id="qrbtn">▦ Show QR on full screen</button><button id="hist">📊 Poll history</button><button id="sums">📝 AI summaries</button></div>
    <div class="card" id="lecture"><p class="muted">Loading...</p></div>
    <div class="card" id="last" hidden></div>`, user, "lecturer");
  document.getElementById("back").onclick = showCourses;
  document.getElementById("qrbtn").onclick = () => showQr(course, link);
  document.getElementById("hist").onclick = () => showPollHistory(user, course, () => showCourse(course));
  document.getElementById("sums").onclick = () => showSummaries(user, course, () => showCourse(course));
  document.getElementById("copy").onclick = async (e) => {
    await navigator.clipboard.writeText(link);
    e.target.textContent = "✔ Copied";
    setTimeout(() => { e.target.textContent = "🔗 Copy link"; }, 1500);
  };
  watchers.push(watchMembers(course.id, (m) => {
    courseMembers = m;
    const el = document.getElementById("count"); if (el) el.textContent = m.length;
  }));

  const today = new Date().toLocaleDateString("en-GB");
  watchers.push(watchOpenSession(course.id, (session) => {
    const box = document.getElementById("lecture");
    if (!box) return;
    if (session) return showLecture(course, session.id);   // a lecture is running: go straight to it
    box.innerHTML = `<h3>Start a lecture</h3>
      <label class="field">Lecture name<input id="ltitle" value="${esc(course.name)} - ${today}"></label>
      <label class="check"><input type="checkbox" id="sendatt" checked><span>Send the attendance alert when the lecture starts</span></label>
      <p class="hint">You can also send the alert later, from inside the lecture.</p>
      <div class="actions"><button id="startlec" class="primary">Start lecture</button></div>`;
    document.getElementById("startlec").onclick = async (e) => {
      const send = document.getElementById("sendatt").checked;
      const title = document.getElementById("ltitle").value.trim();
      e.target.disabled = true;
      try {
        let location = null;
        if (send) { e.target.textContent = "Getting your location..."; location = await getLocation(); }
        e.target.textContent = "Starting...";
        const r = await startLecture({ courseId: course.id, title, location, sendAttendance: send });
        showLecture(course, r.sessionId);
      } catch (err) { showError(err); }
    };
  }, showError));

  getLastSession(course.id).then((last) => {
    const el = document.getElementById("last");
    if (!el || !last || last.session.status === "open") return;
    el.hidden = false;
    el.innerHTML = `<h3>Last lecture</h3><p>${esc(last.session.title)}, ${last.session.openedAt?.toDate?.().toLocaleDateString("en-GB") ?? ""}: ${last.records.length} confirmed.</p>
      <div class="actions"><button id="exportlast">Export attendance (CSV)</button></div>`;
    document.getElementById("exportlast").onclick = () => exportFile(last.session, last.records, last.ping);
  }).catch(() => {});
}

const exportName = (session) => `attendance-${(session.openedAt?.toDate?.() ?? new Date()).toISOString().slice(0, 10)}.csv`;
const exportFile = (session, records, ping) => downloadCsv(exportName(session), toCsv(buildRows(records, courseMembers), ping));

// ---------- A running lecture ----------

function showLecture(course, sessionId) {
  stopWatching();
  const link = joinLink(course.id);
  page(`<button id="back" class="link">← Courses</button>
    <h1 id="ltitle">Lecture</h1>
    <p class="sub" id="lsub"></p>
    <div class="actions" style="margin:0 0 1.4rem"><button id="copy">🔗 Copy join link</button><button id="qrbtn">▦ Show QR on full screen</button></div>
    <div class="card" id="att"></div>
    <div class="card" id="pingcard" hidden></div>
    <div class="card" id="polls"></div>
    <div class="card" id="comments"></div>
    <div class="card"><h3>📝 AI lecture summary</h3><p>After the lecture, give the transcript and get a structured summary.</p>
      <div class="actions"><button id="sumbtn">Open AI summary</button></div></div>
    <div class="actions" style="margin-top:2rem"><button id="end" class="danger">End lecture</button></div>`, user, "lecturer", "courses");
  document.getElementById("back").onclick = showCourses;
  document.getElementById("sumbtn").onclick = () => showSummaries(user, course, () => showLecture(course, sessionId));
  document.getElementById("qrbtn").onclick = () => showQr(course, link);
  document.getElementById("copy").onclick = async (e) => {
    await navigator.clipboard.writeText(link);
    e.target.textContent = "✔ Copied";
    setTimeout(() => { e.target.textContent = "🔗 Copy join link"; }, 1500);
  };
  watchers.push(watchMembers(course.id, (m) => { courseMembers = m; }));
  watchers.push(mountLecturerPolls(document.getElementById("polls"), course, sessionId));
  watchers.push(mountLecturerComments(document.getElementById("comments"), course, sessionId));

  const end = document.getElementById("end");
  end.onclick = async () => {
    if (!end.dataset.sure) {              // two steps, so a stray tap does not end the lecture
      end.dataset.sure = "1"; end.textContent = "Tap again to end the lecture";
      setTimeout(() => { delete end.dataset.sure; end.textContent = "End lecture"; }, 3000);
      return;
    }
    end.disabled = true;
    try { await closeActivePoll(); await closeSession(course.id, sessionId); } catch (e) { showError(e); }
  };

  let cleanup = () => {};
  watchers.push(() => cleanup());
  watchers.push(watchOpenSession(course.id, (session) => {
    cleanup(); cleanup = () => {};
    if (!session || session.id !== sessionId) return showCourse(course);   // the lecture ended
    document.getElementById("ltitle").textContent = session.title;
    document.getElementById("lsub").textContent = `Started at ${timeOf(session.openedAt)}`;
    let stopPing = () => {};
    attendanceCard(document.getElementById("att"), course, session, (f) => { cleanup = () => { f(); stopPing(); }; });
    stopPing = pingCard(document.getElementById("pingcard"), course, session);
  }, showError));
}

/** Shows the automatic check-ins ("maniac mode") of the running lecture. Returns a stop function. */
function pingCard(box, course, session) {
  livePing = { pings: [], answers: [] };
  if (!session.pingScheduled) { box.hidden = true; return () => {}; }
  box.hidden = false;
  let pings = [], answers = [], confirmed = 0;
  const render = () => {
    const last3 = pings.slice(-3).reverse();
    box.innerHTML = `<h3>🔁 Check-ins</h3>
      <p>${pings.length} sent. Every ${session.pingIntervalMin} minute${session.pingIntervalMin === 1 ? "" : "s"}${session.pingIntervalMin === 1 ? " (developer mode)" : ""}. Next one at <strong>${timeOf(session.nextPingAt)}</strong>.</p>
      ${last3.length ? `<table>${last3.map((p) => {
        const got = answers.filter((a) => a.pingId === p.id);
        const ok = got.filter((a) => a.status === "VERIFIED").length;
        return `<tr><td>Check-in ${p.number}</td><td class="muted">${timeOf(p.createdAt)}</td>
          <td>${got.length} of ${confirmed} answered</td><td class="muted">${ok} verified</td></tr>`;
      }).join("")}</table>` : '<p class="hint">Students who confirmed attendance get a short "are you still here?" prompt. They answer with location only.</p>'}`;
  };
  const stops = [
    watchPings(course.id, session.id, (list) => { pings = list; livePing.pings = list; render(); }),
    watchPingAnswers(course.id, session.id, (list) => { answers = list; livePing.answers = list; render(); }),
    watchAttendance(course.id, session.id, (list) => { confirmed = list.length; render(); }),
  ];
  render();
  return () => stops.forEach((f) => f());
}

function attendanceCard(box, course, session, setCleanup) {
  const open = !!session.attendanceOpen;
  const needCode = session.requireCode !== false;
  box.innerHTML = `<h3>✅ Attendance</h3>
    ${open ? (needCode
      ? `<p>Alert sent. Show this code to the class.</p>
         <div id="code" class="bigcode">------</div><div class="bar"><div id="bar"></div></div>`
      : `<p>Alert sent. Students confirm with one tap, no code. Location is still checked.</p>`)
    : `<p>Students of the course get a prompt on their screen. Your location is used to check that they are in the room.</p>
      <div class="actions"><button id="alert" class="primary">🔔 Send attendance alert</button></div>`}
    <p id="summary" class="hint" style="margin-top:1rem"></p>
    <div id="list"></div>
    <div class="actions"><button id="export">Export CSV</button>${open ? '<button id="closeatt">Close attendance</button>' : ""}</div>`;

  let records = [], timer = null;
  if (!open) {
    document.getElementById("alert").onclick = async (e) => {
      e.target.disabled = true; e.target.textContent = "Getting your location...";
      try {
        const location = await getLocation();
        e.target.textContent = "Sending...";
        await openAttendance({ courseId: course.id, sessionId: session.id, location });
      } catch (err) { showError(err); }
    };
  } else {
    document.getElementById("closeatt").onclick = (e) => { e.target.disabled = true; closeAttendance(course.id, session.id).catch(showError); };
  }
  if (open && needCode) {
    // The bar starts full at the moment a new code starts, and empties exactly when the code changes.
    const animateBar = (ms, total) => {
      const bar = document.getElementById("bar"); if (!bar) return;
      bar.style.transition = "none";
      bar.style.width = `${(ms / total) * 100}%`;
      void bar.offsetWidth;                               // apply the start width before the animation
      bar.style.transition = `width ${ms}ms linear`;
      bar.style.width = "0%";
    };
    const refresh = async () => {
      const el = document.getElementById("code"); if (!el) return;
      try {
        const r = await getCode({ courseId: course.id, sessionId: session.id });
        el.textContent = r.code;
        animateBar(r.msLeft, r.periodSec * 1000);
        timer = setTimeout(refresh, r.msLeft + 150);
      } catch { el.textContent = "error"; timer = setTimeout(refresh, 3000); }
    };
    refresh();
  }

  const stopList = watchAttendance(course.id, session.id, (list) => {
    records = list;
    const count = (st) => list.filter((r) => r.status === st).length;
    document.getElementById("summary").innerHTML = `Confirmed students: <strong>${list.length}</strong>
      (verified ${count("VERIFIED")}, unverified ${count("UNVERIFIED_LOCATION")}, rejected ${count("REJECTED")})`;
    document.getElementById("list").innerHTML = list.length ? `<table>${list.map((r) => `
      <tr><td>${esc(r.name || r.email)}</td><td>${badge(r.status)}${r.overridden ? ' <span class="muted">manual</span>' : ""}</td>
        <td class="muted">${r.distanceM != null ? r.distanceM + " m" : ""}</td>
        <td><button data-uid="${esc(r.uid)}" data-st="VERIFIED" title="Approve">✔</button>
            <button data-uid="${esc(r.uid)}" data-st="REJECTED" title="Reject">✖</button></td></tr>`).join("")}</table>` : "";
  });
  document.getElementById("list").onclick = (e) => {
    const b = e.target.closest("button[data-uid]"); if (!b) return;
    b.disabled = true;
    overrideStatus({ courseId: course.id, sessionId: session.id, studentId: b.dataset.uid, status: b.dataset.st }).catch(showError);
  };
  document.getElementById("export").onclick = () => exportFile(session, records, livePing);
  setCleanup(() => { clearTimeout(timer); stopList(); });
}

// ---------- Settings ----------
/** A small "?" that shows an explanation on hover, on keyboard focus, or on tap. */
const help = (text) => `<span class="help" tabindex="0" data-tip="${esc(text)}">?</span>`;

export async function showSettings(u) {
  user = u ?? user;
  stopWatching();
  page(`<h1>Settings</h1><p class="sub">These settings apply from the next lecture or alert you send.</p><div class="card"><p class="muted">Loading...</p></div>`, user, "lecturer", "settings");
  try {
    const p = await getPrefs(user.uid);
    const [pMin, pMax] = PREF_LIMITS.codePeriodSec, [dMin, dMax] = PREF_LIMITS.maxDistanceM;
    document.querySelector("main .card").innerHTML = `
      <h3>Attendance</h3>
      <label class="check"><input type="checkbox" id="reqcode" ${p.requireCode ? "checked" : ""}><span>Require the 6-digit code ${help("When this is off, you only send the alert and students confirm with one tap. The location check still works. This is easier, but weaker: a student who does not share location is only marked as unverified.")}</span></label>
      <label class="field" style="margin-top:1.4rem">Code changes every (seconds, ${pMin} to ${pMax})
        <input type="number" id="period" min="${pMin}" max="${pMax}" value="${p.codePeriodSec}"></label>
      <label class="field">Allowed distance from you (meters, ${dMin} to ${dMax})
        <input type="number" id="dist" min="${dMin}" max="${dMax}" value="${p.maxDistanceM}"></label>
      <h3 style="margin-top:2rem">Check-ins during the lecture</h3>
      <label class="check"><input type="checkbox" id="pingmode" ${p.pingMode ? "checked" : ""}><span>Maniac mode: check-in every 20 minutes ${help("After you send the attendance alert for the first time, the system sends a check-in to the students every 20 minutes by itself. Students who confirmed attendance see 'are you still here?' and answer with location only, no code. Students who do not answer are marked in the export.")}</span></label>
      <div class="nested" id="devbox" ${p.pingMode ? "" : "hidden"}>
        <label class="check"><input type="checkbox" id="devmode" ${p.devMode ? "checked" : ""}><span>For demo: check-in every minute ${help("Only for testing and demos. It replaces the 20 minutes with 1 minute, so a check-in shows up quickly. Turn it off for a real lecture.")}</span></label>
      </div>
      <div class="actions"><button id="save" class="primary">Save</button> <span id="saved" class="ok-text" style="align-self:center"></span></div>`;
    const pingBox = document.getElementById("pingmode"), devBox = document.getElementById("devmode");
    pingBox.onchange = () => { document.getElementById("devbox").hidden = !pingBox.checked; if (!pingBox.checked) devBox.checked = false; };
    document.getElementById("save").onclick = async (e) => {
      const clamp = (v, [lo, hi], d) => Number.isFinite(+v) && v !== "" ? Math.min(hi, Math.max(lo, Math.round(+v))) : d;
      const prefs = {
        requireCode: document.getElementById("reqcode").checked,
        codePeriodSec: clamp(document.getElementById("period").value, PREF_LIMITS.codePeriodSec, p.codePeriodSec),
        maxDistanceM: clamp(document.getElementById("dist").value, PREF_LIMITS.maxDistanceM, p.maxDistanceM),
        pingMode: document.getElementById("pingmode").checked,
        devMode: document.getElementById("devmode").checked,
      };
      e.target.disabled = true;
      try { await savePrefs(user.uid, prefs); document.getElementById("saved").textContent = "✔ Saved. Applies from the next alert."; }
      catch (err) { showError(err); return; }
      e.target.disabled = false;
    };
  } catch (e) { showError(e); }
}
