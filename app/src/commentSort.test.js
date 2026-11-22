import { test } from "node:test";
import assert from "node:assert/strict";
import { sortComments } from "./commentSort.js";

const at = (ms) => ({ toMillis: () => ms });
const list = [
  { id: "a", createdAt: at(1000), likeCount: 5 },
  { id: "b", createdAt: at(3000), likeCount: 0 },
  { id: "c", createdAt: at(2000), likeCount: 5 },
  { id: "d", createdAt: null, likeCount: 0 },          // still being sent
];

test("newest first, a comment being sent is on top", () =>
  assert.deepEqual(sortComments(list, "new").map((c) => c.id), ["d", "b", "c", "a"]));

test("most liked first, newest first among equal likes", () =>
  assert.deepEqual(sortComments(list, "likes").map((c) => c.id), ["c", "a", "d", "b"]));

test("the original list is not changed", () => {
  const copy = [...list]; sortComments(list, "likes");
  assert.deepEqual(list, copy);
});
