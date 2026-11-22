// Turns a summary into Markdown text, for download and copy. Pure function.

export function summaryToMarkdown(title, s) {
  const out = [`# ${title}`, ""];
  if (s.overview) out.push(s.overview, "");
  if (s.topics?.length) {
    out.push("## Main topics", "");
    for (const t of s.topics) {
      out.push(`### ${t.time ? `[${t.time}] ` : ""}${t.title}`);
      for (const p of t.points ?? []) out.push(`- ${p}`);
      out.push("");
    }
  }
  if (s.concepts?.length) { out.push("## Key concepts", ""); for (const c of s.concepts) out.push(`- **${c.term}**: ${c.explanation}`); out.push(""); }
  if (s.questions?.length) { out.push("## Questions asked in class", ""); for (const q of s.questions) out.push(`- **${q.question}**`, `  ${q.answer}`); out.push(""); }
  if (s.tasks?.length) { out.push("## Tasks and homework", ""); for (const t of s.tasks) out.push(`- ${t}`); out.push(""); }
  return out.join("\n").trimEnd() + "\n";
}
