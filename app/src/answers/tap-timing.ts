import type { TapResult } from "@oak/pitch";

type Spacing = NonNullable<TapResult["spacing"]>;

/** Counts and gaps refer to the whole take, including every tap the grader could not pair. */
export function partialTakeLine(count: number, spacing?: Spacing): string {
  if (!spacing) return `You tapped ${count === 1 ? "once" : `${count} times`}.`;
  const tap = Math.round(spacing.tapMs);
  const target = Math.round(spacing.targetMs);
  return `Your ${count} taps averaged ${tap} ms apart. The target hits were ${target} ms apart.`;
}

export function spacingCue(spacing: Spacing, key?: string): string {
  const taps = key ? `Your ${key} taps` : "Your taps";
  const ratio = spacing.tapMs / spacing.targetMs;
  if (Math.abs(ratio * 2 - 1) <= 0.06)
    return `${taps} were about twice as fast as the target. Say “one and two and” at that pace. Tap every other count, just on the numbers.`;
  if (Math.abs(ratio / 2 - 1) <= 0.06)
    return `${taps} were about half as fast as the target. Fit one more tap halfway between each pair. Listen for that quicker pulse.`;
  return spacing.tapMs < spacing.targetMs
    ? `${taps} got earlier as you went. Leave a little more space between taps.`
    : `${taps} got later as you went. Bring the taps a little closer together.`;
}
