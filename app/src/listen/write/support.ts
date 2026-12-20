import type { WritingSupport } from "@oak/api";

// Writing studies use literal note patterns. Check this reading against
// the rendered first attack of every pitched take in pieces.test.ts.
export function openingNote(target: string): string | null {
  return target.match(/\bnote\("([^"]+)"/)?.[1]?.match(/\b[a-g][b#]?\d\b/)?.[0] ?? null;
}

const labels = {
  solo: "Solo",
  slow: "¾ speed",
  bar: "One bar at a time",
  tip: "Listening tip",
  example: "Example",
  correction: "Correction",
  keys: "Reference keys",
  cue: "Opening cue",
  rhythm: "Rhythm check",
  jump: "Pitch comparison",
} satisfies Record<WritingSupport, string>;

/** Only first-match evidence. Older drafts and dates never imply an unaided listen. */
export function supportSummary(used?: readonly WritingSupport[], mix: "band" | "loop" = "band") {
  if (!used) return null;
  if (!used.length)
    return mix === "loop"
      ? "Original speed, without tips or corrections"
      : "Full mix at the original speed, without tips or corrections";
  return (Object.keys(labels) as WritingSupport[])
    .filter((k) => used.includes(k))
    .map((k) => labels[k])
    .join(" · ");
}

export function nextListen(used?: readonly WritingSupport[]) {
  if (!used) return null;
  if (used.includes("example") || used.includes("tip"))
    return "Try writing the first beat before opening a hint.";
  if (used.includes("solo")) return "Follow the part in the full mix before using Solo.";
  if (used.includes("slow")) return "Tap the beat at the original speed before slowing down.";
  if (used.includes("bar")) return "Trace the whole line from memory before working bar by bar.";
  if (used.includes("cue")) return "Find a first note by ear before opening the cue.";
  if (used.includes("keys")) return "Imagine the first note, then check it on the keys.";
  if (used.includes("jump")) return "Imagine the second note of the jump before playing it on the keys.";
  if (used.includes("rhythm")) return "Tap once through the whole phrase before checking the rhythm.";
  if (used.includes("correction")) return "Play your line against the original before checking.";
  return "Can you still pick it out in the full mix?";
}

/** A correction shown after a complete draft is different from a tip
 * used to get started. Never assume an older draft was unaided. */
export function revisionHelp(first?: readonly WritingSupport[], match?: readonly WritingSupport[]) {
  if (!match || !first || first.some((x) => !match.includes(x))) return null;
  const added = match.filter((x) => !first.includes(x));
  return [
    first.length ? `First draft · ${supportSummary(first)}` : "First draft · No listening aids recorded",
    added.length ? `Added before matching · ${supportSummary(added)}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
