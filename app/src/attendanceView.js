import { esc, timeOf, showError, badge } from "./ui.js";
import { closeAttendance } from "./sessions.js";
import { openAttendance, getCode, overrideStatus, watchAttendance, watchPings, watchPingAnswers } from "./attendance.js";
import { getLocation } from "./location.js";
import { buildRows, toCsv, downloadCsv } from "./exportCsv.js";

let courseMembers = [];
let livePing = { pings: [], answers: [] };   // check-ins of the running lecture, for the export
export const setCourseMembers = (m) => { courseMembers = m; };

const exportName = (session) => `attendance-${(session.openedAt?.toDate?.() ?? new Date()).toISOString().slice(0, 10)}.csv`;
export const exportFile = (session, records, ping) => downloadCsv(exportName(session), toCsv(buildRows(records, courseMembers), ping));

/** Shows the automatic check-ins ("maniac mode") of the running lecture. Returns a stop function. */
export function pingCard(box, course, session) {
  livePing = { pings: [], answers: [] };
  if (!session.pingScheduled) { box.hidden = true; return () => {}; }
  box.hidden = false;
  let pings = [], answers = [], confirmed = 0;
  const render = () => {
    const last3 = pings.slice(-3).reverse();
    box.innerHTML = `<h3>🔁 Check-ins</h3>
      <p>${pings.length} sent. Every ${session.pingIntervalMin} minute${session.pingIntervalMin === 1 ? "" : "s"}${session.pingIntervalMin === 1 ? " (developer mode)" : ""}. Next one at <strong>${timeOf(session.nextPingAt)}</strong>.</p>
      ${last3.length ? `<table>${last3.map((p) => {
        const got = answers.filter((a) => a.pingId === p.id);
        const ok = got.filter((a) => a.status === "VERIFIED").length;
        return `<tr><td>Check-in ${p.number}</td><td class="muted">${timeOf(p.createdAt)}</td>
          <td>${got.length} of ${confirmed} answered</td><td class="muted">${ok} verified</td></tr>`;
      }).join("")}</table>` : '<p class="hint">Students who confirmed attendance get a short "are you still here?" prompt. They answer with location only.</p>'}`;
  };
  const stops = [
    watchPings(course.id, session.id, (list) => { pings = list; livePing.pings = list; render(); }),
    watchPingAnswers(course.id, session.id, (list) => { answers = list; livePing.answers = list; render(); }),
    watchAttendance(course.id, session.id, (list) => { confirmed = list.length; render(); }),
  ];
  render();
  return () => stops.forEach((f) => f());
}

export function attendanceCard(box, course, session, setCleanup) {
  const open = !!session.attendanceOpen;
  const needCode = session.requireCode !== false;
  box.innerHTML = `<h3>✅ Attendance</h3>
    ${open ? (needCode
      ? `<p>Alert sent. Show this code to the class.</p>
         <div id="code" class="bigcode">------</div><div class="bar"><div id="bar"></div></div>`
      : `<p>Alert sent. Students confirm with one tap, no code. Location is still checked.</p>`)
    : `<p>Students of the course get a prompt on their screen. Your location is used to check that they are in the room.</p>
      <div class="actions"><button id="alert" class="primary">🔔 Send attendance alert</button></div>`}
    <p id="summary" class="hint" style="margin-top:1rem"></p>
    <div id="list"></div>
    <div class="actions"><button id="export">Export CSV</button>${open ? '<button id="closeatt">Close attendance</button>' : ""}</div>`;

  let records = [], timer = null;
  if (!open) {
    document.getElementById("alert").onclick = async (e) => {
      e.target.disabled = true; e.target.textContent = "Getting your location...";
      try {
        const location = await getLocation();
        e.target.textContent = "Sending...";
        await openAttendance({ courseId: course.id, sessionId: session.id, location });
      } catch (err) { showError(err); }
    };
  } else {
    document.getElementById("closeatt").onclick = (e) => { e.target.disabled = true; closeAttendance(course.id, session.id).catch(showError); };
  }
  if (open && needCode) {
    // The bar starts full at the moment a new code starts, and empties exactly when the code changes.
    const animateBar = (ms, total) => {
      const bar = document.getElementById("bar"); if (!bar) return;
      bar.style.transition = "none";
      bar.style.width = `${(ms / total) * 100}%`;
      void bar.offsetWidth;                               // apply the start width before the animation
      bar.style.transition = `width ${ms}ms linear`;
      bar.style.width = "0%";
    };
    const refresh = async () => {
      const el = document.getElementById("code"); if (!el) return;
      try {
        const r = await getCode({ courseId: course.id, sessionId: session.id });
        el.textContent = r.code;
        animateBar(r.msLeft, r.periodSec * 1000);
        timer = setTimeout(refresh, r.msLeft + 150);
      } catch { el.textContent = "error"; timer = setTimeout(refresh, 3000); }
    };
    refresh();
  }

  const stopList = watchAttendance(course.id, session.id, (list) => {
    records = list;
    const count = (st) => list.filter((r) => r.status === st).length;
    document.getElementById("summary").innerHTML = `Confirmed students: <strong>${list.length}</strong>
      (verified ${count("VERIFIED")}, unverified ${count("UNVERIFIED_LOCATION")}, rejected ${count("REJECTED")})`;
    document.getElementById("list").innerHTML = list.length ? `<table>${list.map((r) => `
      <tr><td>${esc(r.name || r.email)}</td><td>${badge(r.status)}${r.overridden ? ' <span class="muted">manual</span>' : ""}</td>
        <td class="muted">${r.distanceM != null ? r.distanceM + " m" : ""}</td>
        <td><button data-uid="${esc(r.uid)}" data-st="VERIFIED" title="Approve">✔</button>
            <button data-uid="${esc(r.uid)}" data-st="REJECTED" title="Reject">✖</button></td></tr>`).join("")}</table>` : "";
  });
  document.getElementById("list").onclick = (e) => {
    const b = e.target.closest("button[data-uid]"); if (!b) return;
    b.disabled = true;
    overrideStatus({ courseId: course.id, sessionId: session.id, studentId: b.dataset.uid, status: b.dataset.st }).catch(showError);
  };
  document.getElementById("export").onclick = () => exportFile(session, records, livePing);
  setCleanup(() => { clearTimeout(timer); stopList(); });
}
