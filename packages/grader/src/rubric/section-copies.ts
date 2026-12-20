import type { NEvent } from "@oak/content-kit";
import type { SectionInfo } from "../types.ts";

// This is a minimum check on an arrangement, separate from the optional
// multi-axis contrast suggestion. Retain tiny gestures and sparse changes.
// Ignore source spellings, track labels, simultaneous-note order and rests
// represented as zero-gain notes. Compare what the grader actually heard.
function stroke(e: NEvent, bar: number) {
  const offset = (e.onset[0] - bar * e.onset[1]) / e.onset[1];
  const duration = e.clipDur ?? e.dur;
  return JSON.stringify([
    offset,
    duration[0] / duration[1],
    e.midi,
    e.cents ?? 0,
    e.s,
    e.bank,
    e.sampleN,
    e.gain,
    Object.entries(e.controls ?? {}).sort(([a], [b]) => a.localeCompare(b)),
  ]);
}

function span(s: SectionInfo) {
  const bars = s.bars === 1 ? `bar ${s.startBar + 1}` : `bars ${s.startBar + 1}–${s.startBar + s.bars}`;
  return `${s.tag} (${bars})`;
}

export function sectionCopy(
  events: readonly NEvent[],
  sections: readonly SectionInfo[],
  required: readonly string[],
  checkedBars?: number,
): string | null {
  const at = new Map<number, string[]>();
  for (const e of events) {
    if (e.gain <= 0) continue;
    const bar = Math.floor(e.onset[0] / e.onset[1]);
    const cell = at.get(bar) ?? [];
    cell.push(stroke(e, bar));
    at.set(bar, cell);
  }
  const stamps = new Map<number, string>();
  for (const [bar, cell] of at) stamps.set(bar, cell.sort().join("|"));
  const roles = required.map((id) => {
    const name = id.toLowerCase();
    return sections.filter((s) => s.label === name || s.tag === name);
  });
  const fingerprint = new Map<SectionInfo, string>();
  for (const s of roles.flat()) {
    if (checkedBars !== undefined && s.startBar + s.bars > checkedBars)
      return `Play through the ${span(s)} so Oak can compare all three sections.`;
    // Keep the length. An intentional extension or a shorter answer can
    // change the form. Never allocate in proportion to an untrusted bar count.
    const cells = [...stamps]
      .filter(([bar]) => bar >= s.startBar && bar < s.startBar + s.bars)
      .sort(([x], [y]) => x - y)
      .map(([bar, value]) => [bar - s.startBar, value]);
    fingerprint.set(s, JSON.stringify([s.bars, cells]));
  }
  for (const [i, group] of roles.entries()) {
    if (!group.length) continue;
    for (const [j, other] of roles.entries()) {
      if (i === j) continue;
      // A repeated chorus is fine, including a lifted last chorus. A lone
      // bridge copied from an earlier chorus still needs a musical change.
      const twins = group.map((s) => other.find((o) => o !== s && fingerprint.get(o) === fingerprint.get(s)));
      if (twins.some((x) => !x)) continue;
      const original = group[0],
        copy = twins[0];
      if (original && copy)
        return `The ${span(original)} repeats the ${span(copy)} exactly. Keep the hook if you like. Change a rhythm, a note or an instrument so a listener can hear the turn.`;
    }
  }
  return null;
}
