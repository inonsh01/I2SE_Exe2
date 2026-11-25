import QRCode from "qrcode";
import { esc, page, stopWatching, watchers, timeOf, showError } from "./ui.js";
import { watchMembers, joinLink } from "./courses.js";
import { watchOpenSession, closeSession, nextLessonNumber } from "./sessions.js";
import { lessonLabel, lessonTitle } from "./lessonFormat.js";
import { startLecture, getLastSession } from "./attendance.js";
import { closeActivePolls } from "./polls.js";
import { getLocation } from "./location.js";
import { attendanceCard, pingCard, exportFile, setCourseMembers } from "./attendanceView.js";
import { mountLecturerComments, watchLatestSession } from "./comments.js";
import { mountLecturerPolls, renderPollHistory } from "./pollsView.js";
import { mountSummaries } from "./summaryView.js";
import { mountHomework } from "./reviewView.js";
import { mountRoster } from "./rosterView.js";
import { watchRoster } from "./roster.js";
import { mergeMembers } from "./rosterMath.js";
import { loadStats } from "./stats.js";
import { ratePercent, averageRate, breakdown } from "./statsMath.js";

const SECTIONS = [
  ["overview", "🏠", "Overview"], ["attendance", "✅", "Attendance"], ["comments", "💬", "Comments"],
  ["polls", "📊", "Polls"], ["summary", "📝", "AI summary"], ["homework", "🧑‍💻", "Homework review"], ["roster", "👥", "Class list"],
];

let ws = null;   // the open course: { user, course, section, session, members, cleanup }

/** The course workspace: a side bar with every feature, and the selected feature on the right. */
export function openWorkspace(user, course, onBack) {
  stopWatching();
  ws = { user, course, section: "overview", session: null, members: [], cleanup: () => {}, onBack };
  page(`<div class="layout">
      <aside class="sidebar">
        <button class="side back" id="sideback">← All courses</button>
        <div class="coursename">${esc(course.name)}</div>
        ${SECTIONS.map(([id, icon, label]) => `<button class="side" data-section="${id}"><span>${icon}</span>${label}</button>`).join("")}
      </aside>
      <section id="content"></section>
    </div>`, user, "lecturer", "courses");
  document.querySelector("main").classList.add("wide");
  document.getElementById("sideback").onclick = onBack;
  document.querySelector(".sidebar").onclick = (e) => {
    const id = e.target.closest("[data-section]")?.dataset.section;
    if (id) go(id);
  };
  watchers.push(() => ws.cleanup());
  // The class as seen here: students who joined, plus students on the class list who did not join yet.
  let joined = [], roster = [];
  const refreshMembers = () => {
    ws.members = mergeMembers(joined, roster); setCourseMembers(ws.members);
    const el = document.getElementById("count"); if (el) el.textContent = ws.members.length;
    ws.onMembers?.();
  };
  watchers.push(watchMembers(course.id, (m) => { joined = m; refreshMembers(); }));
  watchers.push(watchRoster(course.id, (r) => { roster = r; refreshMembers(); }));
  watchers.push(watchOpenSession(course.id, (s) => { ws.session = s; render(); }, showError));
}

const go = (id) => { ws.section = id; render(); };

function render() {
  ws.cleanup(); ws.cleanup = () => {};
  document.querySelectorAll(".sidebar [data-section]").forEach((b) => b.classList.toggle("active", b.dataset.section === ws.section));
  const box = document.getElementById("content");
  if (!box) return;
  ({ overview, attendance, comments, polls, summary, homework, roster })[ws.section](box);
}

const noLecture = (what) => `<div class="card"><h3>No lecture is running</h3><p>Start a lecture on the Overview page to ${what}.</p>
  <div class="actions"><button data-goto="overview" class="primary">Go to Overview</button></div></div>`;
const bindGoto = (box) => box.querySelectorAll("[data-goto]").forEach((b) => { b.onclick = () => go(b.dataset.goto); });

// ---------- Overview ----------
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

/** A small dialog over the page. `buttons` = [{ label, cls, run }]. Closes on Esc, on a tap outside, and after a button. */
function modal(html, buttons) {
  const el = document.createElement("div");
  el.className = "overlay";
  el.innerHTML = `<div class="dialog">${html}<div class="actions">${buttons.map((b, i) => `<button data-i="${i}" class="${b.cls ?? ""}">${b.label}</button>`).join("")}</div></div>`;
  const close = () => { el.remove(); removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  addEventListener("keydown", onKey);
  el.onclick = (e) => {
    if (e.target === el) return close();
    const i = e.target.closest("[data-i]")?.dataset.i;
    if (i == null) return;
    if (buttons[i].keepOpen) { buttons[i].run(e.target, close); return; }
    close(); buttons[i].run?.();
  };
  document.body.appendChild(el);
  return close;
}

function joinDialog(course, link) {
  modal(`<h3>Join the course</h3><p>One link and one QR code for the whole course. Students join once and stay in the course for every lecture.</p>`, [
    { label: "🔗 Copy link", keepOpen: true, run: async (btn) => { await navigator.clipboard.writeText(link); btn.textContent = "✔ Copied"; } },
    { label: "▦ Show QR on full screen", cls: "primary", run: () => showQr(course, link) },
    { label: "Close" },
  ]);
}

async function beginLecture(send) {
  const { course } = ws, btn = document.getElementById("startlec");
  btn.disabled = true;
  try {
    let location = null;
    if (send) { btn.textContent = "Getting your location..."; location = await getLocation(); }
    btn.textContent = "Starting...";
    const title = lessonTitle(await nextLessonNumber(course.id));
    await startLecture({ courseId: course.id, title, location, sendAttendance: send });
    if (send) go("attendance");
  } catch (err) { showError(err); btn.disabled = false; btn.textContent = "▶ Start new lecture"; }
}

function overview(box) {
  const { course, session } = ws, link = joinLink(course.id);
  box.innerHTML = `<h1>${esc(course.name)}</h1>
    <p class="sub">Students in class: <strong id="count">${ws.members.length}</strong></p>
    <div class="actions" style="margin:0 0 1.4rem">
      <button id="joinbtn">👥 Join to course</button>
      ${session ? "" : '<button id="startlec" class="primary">▶ Start new lecture</button>'}
    </div>
    ${session ? '<div class="card" id="lecture"></div>' : ""}
    <h2>At a glance</h2><div id="stats"><p class="muted">Loading...</p></div>`;
  document.getElementById("joinbtn").onclick = () => joinDialog(course, link);

  if (session) {
    const lec = document.getElementById("lecture");
    lec.innerHTML = `<h3>🟢 ${esc(session.title)} in progress</h3><p>Started at ${timeOf(session.openedAt)}.</p>
      <div class="actions"><button id="toatt" class="primary">Open attendance</button><button id="end" class="danger">End lecture</button></div>`;
    document.getElementById("toatt").onclick = () => go("attendance");
    const end = document.getElementById("end");
    end.onclick = async () => {
      if (!end.dataset.sure) {              // two steps, so a stray tap does not end the lecture
        end.dataset.sure = "1"; end.textContent = "Tap again to end the lecture";
        setTimeout(() => { delete end.dataset.sure; end.textContent = "End lecture"; }, 3000);
        return;
      }
      end.disabled = true;
      try { await closeActivePolls(course.id, session.id); await closeSession(course.id, session.id); } catch (e) { showError(e); }
    };
  } else {
    document.getElementById("startlec").onclick = () => modal(
      `<h3>Start a new lecture</h3><p>Send the attendance alert to all students now?</p><p class="hint">You can also send it later from the Attendance page.</p>`,
      [{ label: "Yes, send", cls: "primary", run: () => beginLecture(true) }, { label: "No", run: () => beginLecture(false) }]);
  }

  let alive = true;
  ws.cleanup = () => { alive = false; };
  loadStats(course.id).then((st) => { if (alive) document.getElementById("stats").innerHTML = statsHtml(st, ws.members.length); })
    .catch((e) => { if (alive) document.getElementById("stats").innerHTML = `<p class="error">${esc(e.message)}</p>`; });
}

/** Four numbers, a bar chart of attendance per lecture, and a donut for the latest lecture. */
function statsHtml(st, members) {
  const rows = st.lectures.map((l) => ({ ...l, rate: ratePercent(l.records.length, members) }));
  const avg = averageRate(rows.map((r) => r.rate));
  const last = rows.at(-1), b = last ? breakdown(last.records, members) : null;
  const tile = (icon, value, label) => `<div class="tile"><div class="ticon">${icon}</div><div class="tval">${value}</div><div class="tlabel">${label}</div></div>`;

  const chart = rows.length ? `<div class="chart" role="img" aria-label="Attendance per lecture">${rows.map((r) => `
      <div class="col"><div class="val">${r.rate}%</div><div class="barwrap"><div class="barfill" style="height:${Math.max(r.rate, 3)}%"></div></div>
        <div class="lbl" title="${esc(r.title)}">${r.openedAt?.toDate?.().toLocaleDateString("en-GB", { day: "numeric", month: "numeric" }) ?? ""}</div></div>`).join("")}</div>`
    : `<p class="muted" style="text-align:center;padding:1.5rem 0">No lectures yet 🌱 Start one and the chart will grow.</p>`;

  let donut = "";
  if (b && members > 0) {
    const parts = [["#2f9e5a", b.verified, "Verified"], ["#e0a526", b.unverified, "Unverified location"], ["#d9534f", b.rejected, "Rejected"], ["#d5d9e3", b.missing, "Did not confirm"]];
    let at = 0;
    const stops = parts.filter((p) => p[1] > 0).map(([c, n]) => { const from = at; at += (n / members) * 100; return `${c} ${from}% ${at}%`; });
    donut = `<div class="donutbox"><div class="donut" style="background:conic-gradient(${stops.join(",") || "#d5d9e3 0 100%"})"><div class="hole">${last.rate}%</div></div>
      <ul class="legend">${parts.map(([c, n, t]) => `<li><span class="dot" style="background:${c}"></span>${t}: <strong>${n}</strong></li>`).join("")}</ul></div>`;
  }
  return `<div class="tiles">${tile("👥", members, "Students")}${tile("🎓", st.lectureCount, "Lectures")}${tile("✅", avg == null ? "-" : `${avg}%`, "Average attendance")}${tile("📝", st.summaryCount, "AI summaries")}</div>
    ${donut ? `<div class="card" style="margin-top:1rem"><h3>Latest lecture: ${esc(lessonLabel(last))}</h3>${donut}</div>` : ""}
    <div class="card" style="margin-top:1rem"><h3>Attendance per lecture</h3>${chart}</div>`;
}

// ---------- Attendance ----------
function attendance(box) {
  const { course, session } = ws;
  if (!session) {
    box.innerHTML = `<h1>Attendance</h1>${noLecture("send the attendance alert")}<div class="card" id="last" hidden></div>`;
    bindGoto(box);
    let alive = true; ws.cleanup = () => { alive = false; };
    getLastSession(course.id).then((last) => {
      const el = document.getElementById("last");
      if (!alive || !el || !last || last.session.status === "open") return;
      el.hidden = false;
      el.innerHTML = `<h3>Last lecture</h3><p>${esc(last.session.title)}, ${last.session.openedAt?.toDate?.().toLocaleDateString("en-GB") ?? ""}: ${last.records.length} confirmed.</p>
        <div class="actions"><button id="exportlast">Export attendance (CSV)</button></div>`;
      document.getElementById("exportlast").onclick = () => exportFile(last.session, last.records, last.ping);
    }).catch(() => {});
    return;
  }
  box.innerHTML = `<h1>Attendance</h1><p class="sub">${esc(session.title)}</p>
    <div class="card" id="att"></div><div class="card" id="pingcard" hidden></div>`;
  let cleanAtt = () => {}, stopPing = () => {};
  attendanceCard(document.getElementById("att"), course, session, (f) => { cleanAtt = f; });
  stopPing = pingCard(document.getElementById("pingcard"), course, session);
  ws.cleanup = () => { cleanAtt(); stopPing(); };
}

// ---------- Comments ----------
function comments(box) {
  const { course } = ws;
  box.innerHTML = `<h1>Comments</h1><p class="sub" id="csub"></p><div class="card" id="cbox"><p class="muted">Loading...</p></div>`;
  let stop = () => {}, current = null;
  const stopLatest = watchLatestSession(course.id, (s) => {
    if (s?.id === current) return;                       // the same lecture: keep the feed as it is
    stop(); stop = () => {}; current = s?.id ?? null;
    const card = document.getElementById("cbox"); if (!card) return;
    if (!s) { card.innerHTML = '<p class="muted">No lectures yet. Comments appear here when students write them.</p>'; return; }
    document.getElementById("csub").textContent = `${s.title}${s.status === "open" ? " (running)" : ""}`;
    stop = mountLecturerComments(card, course, s.id);
  });
  ws.cleanup = () => { stopLatest(); stop(); };
}

// ---------- Polls ----------
function polls(box) {
  const { course, session } = ws;
  box.innerHTML = `<h1>Polls</h1>
    ${session ? '<div class="card" id="pollnow"></div>' : noLecture("launch a poll")}
    <div class="card" id="pollhist" style="margin-top:1.1rem"></div>`;
  bindGoto(box);
  const stop = session ? mountLecturerPolls(document.getElementById("pollnow"), course, session.id) : () => {};
  renderPollHistory(document.getElementById("pollhist"), course);
  ws.cleanup = stop;
}

// ---------- AI summary ----------
function summary(box) { ws.cleanup = mountSummaries(box, ws.user, ws.course); }

// ---------- Homework review ----------
function homework(box) { ws.cleanup = mountHomework(box, ws.user, ws.course); }

// ---------- Class list ----------
function roster(box) { ws.cleanup = mountRoster(box, ws.user, ws.course, ws); }
