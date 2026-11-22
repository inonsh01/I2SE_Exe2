// Pure sorting for the comment list.

/** mode "new": newest first. mode "likes": most liked first, newest first among equal likes. */
export function sortComments(list, mode) {
  const time = (c) => c.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER;   // a comment still being sent counts as newest
  const byNew = (a, b) => time(b) - time(a);
  return [...list].sort(mode === "likes" ? (a, b) => (b.likeCount - a.likeCount) || byNew(a, b) : byNew);
}
