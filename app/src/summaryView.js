import { esc, timeOf, friendlyError } from "./ui.js";
import { createSummaryJob, watchSummaryJobs } from "./summaries.js";
import { summaryToMarkdown } from "./summaryFormat.js";
import { downloadCsv } from "./exportCsv.js";
import { uploadRecording, MAX_MEDIA_MB } from "./mediaUpload.js";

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

export function mountSummaries(box, user, course) {
  box.innerHTML = `<h1>AI lecture summary</h1>
    <p class="sub">Give the lecture as text, as an audio or video file, or as a link. A recording is turned into a transcript first, then summarized. This happens in the background.</p>
    <div class="card">
      <label class="field">Title<input id="stitle" value="Lecture - ${new Date().toLocaleDateString("en-GB")}"></label>
      <div class="tabs" id="ssrc">
        <label class="check"><input type="radio" name="src" value="text" checked><span>Text</span></label>
        <label class="check"><input type="radio" name="src" value="file"><span>Audio or video file</span></label>
        <label class="check"><input type="radio" name="src" value="link"><span>Link</span></label>
      </div>
      <div id="src-text">
        <label class="field">Transcript<textarea id="stext" rows="8" placeholder="Paste the text of the lecture here"></textarea></label>
        <div class="actions" style="margin-top:0"><input type="file" id="sfile" accept=".txt,.vtt,.srt,.md,text/plain" style="max-width:none"><span id="scount" class="hint" style="align-self:center"></span></div>
      </div>
      <div id="src-file" hidden>
        <label class="field">Recording (audio or video, up to ${MAX_MEDIA_MB} MB)<input type="file" id="smedia" accept="audio/*,video/*"></label>
        <div class="bar" id="upbarbox" hidden><div id="upbar" style="width:0"></div></div>
        <p class="hint" id="uptext"></p>
      </div>
      <div id="src-link" hidden>
        <label class="field">Link<input id="slink" placeholder="https://www.youtube.com/watch?v=... or a direct link to an audio or video file"></label>
        <p class="hint">Public YouTube videos and public files work. A link that needs a sign-in (for example a private meeting recording) is not supported; download the recording and upload it as a file.</p>
      </div>
      <p class="hint" style="margin-top:1rem">The text or recording is sent to an external AI service (Google Gemini) to make the summary. Do not include material that must stay private. An uploaded recording is deleted after it is processed.</p>
      <p id="serr" class="error"></p>
      <div class="actions"><button id="screate" class="primary">Create summary</button></div>
    </div>
    <h2>Summaries</h2><div id="jobs"><p class="muted">Loading...</p></div>`;

  const text = document.getElementById("stext");
  const count = () => { document.getElementById("scount").textContent = text.value ? `${text.value.length.toLocaleString()} characters` : ""; };
  text.oninput = count;
  document.getElementById("sfile").onchange = async (e) => { const f = e.target.files[0]; if (f) { text.value = await f.text(); count(); } };

  const source = () => document.querySelector('input[name="src"]:checked').value;
  document.getElementById("ssrc").onchange = () => {
    for (const k of ["text", "file", "link"]) document.getElementById(`src-${k}`).hidden = source() !== k;
  };

  document.getElementById("screate").onclick = async (e) => {
    const err = document.getElementById("serr"); err.textContent = "";
    const base = { courseId: course.id, title: document.getElementById("stitle").value.trim() };
    const src = source();
    const send = (extra) => createSummaryJob({ ...base, ...extra })
      .catch((error) => { if (error.code !== "functions/deadline-exceeded") err.textContent = friendlyError(error); });   // the job list shows the real state
    const sent = () => { e.target.textContent = "Sent. You can leave this page."; setTimeout(() => { e.target.textContent = "Create summary"; }, 4000); };

    if (src === "text") {
      if (text.value.trim().length < 50) { err.textContent = "The text is too short."; return; }
      send({ text: text.value }); text.value = ""; count(); sent();
    } else if (src === "link") {
      const link = document.getElementById("slink").value.trim();
      if (!/^https?:\/\//i.test(link)) { err.textContent = "Enter a full link that starts with http."; return; }
      send({ link }); document.getElementById("slink").value = ""; sent();
    } else {
      const file = document.getElementById("smedia").files[0];
      if (!file) { err.textContent = "Choose an audio or video file."; return; }
      const bar = document.getElementById("upbar"), box2 = document.getElementById("upbarbox"), label = document.getElementById("uptext");
      box2.hidden = false; bar.style.width = "0";
      try {
        e.target.textContent = "Uploading...";
        const { path, mimeType } = await uploadRecording(file, course.id, user.uid, (p) => { bar.style.width = `${p}%`; label.textContent = `Uploading ${p}%`; });
        label.textContent = "Uploaded. The summary is being made in the background; you can leave this page.";
        document.getElementById("smedia").value = ""; box2.hidden = true;
        send({ storagePath: path, mimeType }); sent();
      } catch (error) { err.textContent = friendlyError(error); e.target.textContent = "Create summary"; box2.hidden = true; }
    }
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
          <button data-dl="${esc(j.id)}">Download summary (.md)</button>
          ${j.result?.transcript ? `<button data-tr="${esc(j.id)}">Download transcript (.txt)</button>` : ""}</div>` : ""}
        ${open === j.id && j.result ? `<div style="margin-top:1rem">${resultHtml(j.result)}</div>` : ""}
      </div>`).join("") : '<div class="card"><p class="muted">No summaries yet.</p></div>';
  };
  document.getElementById("jobs").onclick = (e) => {
    const o = e.target.closest("[data-open]")?.dataset.open, d = e.target.closest("[data-dl]")?.dataset.dl;
    if (o) { open = open === o ? null : o; render(); }
    const t = e.target.closest("[data-tr]")?.dataset.tr;
    if (t) { const j = jobs.find((x) => x.id === t); downloadCsv(`${j.title.replace(/[^\w\- ]+/g, "").trim() || "transcript"}.txt`, j.result.transcript + (j.result.transcriptCut ? "\n\n[The transcript was cut here because it is too long to store.]" : ""), "text/plain;charset=utf-8"); }
    if (d) { const j = jobs.find((x) => x.id === d); downloadCsv(`${j.title.replace(/[^\w\- ]+/g, "").trim() || "summary"}.md`, summaryToMarkdown(j.title, j.result), "text/markdown;charset=utf-8"); }
  };
  return watchSummaryJobs(course.id, (list) => { jobs = list; render(); });
}
