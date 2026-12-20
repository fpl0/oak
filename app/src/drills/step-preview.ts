import { notesPlan } from "./plans.ts";

/** Unscored models, independent of the next trial. Hold pitch, sound and
 * tempo fixed within a contrast. Two half steps reach the very same end. */
export function stepPreview(descending: boolean) {
  const pair = (first: number, direction: 1 | -1) => {
    const middle = first + direction;
    const end = first + 2 * direction;
    const clip = (name: string, notes: number[]) => {
      const example = notesPlan(notes);
      // Match the drill's fade between attacks, even across a quick replay.
      for (const e of example.events) e.value.cut = "oak:pit.steps";
      return { label: `${name} ${direction === 1 ? "up" : "down"}`, example, gapSec: 0.6 };
    };
    return {
      half: clip("Half step", [first, middle]),
      whole: clip("Whole step", [first, end]),
      between: clip("Two half steps", [first, middle, end]),
    };
  };
  return [pair(60, 1), pair(65, descending ? -1 : 1)] as const;
}
