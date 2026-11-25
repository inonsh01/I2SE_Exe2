import { esc, timeOf, friendlyError } from "./ui.js";
import { createReviewBatch, runReviews, watchBatches, watchBatchReviews, watchMyReviews } from "./reviews.js";
import { reviewsToCsv, standingText } from "./reviewMath.js";
import { downloadCsv } from "./exportCsv.js";

const DEFAULT_CRITERIA = "Requirements are met: 4\nCode quality and structure: 3\nTests: 2\nDocumentation: 1";
const STATE = { waiting: ["Waiting", "muted"], running: ["Working...", "warn"], done: ["Done", "ok"], failed: ["Failed", "bad"] };
const pill = (st) => `<span class="pill ${STATE[st]?.[1] ?? "muted"}">${STATE[st]?.[0] ?? st}</span>`;
const list = (items) => (items?.length ? `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "");

function reviewDetails(r) {
  const x = r.result;
  return `<p>${esc(x.summary)}</p>
    <table class="table"><thead><tr><th>Criterion</th><th>Score</th><th>Comment</th></tr></thead><tbody>
    ${x.scores.map((s) => `<tr><td>${esc(s.criterion)} <span class="muted">×${s.weight}</span></td><td>${s.score ?? "-"}</td><td>${esc(s.comment)}</td></tr>`).join("")}
    </tbody></table>
    ${x.strengths.length ? `<h3 style="margin-top:1rem">Strengths</h3>${list(x.strengths)}` : ""}
    ${x.improvements.length ? `<h3 style="margin-top:1rem">To improve</h3>${list(x.improvements)}` : ""}
    <p class="hint">Written by AI (${esc(x.model || "")}) from ${x.filesRead} of ${x.filesTotal} files. Check it before you rely on it.</p>`;
}

function comparisonHtml(b) {
  const s = b.stats, c = b.comparison;
  return `${s ? `<p>${s.count} reviewed · average <strong>${s.average}</strong> · median ${s.median} · lowest ${s.min} · highest ${s.max}</p>` : ""}
    ${c ? `<p>${esc(c.overview)}</p>
      ${c.commonStrengths.length ? `<h3>Common strengths</h3>${list(c.commonStrengths)}` : ""}
      ${c.commonIssues.length ? `<h3>Common issues</h3>${list(c.commonIssues)}` : ""}
      ${c.teachingTips.length ? `<h3>Worth repeating in class</h3>${list(c.teachingTips)}` : ""}` : ""}`;
}

export function mountHomework(box, user, course) {
  box.innerHTML = `<h1>Homework review</h1>
    <p class="sub">Give the assignment and a list of GitHub repositories. The AI reviews each one against your criteria and compares the class.</p>
    <div class="card">
      <label class="field">Title<input id="htitle" value="Homework - ${new Date().toLocaleDateString("en-GB")}"></label>
      <label class="field">Assignment text<textarea id="hassign" rows="4" placeholder="What the students were asked to build"></textarea></label>
      <label class="field">Criteria (one per line, "name: weight")<textarea id="hcrit" rows="4">${DEFAULT_CRITERIA}</textarea></label>
      <label class="field">Repositories (one per line; add the student's e-mail before the link so they can see their own review)
        <textarea id="hrepos" rows="6" placeholder="dana@mail.com https://github.com/dana/project&#10;https://github.com/avi/project"></textarea></label>
      <div class="actions" style="margin-top:0"><input type="file" id="hfile" accept=".txt,.csv,text/plain" style="max-width:none"></div>
      <p class="hint" style="margin-top:1rem">Public repositories only. Their code is sent to an external AI service (Google Gemini).</p>
      <p id="herr" class="error"></p>
      <div class="actions"><button id="hgo" class="primary">Start review</button></div>
    </div>
    <h2>Reviews</h2><div id="batches"><p class="muted">Loading...</p></div>`;

  const repos = document.getElementById("hrepos");
  document.getElementById("hfile").onchange = async (e) => { const f = e.target.files[0]; if (f) repos.value = await f.text(); };

  const running = new Set();                       // batches this screen is driving
  const drive = async (batchId) => {
    if (running.has(batchId)) return;
    running.add(batchId);
    try {
      for (let again = true; again;) {
        try { again = (await runReviews({ courseId: course.id, batchId })).remaining > 0; }
        catch (e) { if (e.code !== "functions/deadline-exceeded") throw e; }   // the live list shows the real state
      }
    } catch (e) { document.getElementById("herr").textContent = friendlyError(e); }
    finally { running.delete(batchId); render(); }
  };

  document.getElementById("hgo").onclick = async (e) => {
    const err = document.getElementById("herr"); err.textContent = "";
    e.target.disabled = true;
    try {
      const { batchId } = await createReviewBatch({
        courseId: course.id, title: document.getElementById("htitle").value.trim(), assignment: document.getElementById("hassign").value,
        criteria: document.getElementById("hcrit").value, repos: repos.value,
      });
      repos.value = ""; drive(batchId);
    } catch (error) { err.textContent = friendlyError(error); }
    e.target.disabled = false;
  };

  let batches = [], openId = null, reviews = [], stopReviews = () => {}, openReview = null;
  const render = () => {
    const el = document.getElementById("batches"); if (!el) return;
    el.innerHTML = batches.length ? batches.map((b) => {
      const p = b.progress ?? { total: 0, done: 0, failed: 0 }, finished = p.done + p.failed;
      const stuck = b.status !== "done" && !running.has(b.id);
      return `<div class="card">
        <div style="display:flex;gap:.6rem;align-items:center;flex-wrap:wrap"><h3 style="margin:0">${esc(b.title)}</h3>${pill(b.status)}
          <span class="muted">${timeOf(b.createdAt)} · ${finished}/${p.total}${p.failed ? ` · ${p.failed} failed` : ""}</span></div>
        ${b.status !== "done" ? `<progress max="${p.total}" value="${finished}" style="width:100%;margin-top:.6rem"></progress>` : ""}
        ${b.skipped?.length ? `<p class="hint">${b.skipped.length} line(s) were not GitHub links and were skipped.</p>` : ""}
        <div class="actions">${stuck ? `<button data-resume="${esc(b.id)}">Continue</button>` : ""}
          <button data-open="${esc(b.id)}">${openId === b.id ? "Hide" : "View"}</button>
          <button data-csv="${esc(b.id)}">Download scores (.csv)</button></div>
        ${openId === b.id ? batchBody(b) : ""}
      </div>`;
    }).join("") : '<div class="card"><p class="muted">No reviews yet.</p></div>';
  };
  const batchBody = (b) => {
    const rows = [...reviews].sort((x, y) => (y.result?.total ?? -1) - (x.result?.total ?? -1));
    return `<div style="margin-top:1rem">${b.status === "done" ? comparisonHtml(b) : ""}
      <table class="table"><thead><tr><th>Repository</th><th>Student</th><th>Status</th><th>Total</th><th></th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td>${esc(r.owner)}/${esc(r.repo)}</td><td>${esc(r.studentEmail ?? "")}</td><td>${pill(r.status)}${r.error ? `<br><span class="hint">${esc(r.error)}</span>` : ""}</td>
        <td>${r.result?.total ?? "-"}</td><td>${r.result ? `<button data-rev="${esc(r.id)}">${openReview === r.id ? "Hide" : "Details"}</button>` : ""}</td></tr>
        ${openReview === r.id && r.result ? `<tr><td colspan="5">${reviewDetails(r)}</td></tr>` : ""}`).join("")}
      </tbody></table></div>`;
  };

  document.getElementById("batches").onclick = (e) => {
    const t = (k) => e.target.closest(`[data-${k}]`)?.dataset[k];
    if (t("resume")) drive(t("resume"));
    if (t("open")) {
      const id = t("open"); stopReviews(); openId = openId === id ? null : id; reviews = []; openReview = null;
      if (openId) stopReviews = watchBatchReviews(course.id, openId, (l) => { reviews = l; render(); });
      render();
    }
    if (t("rev")) { openReview = openReview === t("rev") ? null : t("rev"); render(); }
    if (t("csv")) {
      const id = t("csv"), b = batches.find((x) => x.id === id);
      const go = (list) => downloadCsv(`${b.title.replace(/[^\w\- ]+/g, "").trim() || "review"}.csv`, reviewsToCsv(b, list));
      if (id === openId) go(reviews); else { const stop = watchBatchReviews(course.id, id, (l) => { stop(); go(l); }); }
    }
  };
  const stopBatches = watchBatches(course.id, (l) => { batches = l; render(); });
  return () => { stopBatches(); stopReviews(); };
}

/** The student's own finished reviews, with where they stand in the class (no names). */
export function mountStudentReviews(box, user, course) {
  return watchMyReviews(course.id, user.email, (list) => {
    box.hidden = !list.length;
    box.innerHTML = list.length ? `<h3>My homework review</h3>${list.map((r) => `
      <div style="margin-top:1rem"><strong>${esc(r.owner)}/${esc(r.repo)}</strong> · score <strong>${r.result.total}</strong>
        ${r.anon ? `<div class="hint">${esc(standingText(r.anon))}</div>` : ""}
        <div style="margin-top:.6rem">${reviewDetails(r)}</div></div>`).join("")}` : "";
  });
}
