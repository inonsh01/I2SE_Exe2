import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRepoUrl, parseRepoList, isRelevantPath, selectFiles } from "./repo.js";

test("repository links in the usual forms are understood", () => {
  for (const u of ["https://github.com/a/b", "http://github.com/a/b/", "https://www.github.com/a/b.git", "github.com/a/b/tree/main/src", "https://github.com/a/b?tab=readme"]) {
    assert.deepEqual(parseRepoUrl(u), { owner: "a", repo: "b" }, u);
  }
  assert.deepEqual(parseRepoUrl("https://github.com/a-b/my.repo_1"), { owner: "a-b", repo: "my.repo_1" });
});

test("other links are refused", () => {
  for (const u of ["https://gitlab.com/a/b", "https://github.com/a", "hello", "", null]) assert.equal(parseRepoUrl(u), null, String(u));
});

test("a list can have e-mails, blank lines, duplicates and bad lines", () => {
  const text = `
    https://github.com/a/one
    Dana@Mail.com https://github.com/b/two
    avi@mail.com,https://github.com/c/three.git
    https://github.com/A/ONE
    not a link
  `;
  const r = parseRepoList(text);
  assert.deepEqual(r.items.map((i) => [i.owner, i.repo, i.email]), [["a", "one", null], ["b", "two", "dana@mail.com"], ["c", "three", "avi@mail.com"]]);
  assert.deepEqual(r.skipped, ["not a link"]);
});

test("the list is cut at the maximum and says so", () => {
  const text = Array.from({ length: 5 }, (_, i) => `https://github.com/a/r${i}`).join("\n");
  const r = parseRepoList(text, 3);
  assert.equal(r.items.length, 3);
  assert.equal(r.tooMany, true);
});

test("code and documents are relevant, libraries, locks and images are not", () => {
  for (const p of ["README.md", "src/app.js", "tests/a.test.py", "Makefile", "docs/design.md"]) assert.equal(isRelevantPath(p), true, p);
  for (const p of ["node_modules/x/index.js", "dist/app.js", "package-lock.json", "logo.png", "app.min.js", "build/out.js", "yarn.lock"]) assert.equal(isRelevantPath(p), false, p);
});

test("selection puts README and docs first, then tests, and respects the budget", () => {
  const f = (path, n) => ({ path, text: "x".repeat(n) });
  const files = [f("src/big.js", 500), f("src/small.js", 100), f("tests/a.test.js", 100), f("README.md", 100), f("node_modules/z.js", 10), f("logo.png", 10)];
  assert.deepEqual(selectFiles(files).map((x) => x.path), ["README.md", "tests/a.test.js", "src/small.js", "src/big.js"]);
  assert.deepEqual(selectFiles(files, { budgetChars: 350 }).map((x) => x.path), ["README.md", "tests/a.test.js", "src/small.js"]);
});

test("a long file is cut and marked", () => {
  const r = selectFiles([{ path: "a.js", text: "y".repeat(50) }], { maxPerFile: 20 });
  assert.equal(r[0].text.length, 20);
  assert.equal(r[0].truncated, true);
});
