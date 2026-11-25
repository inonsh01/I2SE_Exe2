import { esc, showError, timeOf, friendlyError } from "./ui.js";
import { percent, winners } from "./pollMath.js";
import {
  createPoll, votePoll, closePoll, watchPolls, watchAllResults, watchResult, watchMyVotes, getPollHistory,
  POLL_MAX_OPTIONS, POLL_MIN_OPTIONS,
} from "./polls.js";
import { watchLatestSession } from "./comments.js";

/** Bars for the answers of one poll. `mine` is the answer the student chose, if any. */
function bars(poll, result, mine) {
  const counts = result?.counts ?? {}, total = result?.total ?? 0, top = winners(poll.options, counts);
  return poll.options.map((o) => {
    const n = counts[o.id] ?? 0, pct = percent(n, total);
    return `<div class="pbar ${top.includes(o.id) ? "top" : ""}">
      <div class="fill" style="width:${pct}%"></div>
      <span class="label">${esc(o.text)}${mine === o.id ? " ✔" : ""}</span><span class="num">${n} · ${pct}%</span></div>`;
  }).join("") + `<p class="hint" style="margin-top:.5rem">${total} vote${total === 1 ? "" : "s"}</p>`;
}

// ---------- Lecturer: create, watch live, close ----------
export function mountLecturerPolls(box, course, sessionId) {
  let polls = [], results = {};
  const render = () => {
    const active = polls.find((p) => p.status === "active");
    const closed = polls.filter((p) => p.status === "closed");
    box.innerHTML = `<h3>📊 Polls</h3>
      ${active ? `<div class="pollbox"><strong>${esc(active.question)}</strong>${bars(active, results[active.id])}
          <div class="actions"><button id="closepoll" class="primary">Close poll</button></div></div>`
        : `<div id="newpoll"></div>`}
      ${closed.length ? `<h3 style="margin-top:1.4rem">This lecture's polls</h3>${closed.map((p) =>
        `<div class="pollbox"><strong>${esc(p.question)}</strong>${bars(p, results[p.id])}</div>`).join("")}` : ""}`;
    document.getElementById("closepoll")?.addEventListener("click", (e) => {
      e.target.disabled = true; closePoll({ courseId: course.id, sessionId, pollId: active.id }).catch(showError);
    });
    if (!active) pollForm(document.getElementById("newpoll"));
  };

  let draft = { question: "", options: ["", ""] };            // kept while the screen refreshes
  function pollForm(el) {
    const draw = () => {
      el.innerHTML = `<label class="field">Question<input id="pq" maxlength="200" value="${esc(draft.question)}" placeholder="For example: Is the pace OK?"></label>
        ${draft.options.map((t, i) => `<label class="field">Answer ${i + 1}<input data-opt="${i}" maxlength="80" value="${esc(t)}"></label>`).join("")}
        <p id="perr" class="error"></p>
        <div class="actions">
          ${draft.options.length < POLL_MAX_OPTIONS ? '<button id="addopt">＋ Add answer</button>' : ""}
          ${draft.options.length > POLL_MIN_OPTIONS ? '<button id="rmopt">Remove last</button>' : ""}
          <button id="launch" class="primary">Launch poll</button></div>`;
      const sync = () => {
        draft.question = document.getElementById("pq").value;
        el.querySelectorAll("[data-opt]").forEach((i) => { draft.options[+i.dataset.opt] = i.value; });
      };
      el.oninput = sync;
      document.getElementById("addopt")?.addEventListener("click", () => { sync(); draft.options.push(""); draw(); });
      document.getElementById("rmopt")?.addEventListener("click", () => { sync(); draft.options.pop(); draw(); });
      document.getElementById("launch").onclick = async (e) => {
        sync();
        e.target.disabled = true; document.getElementById("perr").textContent = "";
        try {
          await createPoll({ courseId: course.id, sessionId, question: draft.question, options: draft.options });
          draft = { question: "", options: ["", ""] };
        } catch (err) { document.getElementById("perr").textContent = friendlyError(err); e.target.disabled = false; }
      };
    };
    draw();
  }

  const stops = [
    watchPolls(course.id, sessionId, (list) => { polls = list; render(); }),
    watchAllResults(course.id, sessionId, (r) => { results = r; render(); }),
  ];
  render();
  return () => stops.forEach((f) => f());
}

// ---------- Student: vote, then see results after the poll is closed ----------
export function mountStudentPolls(box, user, course) {
  let stops = [], session = null;
  const stopAll = () => { stops.forEach((f) => f()); stops = []; };

  const show = (s) => {
    stopAll(); session = s;
    if (!s) { box.hidden = true; return; }
    let polls = [], votes = new Map(); const results = new Map(), resultStops = new Map();
    const render = () => {
      const active = polls.find((p) => p.status === "active");
      const closed = polls.filter((p) => p.status === "closed" && results.get(p.id));
      box.hidden = !active && !closed.length;
      box.innerHTML = `<h3>📊 ${active ? "Poll" : "Poll results"}</h3>
        ${active ? `<div class="pollbox"><strong>${esc(active.question)}</strong>
          ${votes.has(active.id)
            ? `<p class="ok-text" style="margin-top:.6rem">✔ Your vote is recorded. Results appear when the lecturer closes the poll.</p>`
            : `<div class="votes">${active.options.map((o) => `<button class="votebtn" data-poll="${esc(active.id)}" data-opt="${esc(o.id)}">${esc(o.text)}</button>`).join("")}</div>`}
          </div>` : ""}
        ${closed.map((p) => `<div class="pollbox"><strong>${esc(p.question)}</strong>${bars(p, results.get(p.id), votes.get(p.id))}</div>`).join("")}`;
    };
    box.onclick = async (e) => {
      const b = e.target.closest(".votebtn"); if (!b) return;
      box.querySelectorAll(".votebtn").forEach((x) => { x.disabled = true; });
      try { await votePoll({ courseId: course.id, sessionId: s.id, pollId: b.dataset.poll, optionId: b.dataset.opt }); }
      catch (err) { alert(friendlyError(err)); box.querySelectorAll(".votebtn").forEach((x) => { x.disabled = false; }); }
    };
    stops = [
      watchPolls(course.id, s.id, (list) => {
        polls = list;
        for (const p of list) {          // a student may read a result only when its poll is closed
          if (p.status === "closed" && !resultStops.has(p.id)) {
            resultStops.set(p.id, watchResult(course.id, s.id, p.id, (r) => { r ? results.set(p.id, r) : results.delete(p.id); render(); }));
          }
        }
        render();
      }),
      watchMyVotes(course.id, s.id, user.uid, (m) => { votes = m; render(); }),
      () => resultStops.forEach((f) => f()),
    ];
  };
  const stopSession = watchLatestSession(course.id, (s) => { if (!session || !s || s.id !== session.id) show(s); });
  return () => { stopSession(); stopAll(); };
}

// ---------- Lecturer: history of all polls, grouped by lecture ----------
export async function renderPollHistory(box, course) {
  box.innerHTML = '<h3>History</h3><p class="muted">Loading...</p>';
  try {
    const groups = await getPollHistory(course.id);
    box.innerHTML = `<h3>History</h3><p class="muted">All polls of this course, grouped by lecture.</p>` + (groups.length ? groups.map((g) => `
      <div style="margin-top:1.2rem"><strong>${esc(g.session.title)}</strong>
        <span class="muted">${g.session.openedAt?.toDate?.().toLocaleDateString("en-GB") ?? ""}</span>
        ${g.polls.map((p) => `<div class="pollbox"><strong>${esc(p.question)}</strong> <span class="muted">${p.status === "active" ? "(still open)" : timeOf(p.closedAt)}</span>${bars(p, p.result)}</div>`).join("")}
      </div>`).join("") : '<p class="muted">No polls yet.</p>');
  } catch (e) { box.innerHTML = `<h3>History</h3><p class="error">${esc(friendlyError(e))}</p>`; }
}
