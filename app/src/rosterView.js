import { esc } from "./ui.js";
import { parseRoster } from "./rosterMath.js";
import { readRosterFile, addToRoster, removeStudent } from "./roster.js";
import { showError } from "./ui.js";

/** The class list page. It shows the whole class (students who joined and students from files), the same list the Overview counts. */
export function mountRoster(box, user, course, ws) {
  box.innerHTML = `<h1>Class list</h1>
    <p class="sub">Everyone in the course, in one list. Students join with the link or QR code, or you add them from a file (Excel or CSV, for example the participants file from Moodle). A file only adds students; it never removes anyone.</p>
    <div class="card">
      <label class="field">Add students from a file (.xlsx or .csv)<input type="file" id="rfile" accept=".xlsx,.csv,text/csv"></label>
      <div id="rpreview"></div>
      <p id="rerr" class="error"></p>
    </div>
    <h2>Students <span class="muted" id="rcount"></span></h2><div id="rcurrent"><p class="muted">Loading...</p></div>`;

  let parsed = null;
  const err = document.getElementById("rerr");
  const known = () => new Set(ws.members.map((m) => String(m.email ?? "").toLowerCase()));

  document.getElementById("rfile").onchange = async (e) => {
    err.textContent = ""; parsed = null; const pv = document.getElementById("rpreview"); pv.innerHTML = "";
    const f = e.target.files[0]; if (!f) return;
    try {
      const r = parseRoster(await readRosterFile(f));
      if (r.error) { err.textContent = r.error; return; }
      if (!r.students.length) { err.textContent = "No students were found in the file."; return; }
      parsed = r;
      const have = known(), fresh = r.students.filter((s) => !have.has(s.email)).length;
      pv.innerHTML = `<p><strong>${r.students.length}</strong> students found: <strong>${fresh}</strong> new, ${r.students.length - fresh} already in the course${r.skipped.length ? ` · ${r.skipped.length} row(s) skipped (no valid e-mail)` : ""}.</p>
        <table class="table"><thead><tr><th>Name</th><th>E-mail</th><th>Group</th></tr></thead><tbody>
        ${r.students.slice(0, 5).map((s) => `<tr><td>${esc(s.name)}</td><td>${esc(s.email)}</td><td>${esc(s.group)}</td></tr>`).join("")}</tbody></table>
        ${r.students.length > 5 ? `<p class="hint">Showing 5 of ${r.students.length}.</p>` : ""}
        <div class="actions"><button id="rsave" class="primary">Add to the course</button></div>`;
      document.getElementById("rsave").onclick = async (ev) => {
        ev.target.disabled = true; ev.target.textContent = "Adding...";
        try { await addToRoster(course.id, parsed.students); pv.innerHTML = '<p class="hint">Added.</p>'; document.getElementById("rfile").value = ""; parsed = null; }
        catch (x) { err.textContent = x.message; ev.target.disabled = false; ev.target.textContent = "Add to the course"; }
      };
    } catch { err.textContent = "The file could not be read. Use .xlsx or .csv with a column of e-mails."; }
  };

  const render = () => {
    const list = [...ws.members].sort((a, b) => (a.name || a.email || "").localeCompare(b.name || b.email || ""));
    document.getElementById("rcount").textContent = list.length ? `(${list.length})` : "";
    document.getElementById("rcurrent").innerHTML = list.length
      ? `<div class="card"><table class="table"><thead><tr><th>Name</th><th>E-mail</th><th>Group</th><th>Status</th><th></th></tr></thead><tbody>
          ${list.map((m) => `<tr><td>${esc(m.name)}</td><td>${esc(m.email)}</td><td>${esc(m.group ?? "")}</td>
            <td>${m.notJoined ? '<span class="pill muted">Not joined yet</span>' : '<span class="pill ok">Joined</span>'}</td>
            <td><button class="danger" data-rm="${esc(m.id)}">Remove</button></td></tr>`).join("")}</tbody></table></div>`
      : '<div class="card"><p class="muted">No students yet. Share the join link or add a file.</p></div>';
  };
  document.getElementById("rcurrent").onclick = async (e) => {
    const b = e.target.closest("[data-rm]"); if (!b) return;
    if (!b.dataset.sure) {                       // two taps, so a stray tap does not remove a student
      b.dataset.sure = "1"; b.textContent = "Tap again to remove";
      setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = "Remove"; } }, 3000);
      return;
    }
    b.disabled = true;
    try { await removeStudent(course.id, ws.members.find((m) => m.id === b.dataset.rm)); } catch (x) { showError(x); b.disabled = false; }
  };
  render();
  ws.onMembers = render;
  return () => { ws.onMembers = null; };
}
