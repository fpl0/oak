/** A checkpoint can revisit two skills in the same family at different
 * levels. Keep the family-wide thresholds, but use the levels that actually
 * earned the result. The order of the questions must never decide it. */
export function checkpointLevel(
  current: number,
  open: number,
  marks: readonly { level: number; score: number }[],
): number {
  if (!marks.length) return current;
  const grouped = new Map<number, number[]>();
  const scores = [];
  for (const { level, score } of marks) {
    const group = grouped.get(level) ?? [];
    group.push(score);
    grouped.set(level, group);
    scores.push(score);
  }
  const mean = (values: number[]) => values.sort((a, b) => a - b).reduce((a, b) => a + b, 0) / values.length;
  const result = mean(scores);
  let next = current;
  for (const [level, group] of grouped) {
    if (result >= 0.85 && mean(group) >= 0.85) next = Math.max(next, Math.min(level, open));
    if (result < 0.6 && mean(group) < 0.6) next = Math.max(1, Math.min(next, level - 1));
  }
  return next;
}
