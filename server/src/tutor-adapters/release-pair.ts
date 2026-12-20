/** AC1 first releases append two adjacent album entries, A then B. A
 * revision appends just the revised sketch. After a course restart a
 * fresh pair can be appended to the same track. Read only through the
 * requested release, including its B side when the request names A. */
export interface AlbumSave {
  version: number;
  sketchId: string;
  sketchVersion: number;
}

export function releasePairAt(history: readonly AlbumSave[], wanted: number): [AlbumSave, AlbumSave] | null {
  let pair: [AlbumSave, AlbumSave] | null = null;
  for (let i = 0; i < history.length; i++) {
    const row = history[i];
    if (!row || row.version > wanted) break;
    if (pair?.some((side) => side.sketchId === row.sketchId)) {
      // Older drafts can occupy two different saves of the same sketch.
      // Never pick a side by guesswork when the two are indistinguishable.
      const shared = pair[0].sketchId === pair[1].sketchId;
      const side = pair.findIndex(
        (v) => v.sketchId === row.sketchId && (!shared || v.sketchVersion === row.sketchVersion),
      );
      if (side < 0) return null;
      pair[side] = row;
      if (row.version === wanted) return pair;
      continue;
    }
    const next = history[i + 1];
    if (
      !next ||
      next.version !== row.version + 1 ||
      pair?.some((v) => v.sketchId === next.sketchId) ||
      (row.sketchId === next.sketchId && row.sketchVersion === next.sketchVersion)
    )
      return null;
    pair = [row, next];
    if (wanted === row.version || wanted === next.version) return pair;
    i++;
  }
  return null;
}
