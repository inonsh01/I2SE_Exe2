import { esc, page, stopWatching, showError, modal } from "./ui.js";
import { openWorkspace } from "./workspace.js";
import { createCourse, getLecturerCourses, deleteCourse } from "./courses.js";
import { getPrefs, savePrefs, PREF_LIMITS } from "./prefs.js";

let user, switchRole;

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
      <div class="card role" data-id="${esc(c.id)}"><button class="x" data-del="${esc(c.id)}" title="Delete course" aria-label="Delete course">×</button><div class="icon">📚</div><h3>${esc(c.name)}</h3><p>Open course</p></div>`).join("")
      + `<div class="card role dashed" id="add"><div class="icon">＋</div><h3>New course</h3></div>`;
    grid.onclick = (e) => {
      const del = e.target.closest("[data-del]")?.dataset.del;
      if (del) {
        const c = courses.find((x) => x.id === del);
        modal(`<h3>Delete "${esc(c.name)}"?</h3><p>This deletes the course with all its lectures, attendance, comments, polls, reviews and the class list, and removes it from the students. It cannot be undone.</p>`, [
          { label: "Delete course", cls: "danger", keepOpen: true, run: async (btn, close) => { try { await deleteCourse(del); close(); showCourses(); } catch (err) { close(); showError(err); } } },
          { label: "Cancel" },
        ]);
        return;
      }
      const card = e.target.closest("[data-id]");
      if (card) openWorkspace(user, courses.find((c) => c.id === card.dataset.id), showCourses);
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

// ---------- Settings ----------
/** A small "?" that shows an explanation on hover, on keyboard focus, or on tap. */
const help = (text) => `<span class="help" tabindex="0" data-tip="${esc(text)}">?</span>`;

export async function showSettings(u) {
  user = u ?? user;
  stopWatching();
  page(`<h1>Settings</h1><p class="sub">These settings apply from the next lecture or alert you send.</p><div class="card"><p class="muted">Loading...</p></div>`, user, "lecturer", "settings");
  try {
    const p = await getPrefs(user.uid);
    const [pMin, pMax] = PREF_LIMITS.codePeriodSec, [dMin, dMax] = PREF_LIMITS.maxDistanceM, [wMin, wMax] = PREF_LIMITS.attendanceWindowSec;
    document.querySelector("main .card").innerHTML = `
      <h3>Attendance</h3>
      <label class="check"><input type="checkbox" id="reqcode" ${p.requireCode ? "checked" : ""}><span>Require the 6-digit code ${help("When this is off, you only send the alert and students confirm with one tap. The location check still works. This is easier, but weaker: a student who does not share location is only marked as unverified.")}</span></label>
      <label class="field" style="margin-top:1.4rem">Code changes every (seconds, ${pMin} to ${pMax})
        <input type="number" id="period" min="${pMin}" max="${pMax}" value="${p.codePeriodSec}"></label>
      <label class="field">Attendance alert stays open for (seconds, ${wMin} to ${wMax}) ${help("After you send the alert, students have this long to confirm. A countdown shows the time left and the alert closes by itself. Check-ins of maniac mode have their own 60 seconds.")}
        <input type="number" id="window" min="${wMin}" max="${wMax}" value="${p.attendanceWindowSec}"></label>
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
        attendanceWindowSec: clamp(document.getElementById("window").value, PREF_LIMITS.attendanceWindowSec, p.attendanceWindowSec),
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
