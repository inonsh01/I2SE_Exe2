// Pure helpers for showing poll results.

/** Share of one answer in percent, rounded. 0 when nobody voted. */
export const percent = (count, total) => (total > 0 ? Math.round((count / total) * 100) : 0);

/** The ids of the answers with the most votes (more than one when tied). Empty when nobody voted. */
export function winners(options, counts) {
  const max = Math.max(0, ...options.map((o) => counts?.[o.id] ?? 0));
  return max === 0 ? [] : options.filter((o) => (counts?.[o.id] ?? 0) === max).map((o) => o.id);
}
