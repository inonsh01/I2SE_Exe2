// Builds the attendance file. UTF-8 BOM at the start lets Excel show Hebrew correctly.
const STATUS_TEXT = {
  VERIFIED: "Verified", UNVERIFIED_LOCATION: "Unverified location",
  REJECTED: "Rejected", NOT_CONFIRMED: "Not confirmed",
};
const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const timeText = (ts) => (ts?.toDate ? ts.toDate().toLocaleString("en-GB") : "");

/** One row per course member: records of the session plus members who did not confirm. */
export function buildRows(records, members) {
  const byId = new Map(records.map((r) => [r.uid, r]));
  const rows = members.map((m) => {
    const r = byId.get(m.id);
    return r ? { ...r } : { uid: m.id, name: m.name, email: m.email, status: "NOT_CONFIRMED", codeOk: false };
  });
  for (const r of records) if (!members.some((m) => m.id === r.uid)) rows.push({ ...r });
  return rows.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
}

/** The attendance table as rows of text (the first row is the header). ping = { pings: [{id, number, createdAt}], answers: [{pingId, uid, status}] }. One column per check-in. */
export function toTable(rows, ping = { pings: [], answers: [] }) {
  const answer = new Map(ping.answers.map((a) => [`${a.pingId}_${a.uid}`, a.status]));
  const head = ["Name", "Email", "Status", "Confirmed at", "Distance (m)", "Manual decision",
    ...ping.pings.map((p) => `Check-in ${p.number} (${timeText(p.createdAt).slice(-8, -3)})`), "Notes"];
  const lines = rows.map((r) => [
    r.name, r.email, STATUS_TEXT[r.status] ?? r.status, timeText(r.confirmedAt),
    r.distanceM ?? "", r.overridden ? "yes" : "",
    ...ping.pings.map((p) => r.status === "NOT_CONFIRMED" ? "" : (STATUS_TEXT[answer.get(`${p.id}_${r.uid}`)] ?? "No answer")),
    r.note ?? "",
  ].map((v) => String(v ?? "")));
  return [head, ...lines];
}

export function toCsv(rows, ping) {
  return "\ufeff" + toTable(rows, ping).map((line) => line.map(cell).join(",")).join("\r\n");
}

export function downloadCsv(filename, text, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}
