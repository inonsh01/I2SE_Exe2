import "./style.css";
import "./busy.js";
import { signIn, onUser, getProfile, saveRole, saveTerms, logOut } from "./auth.js";
import { showTerms, TERMS_VERSION } from "./terms.js";
import { joinCourse, getCourse, getMemberships } from "./courses.js";
import { watchOpenSession } from "./sessions.js";
import { confirmAttendance, watchMyAttendance, answerPing, watchLatestPing, watchMyPingAnswers } from "./attendance.js";
import { getLocation, warmUpLocation } from "./location.js";
import { lecturerHome } from "./lecturer.js";
import { mountStudentComments } from "./comments.js";
import { isAttendanceOpen, formatLeft } from "./attendanceWindow.js";
import { mountStudentPolls } from "./pollsView.js";
import { mountStudentReviews } from "./reviewView.js";
import { esc, page, showError, stopWatching, watchers, timeOf, STATUS, setNavHandler, friendlyError } from "./ui.js";

// A join link opened before sign-in is remembered until the student is signed in.
const params = new URLSearchParams(location.search);
if (params.get("course")) sessionStorage.setItem("pendingCourse", params.get("course"));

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
    return signIn().catch((err) => {
      // Closing the popup is not an error: just let the user try again.
      if (err.code === "auth/popup-closed-by-user" || err.code === "auth/cancelled-popup-request") return showLogin();
      showError(err);
    });
  };
}

function showRolePicker(user, currentRole) {
  stopWatching();
  page(`
    ${currentRole ? `<button id="back" class="link">← Back</button>` : ""}
    <h1>Welcome, ${esc(user.displayName ?? user.email)}</h1>
    <p class="sub">Who are you in this class?</p>
    <div class="grid">
      <div class="card role" id="lecturer"><div class="icon">👩‍🏫</div><h3>I am the lecturer</h3><p>Manage courses and run lectures.</p></div>
      <div class="card role" id="student"><div class="icon">🙋</div><h3>I am a student</h3><p>Check in and join the class.</p></div>
    </div>`, user, currentRole);
  document.getElementById("back")?.addEventListener("click", () => showHome(user, currentRole));
  for (const role of ["lecturer", "student"]) {
    document.getElementById(role).onclick = async () => {
      try { await saveRole(user, role); showHome(user, role); } catch (e) { showError(e); }
    };
  }
}

let current = null;     // { user, role } of the signed-in person, used by the navigation bar
setNavHandler((id) => {
  if (!current) return;
  const { user, role } = current;
  if (id === "switch") return showRolePicker(user, role);
  return showHome(user, role);            // "courses" and "home"
});

function showHome(user, role) {
  current = { user, role };
  return role === "lecturer"
    ? lecturerHome(user, () => showRolePicker(user, "lecturer"))
    : studentHome(user);
}

// ---------- Student ----------
async function studentHome(user) {
  stopWatching();
  page(`
    <h1>Hello, ${esc(user.displayName ?? user.email)}</h1>
    <p class="sub">Join your class when the lecturer sends the attendance alert.</p>
    <div id="course" class="card"><p>Loading course...</p></div>
    <div id="attendance" class="card" hidden></div>
    <div id="polls" class="card" hidden></div>
    <div id="comments" class="card" hidden></div>
    <div id="myreviews" class="card" hidden></div>`, user, "student", "home");
  try { await studentCourse(user); }
  catch (e) { document.getElementById("course").innerHTML = `<p class="error">${esc(friendlyError(e))}</p>`; }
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
  if (m) {
    attendancePanel(user, { id: m.id, name: m.courseName });
    watchers.push(mountStudentPolls(document.getElementById("polls"), user, { id: m.id, name: m.courseName }));
    watchers.push(mountStudentReviews(document.getElementById("myreviews"), user, { id: m.id, name: m.courseName }));
    watchers.push(mountStudentComments(document.getElementById("comments"), user, { id: m.id, name: m.courseName }));
  }
}

function attendancePanel(user, course) {
  const box = document.getElementById("attendance");
  if (!box) return;
  box.hidden = false;
  let inner = () => {};                       // cleans what belongs to the current lecture
  watchers.push(() => inner());
  watchers.push(watchOpenSession(course.id, (session) => {
    inner(); inner = () => {};
    studentView(box, user, course, session, (f) => { inner = f; });
  }, (e) => { box.innerHTML = `<p class="error">${esc(friendlyError(e))}</p>`; }));
}

function studentView(box, user, course, session, setCleanup) {
  document.getElementById("prompt")?.remove();
  if (!session || !isAttendanceOpen(session, Date.now())) {
    box.innerHTML = session
      ? `<h3>🟢 Lecture in progress</h3><p>${esc(session.title)}. Attendance is not open right now. Keep this page open.</p>`
      : `<h3>✅ Attendance</h3><p>No lecture is running right now. Keep this page open.</p>`;
    return;
  }
  // The alert closes by itself: a countdown is shown, and at zero this view is built again (and shows "not open").
  const closeAt = session.attendanceClosesAt?.toMillis?.();
  let cdTimer = null, cleanup = () => {};
  if (closeAt != null) {
    const tick = () => {
      const left = Math.max(0, Math.ceil((closeAt - Date.now()) / 1000));
      const el = document.getElementById("cd"); if (el) el.textContent = formatLeft(left);
      if (left <= 0) { cleanup(); studentView(box, user, course, session, setCleanup); } else cdTimer = setTimeout(tick, 250);
    };
    cdTimer = setTimeout(tick, 0);
  }
  const cd = closeAt != null ? '<p class="countdown">Closes in <strong id="cd">0:00</strong></p>' : "";
  const stop = watchMyAttendance(course.id, session.id, user.uid, (mine) => {
    if (mine?.status === "VERIFIED") {
      document.getElementById("prompt")?.remove();
      box.innerHTML = `<h3>✅ Attendance confirmed</h3><p>Recorded at ${timeOf(mine.confirmedAt)}.</p>`;
    } else if (mine) {
      document.getElementById("prompt")?.remove();
      const text = mine.status === "REJECTED"
        ? `You seem to be far from the lecturer${mine.distanceM != null ? ` (${mine.distanceM} m)` : ""}. The lecturer can approve you manually.`
        : "Your code is correct, but your location was not shared, so presence is not fully confirmed.";
      box.innerHTML = `<h3>${mine.overridden ? "✅" : "⚠️"} Attendance recorded: ${STATUS[mine.status]?.[0]}</h3><p>${text}</p>
        ${mine.overridden ? "" : '<button id="enter">Try again with location</button>'}`;
      document.getElementById("enter")?.addEventListener("click", () => showStudentPrompt(course, session, true));
    } else {
      box.innerHTML = `<h3>🔔 Attendance is open</h3>${cd}<p>${session.requireCode === false ? "Tap to confirm that you are here." : "Enter the code that the lecturer shows."}</p>
        <div class="actions"><button id="enter" class="primary">${session.requireCode === false ? "Confirm I am here" : "Enter the code"}</button></div>`;
      document.getElementById("enter").onclick = () => showStudentPrompt(course, session, true);
      showStudentPrompt(course, session, false);
    }
  });
  const stopPings = session.pingScheduled ? watchPingPrompts(course, session, user) : () => {};
  cleanup = () => { clearTimeout(cdTimer); stop(); stopPings(); document.getElementById("prompt")?.remove(); };
  setCleanup(cleanup);
}

/** Check-ins: when the newest one is open and not answered yet, the student sees "are you still here?". */
function watchPingPrompts(course, session, user) {
  let latest = null, answered = new Set(), hasRecord = false, timer = null;
  const close = () => { clearTimeout(timer); document.getElementById("pingprompt")?.remove(); };
  const evaluate = () => {
    const open = latest && !answered.has(latest.id) && Date.now() < latest.expiresAt.toMillis();
    if (!hasRecord || !open) return close();
    if (document.getElementById("pingprompt")?.dataset.ping === latest.id) return;
    close();
    const el = document.createElement("div");
    warmUpLocation();
    el.id = "pingprompt"; el.className = "overlay"; el.dataset.ping = latest.id;
    el.innerHTML = `<div class="card dialog"><div class="icon">👋</div><h2>Are you still here?</h2>
      <p>Tap the button within <strong id="secs"></strong> seconds. Allow location when asked.</p>
      <p id="pmsg" class="error"></p>
      <button id="here" class="primary">I am here</button></div>`;
    document.body.appendChild(el);
    const ping = latest;
    const tick = () => {
      const left = Math.ceil((ping.expiresAt.toMillis() - Date.now()) / 1000);
      if (left <= 0) return close();
      const s = document.getElementById("secs"); if (s) s.textContent = left;
      timer = setTimeout(tick, 500);
    };
    tick();
    document.getElementById("here").onclick = async (e) => {
      const msg = document.getElementById("pmsg");
      e.target.disabled = true; e.target.textContent = "Getting your location...";
      try {
        const location = await getLocation();
        e.target.textContent = "Sending...";
        const r = await answerPing({ courseId: course.id, sessionId: session.id, pingId: ping.id, location });
        if (r.ok || r.expired) { answered.add(ping.id); return close(); }
      } catch (err) { msg.textContent = friendlyError(err); }
      e.target.disabled = false; e.target.textContent = "I am here";
    };
  };
  const stops = [
    watchMyAttendance(course.id, session.id, user.uid, (mine) => { hasRecord = !!mine; evaluate(); }),
    watchLatestPing(course.id, session.id, (p) => { latest = p; evaluate(); }),
    watchMyPingAnswers(course.id, session.id, user.uid, (list) => { answered = new Set(list.map((a) => a.pingId)); evaluate(); }),
  ];
  return () => { stops.forEach((f) => f()); close(); };
}

const dismissed = new Set();
function showStudentPrompt(course, session, force) {
  if (document.getElementById("prompt")) return;
  if (!force && dismissed.has(session.id)) return;
  warmUpLocation();                          // read the location while the student types the code
  const needCode = session.requireCode !== false;
  const el = document.createElement("div");
  el.id = "prompt";
  el.className = "overlay";
  el.innerHTML = `<div class="card dialog"><div class="icon">🔔</div><h2>Attendance is open</h2>
    ${needCode
      ? `<p>Enter the 6-digit code shown by the lecturer. Allow location when asked, to confirm you are in the room.</p>
         <input id="codeinput" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" class="codeinput">`
      : `<p>Tap confirm to record that you are here. Allow location when asked, to confirm you are in the room.</p>`}
    <p id="msg" class="error"></p>
    <button id="send" class="primary">Confirm</button>
    <button id="later">Not now</button></div>`;
  document.body.appendChild(el);
  const input = document.getElementById("codeinput") ?? { value: "", addEventListener() {}, focus() {} };
  input.focus();
  document.getElementById("later").onclick = () => { dismissed.add(session.id); el.remove(); };
  const send = async () => {
    const msg = document.getElementById("msg"), btn = document.getElementById("send");
    if (needCode && !/^\d{6}$/.test(input.value)) { msg.textContent = "Enter 6 digits."; return; }
    btn.disabled = true; msg.textContent = "";
    try {
      btn.textContent = "Getting your location...";
      const location = await getLocation();
      btn.textContent = "Checking...";
      const r = await confirmAttendance({ courseId: course.id, sessionId: session.id, code: input.value, location });
      if (r.ok) { el.remove(); return; }
      msg.textContent = r.locked ? "Too many wrong codes. Ask the lecturer." : `Wrong code. ${r.remaining} attempts left.`;
    } catch (e) { msg.textContent = friendlyError(e); }
    btn.disabled = false; btn.textContent = "Confirm";
  };
  document.getElementById("send").onclick = send;
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });
}

onUser(async (user) => {
  if (!user) return showLogin();
  page(`<div class="center"><p class="sub">Loading...</p></div>`, user);
  const t0 = performance.now();
  try {
    const profile = await getProfile(user.uid);
    console.debug(`[timing] profile loaded in ${Math.round(performance.now() - t0)} ms`);
    const role = profile?.role ?? null;
    const proceed = () => (role ? showHome(user, role) : showRolePicker(user, null));
    // First sign-in: the terms and privacy notice must be accepted (stored with the date), then it is not asked again.
    if (profile?.terms?.version !== TERMS_VERSION) showTerms(user, async () => { await saveTerms(user, TERMS_VERSION); proceed(); }, () => logOut());
    else proceed();
  } catch (e) { showError(e); }
});
