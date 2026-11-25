import { esc, showError, modal } from "./ui.js";
import { getPrefs, savePrefs, PREF_LIMITS } from "./prefs.js";
import { resetCourse } from "./courses.js";

/** A small "?" that shows an explanation on hover, on keyboard focus, or on tap. */
const help = (text) => `<span class="help" tabindex="0" data-tip="${esc(text)}">?</span>`;

/** The Settings page of a course: the lecturer's preferences, and the reset of the course. */
export async function mountSettings(box, user, course, onReset) {
  box.innerHTML = `<h1>Settings</h1><p class="sub">These settings apply from the next lecture or alert you send. They are the same for all your courses.</p>
    <div class="card" id="prefs"><p class="muted">Loading...</p></div>
    <h2>Reset</h2>
    <div class="card"><h3>Reset this course</h3>
      <p>Deletes all lectures with their attendance, comments, polls, summaries and homework reviews, and starts the course from zero. The course, its name and its join link stay.</p>
      <label class="check"><input type="checkbox" id="rstudents"><span>Also remove all students and the class list ${help("When this is off, the students stay in the course and in the class list, and only the lectures and everything in them are deleted.")}</span></label>
      <div class="actions"><button id="reset" class="danger">Reset course</button></div></div>`;
  const card = document.getElementById("prefs");
  try {
    const p = await getPrefs(user.uid);
    const [pMin, pMax] = PREF_LIMITS.codePeriodSec, [dMin, dMax] = PREF_LIMITS.maxDistanceM, [wMin, wMax] = PREF_LIMITS.attendanceWindowSec;
    card.innerHTML = `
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

  document.getElementById("reset").onclick = () => {
    const removeStudents = document.getElementById("rstudents").checked;
    modal(`<h3>Reset "${esc(course.name)}"?</h3><p>All lectures and everything in them will be deleted${removeStudents ? ", and all students and the class list will be removed" : ""}. This cannot be undone.</p>
      <label class="field">Type <strong>reset</strong> to confirm<input id="rtype" autocomplete="off"></label><p id="rmsg" class="error"></p>`, [
      { label: "Reset course", cls: "danger", keepOpen: true, run: async (btn, close) => {
        if (document.getElementById("rtype").value.trim().toLowerCase() !== "reset") { document.getElementById("rmsg").textContent = 'Type the word "reset" first.'; return; }
        try { await resetCourse(course.id, removeStudents); close(); onReset?.(); } catch (e) { close(); showError(e); }
      } },
      { label: "Cancel" },
    ]);
  };
}
