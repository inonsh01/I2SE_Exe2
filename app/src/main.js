import "./style.css";
import QRCode from "qrcode";
import { signIn, logOut, onUser, getRole, saveRole } from "./auth.js";
import { closeSession, watchOpenSession } from "./sessions.js";
import { startAttendance, getCode, confirmAttendance, watchAttendance, watchMyAttendance } from "./attendance.js";
import { createCourse, getLecturerCourses, getCourse, joinCourse, getMemberships, watchMembers, joinLink } from "./courses.js";

const watchers = [];
const stopWatching = () => { while (watchers.length) watchers.pop()(); document.getElementById("prompt")?.remove(); };
// A join link opened before sign-in is remembered until the student is signed in.
const params = new URLSearchParams(location.search);
if (params.get("course")) sessionStorage.setItem("pendingCourse", params.get("course"));

const root = document.getElementById("app");
const esc = (s = "") => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const FEATURES = [
  { icon: "✅", title: "Attendance", text: "Rotating code and location check, export to a spreadsheet.", roles: ["lecturer", "student"] },
  { icon: "💬", title: "Live comments", text: "Questions and comments during the lecture.", roles: ["lecturer", "student"] },
  { icon: "📊", title: "Polls", text: "Quick polls with history.", roles: ["lecturer", "student"] },
  { icon: "📝", title: "AI lecture summary", text: "Summary from a recording or transcript.", roles: ["lecturer"] },
  { icon: "🧑‍💻", title: "AI homework review", text: "Review submissions and compare them.", roles: ["lecturer"] },
];

function page(content, user, role) {
  const bar = user ? `
    <header class="topbar">
      <span class="brand">🎓 Classroom Tool</span>
      ${role ? `<span class="badge">${role === "lecturer" ? "Lecturer" : "Student"}</span>` : ""}
      ${user.photoURL ? `<img class="avatar" src="${esc(user.photoURL)}" alt="" referrerpolicy="no-referrer">` : `<span class="avatar"></span>`}
      <button id="logout">Sign out</button>
    </header>` : "";
  root.innerHTML = `${bar}<main>${content}</main>`;
  document.getElementById("logout")?.addEventListener("click", logOut);
}

function showLogin() {
  stopWatching();
  page(`
    <div class="center">
      <h1>🎓 Classroom Tool</h1>
      <p class="sub">Attendance, live comments, polls and AI help for your class.</p>
      <button id="login" class="primary">Sign in with Google</button>
    </div>`);
  document.getElementById("login").onclick = (e) => {
    e.target.disabled = true;
    e.target.textContent = "Signing in...";
    signIn().catch((err) => {
      // Closing the popup is not an error: just let the user try again.
      if (err.code === "auth/popup-closed-by-user" || err.code === "auth/cancelled-popup-request") return showLogin();
      showError(err);
    });
  };
}

function showRolePicker(user, currentRole) {
  page(`
    ${currentRole ? `<button id="back" class="link">← Back</button>` : ""}
    <h1>Welcome, ${esc(user.displayName ?? user.email)}</h1>
    <p class="sub">Who are you in this class?</p>
    <div class="grid">
      <div class="card role" id="lecturer"><div class="icon">👩‍🏫</div><h3>I am the lecturer</h3><p>Open sessions and see results.</p></div>
      <div class="card role" id="student"><div class="icon">🙋</div><h3>I am a student</h3><p>Check in and join the class.</p></div>
    </div>`, user, currentRole);
  document.getElementById("back")?.addEventListener("click", () => showHome(user, currentRole));
  for (const role of ["lecturer", "student"]) {
    document.getElementById(role).onclick = async () => {
      try { await saveRole(user, role); showHome(user, role); } catch (e) { showError(e); }
    };
  }
}

async function showHome(user, role) {
  stopWatching();
  const cards = FEATURES.filter((f) => f.roles.includes(role)).map((f) => `
    <div class="card disabled"><div class="icon">${f.icon}</div>
      <h3>${f.title}<span class="soon">soon</span></h3><p>${f.text}</p></div>`).join("");
  page(`
    <h1>Hello, ${esc(user.displayName ?? user.email)}</h1>
    <p class="sub">${role === "lecturer" ? "What would you like to do in class today?" : "Join your class when the lecturer opens a session."}</p>
    <div id="course" class="card"><p>Loading course...</p></div>
    <div id="attendance" class="card" hidden></div>
    <h2>Features</h2>
    <div class="grid">${cards}</div>
    <p style="margin-top:2rem"><button id="switch">Switch role</button></p>`, user, role);
  document.getElementById("switch").onclick = () => showRolePicker(user, role);
  try {
    role === "lecturer" ? await lecturerCourse(user) : await studentCourse(user);
  } catch (e) {
    document.getElementById("course").innerHTML = `<p class="error">${esc(e.message)}</p>`;
  }
}

async function lecturerCourse(user) {
  const box = document.getElementById("course");
  const [course] = await getLecturerCourses(user.uid); // demo: one course
  if (!course) {
    box.innerHTML = `<h3>Create your course</h3>
      <p>Students join once with a link, then get a prompt whenever you open attendance.</p>
      <p><input id="cname" placeholder="Course name" value="Introduction to Software Engineering"></p>
      <button id="create" class="primary">Create course</button>`;
    document.getElementById("create").onclick = async () => {
      const name = document.getElementById("cname").value.trim();
      if (!name) return;
      await createCourse(user, name);
      showHome(user, "lecturer");
    };
    return;
  }
  const link = joinLink(course.id);
  box.innerHTML = `<h3>${esc(course.name)}</h3>
    <p>Students joined: <strong id="count">0</strong></p>
    <p>Join link: <input id="link" readonly value="${esc(link)}"> <button id="copy">Copy</button></p>
    <canvas id="qr"></canvas>`;
  QRCode.toCanvas(document.getElementById("qr"), link, { width: 180 });
  document.getElementById("copy").onclick = () => navigator.clipboard.writeText(link);
  watchers.push(watchMembers(course.id, (m) => { document.getElementById("count").textContent = m.length; }));
  attendancePanel("lecturer", user, course);
}

async function studentCourse(user) {
  const box = document.getElementById("course");
  const pending = sessionStorage.getItem("pendingCourse");
  if (pending) {
    const course = await getCourse(pending);
    sessionStorage.removeItem("pendingCourse");
    history.replaceState(null, "", "/");
    if (course) await joinCourse(user, course);
    else { box.innerHTML = `<p class="error">This join link is not valid.</p>`; return; }
  }
  const t1 = performance.now();
  const [m] = await getMemberships(user.uid); // demo: one course
  console.debug(`[timing] memberships loaded in ${Math.round(performance.now() - t1)} ms`);
  box.innerHTML = m
    ? `<h3>${esc(m.courseName)}</h3><p>You are in this course. Keep this page open to get the attendance prompt.</p>`
    : `<h3>No course yet</h3><p>Open the join link or scan the QR code that the lecturer shows.</p>`;
  if (m) attendancePanel("student", user, { id: m.id, name: m.courseName });
}

const timeOf = (ts) => ts?.toDate ? ts.toDate().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "now";

/** The attendance card. Lecturer: start, big rotating code, live count, close. Student: status and a prompt to type the code. */
function attendancePanel(role, user, course) {
  const box = document.getElementById("attendance");
  if (!box) return;
  box.hidden = false;
  let inner = () => {};                       // cleans what belongs to the current open session
  watchers.push(() => inner());

  watchers.push(watchOpenSession(course.id, (session) => {
    inner(); inner = () => {};
    if (role === "lecturer") lecturerView(box, user, course, session, (f) => { inner = f; });
    else studentView(box, user, course, session, (f) => { inner = f; });
  }, (e) => { box.innerHTML = `<p class="error">${esc(e.message)}</p>`; }));
}

function lecturerView(box, user, course, session, setCleanup) {
  if (!session) {
    box.innerHTML = `<h3>✅ Attendance</h3><p>Students who joined the course get a prompt on their screen.</p>
      <button id="start" class="primary">Start attendance</button>`;
    document.getElementById("start").onclick = (e) => {
      e.target.disabled = true; e.target.textContent = "Starting...";
      startAttendance({ courseId: course.id }).catch(showError);
    };
    return;
  }
  box.innerHTML = `<h3>✅ Attendance is open</h3>
    <p>Opened at ${timeOf(session.openedAt)}. Show this code to the class.</p>
    <div id="code" class="bigcode">------</div>
    <div class="bar"><div id="bar"></div></div>
    <p>Confirmed students: <strong id="confirmed">0</strong></p>
    <button id="close" class="primary">Close attendance</button>`;
  document.getElementById("close").onclick = (e) => {
    e.target.disabled = true; closeSession(course.id, session.id).catch(showError);
  };

  let left = 0, period = session.codePeriodSec || 15, busy = false;
  const refresh = async () => {
    if (busy) return; busy = true;
    try { const r = await getCode({ courseId: course.id, sessionId: session.id });
      document.getElementById("code").textContent = r.code; left = r.secondsLeft; period = r.periodSec;
    } catch (e) { document.getElementById("code").textContent = "error"; }
    busy = false;
  };
  const tick = setInterval(() => {
    left -= 1;
    if (left <= 0) refresh();
    const bar = document.getElementById("bar");
    if (bar) bar.style.width = `${Math.max(0, left) / period * 100}%`;
  }, 1000);
  refresh();
  const stopCount = watchAttendance(course.id, session.id, (list) => {
    const el = document.getElementById("confirmed"); if (el) el.textContent = list.length;
  });
  setCleanup(() => { clearInterval(tick); stopCount(); });
}

function studentView(box, user, course, session, setCleanup) {
  document.getElementById("prompt")?.remove();
  if (!session) {
    box.innerHTML = `<h3>✅ Attendance</h3><p>No attendance is open right now. Keep this page open.</p>`;
    return;
  }
  const stop = watchMyAttendance(course.id, session.id, user.uid, (mine) => {
    if (mine) {
      document.getElementById("prompt")?.remove();
      box.innerHTML = `<h3>✅ Attendance confirmed</h3><p>Recorded at ${timeOf(mine.confirmedAt)}.</p>`;
    } else {
      box.innerHTML = `<h3>✅ Attendance is open</h3><p>Opened at ${timeOf(session.openedAt)}.</p>
        <button id="enter" class="primary">Enter the code</button>`;
      document.getElementById("enter").onclick = () => showStudentPrompt(course, session, true);
      showStudentPrompt(course, session, false);
    }
  });
  setCleanup(() => { stop(); document.getElementById("prompt")?.remove(); });
}

const dismissed = new Set();
function showStudentPrompt(course, session, force) {
  if (document.getElementById("prompt")) return;
  if (!force && dismissed.has(session.id)) return;
  const el = document.createElement("div");
  el.id = "prompt";
  el.className = "overlay";
  el.innerHTML = `<div class="card dialog"><div class="icon">🔔</div><h2>Attendance is open</h2>
    <p>Enter the 6-digit code shown by the lecturer.</p>
    <input id="codeinput" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" class="codeinput">
    <p id="msg" class="error"></p>
    <button id="send" class="primary">Confirm</button>
    <button id="later">Not now</button></div>`;
  document.body.appendChild(el);
  const input = document.getElementById("codeinput");
  input.focus();
  document.getElementById("later").onclick = () => { dismissed.add(session.id); el.remove(); };
  const send = async () => {
    const msg = document.getElementById("msg"), btn = document.getElementById("send");
    if (!/^\d{6}$/.test(input.value)) { msg.textContent = "Enter 6 digits."; return; }
    btn.disabled = true; btn.textContent = "Checking..."; msg.textContent = "";
    try {
      const r = await confirmAttendance({ courseId: course.id, sessionId: session.id, code: input.value });
      if (r.ok) return;                       // the live listener replaces the dialog
      msg.textContent = r.locked ? "Too many wrong codes. Ask the lecturer." : `Wrong code. ${r.remaining} attempts left.`;
    } catch (e) { msg.textContent = e.message; }
    btn.disabled = false; btn.textContent = "Confirm";
  };
  document.getElementById("send").onclick = send;
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });
}

function showError(e) {
  page(`<div class="center"><h1>Something went wrong</h1><p class="error">${esc(e.message)}</p>
    <button class="primary" onclick="location.reload()">Try again</button></div>`);
}

onUser(async (user) => {
  if (!user) return showLogin();
  page(`<div class="center"><p class="sub">Loading...</p></div>`, user);
  const t0 = performance.now();
  try {
    const role = await getRole(user.uid);
    console.debug(`[timing] role loaded in ${Math.round(performance.now() - t0)} ms`);
    role ? showHome(user, role) : showRolePicker(user, null);
  } catch (e) { showError(e); }
});
