const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;

/** Scores of a batch as CSV: one row per repository, one column per criterion. */
export function reviewsToCsv(batch, reviews) {
  const names = (batch.criteria ?? []).map((c) => c.name);
  const head = ["Repository", "Student email", "Status", "Total", ...names, "Summary", "Error"];
  const rows = [...reviews].sort((a, b) => (b.result?.total ?? -1) - (a.result?.total ?? -1)).map((r) => [
    r.repoUrl, r.studentEmail ?? "", r.status, r.result?.total ?? "",
    ...names.map((n) => r.result?.scores?.find((s) => s.criterion === n)?.score ?? ""),
    r.result?.summary ?? "", r.error ?? "",
  ].map(cell).join(","));
  return "﻿" + [head.map(cell).join(","), ...rows].join("\r\n");
}

/** "Better than 63% of the class" in words, for the student card. */
export function standingText(anon) {
  if (!anon) return "";
  return `Rank ${anon.rank} of ${anon.ofCount} · class average ${anon.average}`;
}
