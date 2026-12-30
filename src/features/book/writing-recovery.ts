/**
 * A recovery copy with every unprocessed draft beside the session's own
 * content. Drafts that are undefined are left out; with none, the session's
 * copy is returned unchanged.
 */
export function withUnprocessedDrafts(
  recovery: string,
  drafts: Record<string, unknown>,
): string {
  const present = Object.entries(drafts).filter(
    ([, draft]) => draft !== undefined,
  );
  if (!present.length) return recovery;
  return JSON.stringify(
    { ...JSON.parse(recovery), ...Object.fromEntries(present) },
    null,
    2,
  );
}
