import { esc, page, stopWatching, showError, modal } from "./ui.js";
import { openWorkspace } from "./workspace.js";
import { createCourse, getLecturerCourses, deleteCourse } from "./courses.js";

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
