import { esc, page, stopWatching, watchers, timeOf } from "./ui.js";
import { createSummaryJob, watchSummaryJobs } from "./summaries.js";
import { summaryToMarkdown } from "./summaryFormat.js";
import { downloadCsv } from "./exportCsv.js";

const STATE = { waiting: ["Waiting", "muted"], running: ["Working...", "warn"], done: ["Done", "ok"], failed: ["Failed", "bad"] };
const pill = (st) => `<span class="pill ${STATE[st]?.[1] ?? "muted"}">${STATE[st]?.[0] ?? st}</span>`;

function resultHtml(r) {
  const sec = (title, body) => body ? `<h3 style="margin-top:1.2rem">${title}</h3>${body}` : "";
  return `<p>${esc(r.overview)}</p>
    ${sec("Main topics", r.topics.map((t) => `<p><strong>${t.time ? `<span class="muted">[${esc(t.time)}]</span> ` : ""}${esc(t.title)}</strong></p>
      ${t.points.length ? `<ul>${t.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}`).join(""))}
    ${sec("Key concepts", r.concepts.length ? `<ul>${r.concepts.map((c) => `<li><strong>${esc(c.term)}</strong>: ${esc(c.explanation)}</li>`).join("")}</ul>` : "")}
    ${sec("Questions asked in class", r.questions.length ? `<ul>${r.questions.map((q) => `<li><strong>${esc(q.question)}</strong><br>${esc(q.answer)}</li>`).join("")}</ul>` : "")}
    ${sec("Tasks and homework", r.tasks.length ? `<ul>${r.tasks.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : "")}
    <p class="hint">Written by AI (${esc(r.model || "")}). Check it before you rely on it.</p>`;
}

export function showSummaries(user, course, back) {
  stopWatching();
  page(`<button id="back" class="link">← ${esc(course.name)}</button>
    <h1>AI lecture summary</h1>
    <p class="sub">Paste the transcript of the lecture, or open a text file (.txt, .vtt, .srt). The summary is made in the background.</p>
    <div class="card">
      <label class="field">Title<input id="stitle" value="Lecture - ${new Date().toLocaleDateString("en-GB")}"></label>
      <label class="field">Transcript<textarea id="stext" rows="8" placeholder="Paste the text of the lecture here"></textarea></label>
      <div class="actions" style="margin-top:0"><input type="file" id="sfile" accept=".txt,.vtt,.srt,.md,text/plain" style="max-width:none"><span id="scount" class="hint" style="align-self:center"></span></div>
      <p class="hint" style="margin-top:1rem">The text is sent to an external AI service (Google Gemini) to make the summary. Do not include material that must stay private.</p>
      <p id="serr" class="error"></p>
      <div class="actions"><button id="screate" class="primary">Create summary</button></div>
    </div>
    <h2>Summaries</h2><div id="jobs"><p class="muted">Loading...</p></div>`, user, "lecturer", "courses");
  document.getElementById("back").onclick = back;

  const text = document.getElementById("stext");
  const count = () => { document.getElementById("scount").textContent = text.value ? `${text.value.length.toLocaleString()} characters` : ""; };
  text.oninput = count;
  document.getElementById("sfile").onchange = async (e) => { const f = e.target.files[0]; if (f) { text.value = await f.text(); count(); } };

  document.getElementById("screate").onclick = (e) => {
    const err = document.getElementById("serr"); err.textContent = "";
    if (text.value.trim().length < 50) { err.textContent = "The text is too short."; return; }
    e.target.disabled = true; e.target.textContent = "Sent. You can leave this page.";
    createSummaryJob({ courseId: course.id, title: document.getElementById("stitle").value.trim(), text: text.value })
      .catch((error) => { if (error.code !== "functions/deadline-exceeded") err.textContent = error.message; });   // the job list shows the real state
    text.value = ""; count();
    setTimeout(() => { e.target.disabled = false; e.target.textContent = "Create summary"; }, 4000);
  };

  let open = null, jobs = [];
  const render = () => {
    document.getElementById("jobs").innerHTML = jobs.length ? jobs.map((j) => `
      <div class="card">
        <div style="display:flex;gap:.6rem;align-items:center;flex-wrap:wrap"><h3 style="margin:0">${esc(j.title)}</h3>${pill(j.status)}
          <span class="muted">${timeOf(j.createdAt)}</span></div>
        ${j.status === "running" || j.status === "waiting" ? `<p class="hint" style="margin-top:.6rem">${esc(j.progress || "")}...</p>` : ""}
        ${j.status === "failed" ? `<p class="error" style="margin-top:.6rem">${esc(j.error || "Failed.")}</p>` : ""}
        ${j.status === "done" ? `<div class="actions"><button data-open="${esc(j.id)}">${open === j.id ? "Hide" : "View"}</button>
          <button data-dl="${esc(j.id)}">Download (.md)</button></div>` : ""}
        ${open === j.id && j.result ? `<div style="margin-top:1rem">${resultHtml(j.result)}</div>` : ""}
      </div>`).join("") : '<div class="card"><p class="muted">No summaries yet.</p></div>';
  };
  document.getElementById("jobs").onclick = (e) => {
    const o = e.target.closest("[data-open]")?.dataset.open, d = e.target.closest("[data-dl]")?.dataset.dl;
    if (o) { open = open === o ? null : o; render(); }
    if (d) { const j = jobs.find((x) => x.id === d); downloadCsv(`${j.title.replace(/[^\w\- ]+/g, "").trim() || "summary"}.md`, summaryToMarkdown(j.title, j.result), "text/markdown;charset=utf-8"); }
  };
  watchers.push(watchSummaryJobs(course.id, (list) => { jobs = list; render(); }));
}
