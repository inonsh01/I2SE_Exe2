import { test } from "node:test";
import assert from "node:assert/strict";
import { summaryToMarkdown } from "./summaryFormat.js";

const full = {
  overview: "About graphs.",
  topics: [{ time: "00:10", title: "BFS", points: ["uses a queue", "visits by level"] }, { time: null, title: "DFS", points: [] }],
  concepts: [{ term: "Graph", explanation: "Nodes and edges." }],
  questions: [{ question: "Is BFS faster?", answer: "Depends on the graph." }],
  tasks: ["Implement BFS"],
};

test("all sections appear, with time stamps when they exist", () => {
  const md = summaryToMarkdown("Lecture 5", full);
  assert.ok(md.startsWith("# Lecture 5"));
  for (const part of ["About graphs.", "### [00:10] BFS", "- uses a queue", "### DFS", "- **Graph**: Nodes and edges.", "- **Is BFS faster?**", "- Implement BFS"]) {
    assert.ok(md.includes(part), part);
  }
});

test("empty sections are left out", () => {
  const md = summaryToMarkdown("T", { overview: "x", topics: [], concepts: [], questions: [], tasks: [] });
  assert.ok(!md.includes("##"));
});
