import { esc } from "./ui.js";
import { parseRoster } from "./rosterMath.js";
import { readRosterFile, saveRoster, watchRoster } from "./roster.js";

export function mountRoster(box, user, course) {
  box.innerHTML = `<h1>Class list</h1>
    <p class="sub">Load the class list (Excel or CSV, for example the participants file from Moodle). Students are matched by e-mail when they join, and everyone on the list counts in attendance, even before they join.</p>
    <div class="card">
      <label class="field">File (.xlsx or .csv)<input type="file" id="rfile" accept=".xlsx,.csv,text/csv"></label>
      <div id="rpreview"></div>
      <p id="rerr" class="error"></p>
    </div>
    <h2>Current list</h2><div id="rcurrent"><p class="muted">Loading...</p></div>`;

  let parsed = null, current = [];
  const err = document.getElementById("rerr");
  document.getElementById("rfile").onchange = async (e) => {
    err.textContent = ""; parsed = null; const pv = document.getElementById("rpreview"); pv.innerHTML = "";
    const f = e.target.files[0]; if (!f) return;
    try {
      const r = parseRoster(await readRosterFile(f));
      if (r.error) { err.textContent = r.error; return; }
      if (!r.students.length) { err.textContent = "No students were found in the file."; return; }
      parsed = r;
      const known = new Set(current.map((s) => s.email)), added = r.students.filter((s) => !known.has(s.email)).length;
      pv.innerHTML = `<p><strong>${r.students.length}</strong> students found${r.skipped.length ? ` · ${r.skipped.length} row(s) skipped (no valid e-mail)` : ""}${current.length ? ` · ${added} new` : ""}.</p>
        <table class="table"><thead><tr><th>Name</th><th>E-mail</th><th>Group</th></tr></thead><tbody>
        ${r.students.slice(0, 5).map((s) => `<tr><td>${esc(s.name)}</td><td>${esc(s.email)}</td><td>${esc(s.group)}</td></tr>`).join("")}</tbody></table>
        <p class="hint">${r.students.length > 5 ? `Showing 5 of ${r.students.length}. ` : ""}Saving replaces the current list.</p>
        <div class="actions"><button id="rsave" class="primary">Save class list</button></div>`;
      document.getElementById("rsave").onclick = async (ev) => {
        ev.target.disabled = true; ev.target.textContent = "Saving...";
        try { await saveRoster(course.id, parsed.students); pv.innerHTML = '<p class="hint">Saved.</p>'; document.getElementById("rfile").value = ""; parsed = null; }
        catch (x) { err.textContent = x.message; ev.target.disabled = false; ev.target.textContent = "Save class list"; }
      };
    } catch { err.textContent = "The file could not be read. Use .xlsx or .csv with a column of e-mails."; }
  };

  return watchRoster(course.id, (list) => {
    current = list.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    document.getElementById("rcurrent").innerHTML = current.length
      ? `<div class="card"><p>${current.length} students on the list.</p><table class="table"><thead><tr><th>Name</th><th>E-mail</th><th>Group</th></tr></thead><tbody>
          ${current.map((s) => `<tr><td>${esc(s.name)}</td><td>${esc(s.email)}</td><td>${esc(s.group)}</td></tr>`).join("")}</tbody></table></div>`
      : '<div class="card"><p class="muted">No class list yet.</p></div>';
  });
}
