// Reading a class list (from Moodle or similar) and merging it with the students who joined.
const HEADERS = {
  first: ["שם פרטי", "first name", "firstname", "given name"],
  last: ["שם משפחה", "last name", "lastname", "surname", "family name"],
  name: ["שם", "name", "full name", "שם מלא"],
  email: ['דוא"ל', "דואל", "דוא״ל", "אימייל", "אי-מייל", "מייל", "email", "e-mail", "mail", "email address"],
  group: ["קבוצות", "קבוצה", "group", "groups"],
};
const norm = (v) => String(v ?? "").trim().toLowerCase().replace(/[‎‏]/g, "");
const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

/** Simple CSV reader (quotes and commas inside quotes). */
export function parseCsv(text) {
  const rows = []; let row = [], cur = "", q = false;
  const s = String(text).replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((x) => String(x).trim()));
}

/** rows = array of arrays, first row is the header. Returns { students, skipped, columns }. */
export function parseRoster(rows) {
  if (!rows?.length) return { students: [], skipped: [], columns: {} };
  const head = rows[0].map(norm);
  const find = (key) => head.findIndex((h) => HEADERS[key].includes(h));
  const col = { first: find("first"), last: find("last"), name: find("name"), email: find("email"), group: find("group") };
  if (col.email < 0) {                                  // no recognised header: the column where most cells look like e-mails
    const body = rows.slice(1);
    let best = -1, bestN = 0;
    for (let c = 0; c < head.length; c++) { const n = body.filter((r) => EMAIL.test(String(r[c] ?? "").trim())).length; if (n > bestN) { best = c; bestN = n; } }
    col.email = best;
  }
  if (col.email < 0) return { students: [], skipped: [], columns: col, error: "No e-mail column was found." };

  const students = [], skipped = [], seen = new Set();
  for (const r of rows.slice(1)) {
    const email = String(r[col.email] ?? "").trim().toLowerCase();
    const first = col.first >= 0 ? String(r[col.first] ?? "").trim() : "", last = col.last >= 0 ? String(r[col.last] ?? "").trim() : "";
    const name = (`${first} ${last}`.trim() || (col.name >= 0 ? String(r[col.name] ?? "").trim() : ""));
    if (!EMAIL.test(email)) { skipped.push(name || email || "(empty row)"); continue; }
    if (seen.has(email)) continue;
    seen.add(email);
    const group = col.group >= 0 ? String(r[col.group] ?? "").trim() : "";
    students.push({ email, name, group });
  }
  return { students, skipped, columns: col };
}

/**
 * The class as the lecturer sees it: students who joined, plus roster students who did not join yet.
 * A joined student is matched to the roster by e-mail and takes the roster's name (the Google name can differ).
 */
export function mergeMembers(joined, roster) {
  const byEmail = new Map(roster.map((s) => [s.email, s]));
  const joinedEmails = new Set();
  const members = joined.map((m) => {
    const email = String(m.email ?? "").toLowerCase(), r = byEmail.get(email);
    if (r) joinedEmails.add(email);
    return r ? { ...m, name: r.name || m.name, group: r.group, inRoster: true } : { ...m, inRoster: false };
  });
  for (const r of roster) if (!joinedEmails.has(r.email)) members.push({ id: `roster:${r.email}`, name: r.name, email: r.email, group: r.group, inRoster: true, notJoined: true });
  return members;
}
