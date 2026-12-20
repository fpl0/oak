import type { FormViewSection } from "./form-view.ts";

export type Boundary = Pick<FormViewSection, "text" | "startBar" | "bars" | "label">;

/** Two bars on either side at most. A short introduction or a one-bar
 * ending stays inside its own section. Preserve the full piece’s bar numbers. */
export function transitions(sections: readonly Boundary[], bars: number) {
  return sections.flatMap((next, i) => {
    const prev = sections[i - 1];
    if (
      !prev ||
      next.startBar !== prev.startBar + prev.bars ||
      next.startBar >= bars ||
      prev.bars < 1 ||
      next.bars < 1
    )
      return [];
    const from = next.startBar - Math.min(2, prev.bars);
    const end = Math.min(bars, next.startBar + Math.min(2, next.bars));
    return [
      {
        from,
        bars: end - from,
        at: next.startBar + 1,
        label: next.label,
        text: `${prev.text} → ${next.text} · bars ${from + 1}–${end}`,
        cue: `What tells you the ${next.text.toLowerCase()} has arrived? Listen for a change in the tune, the beat or who is playing.`,
      },
    ];
  });
}
export type Transition = ReturnType<typeof transitions>[number];
