import type { ViewEvent } from "../workbench/model.ts";

function writtenName(e: ViewEvent): string {
  if (!e.label) return e.s ?? e.drum ?? e.track;
  const pitch = e.label.display;
  if (e.chordTone && e.chordSymbol) return `${pitch} (${e.chordTone.label} of ${e.chordSymbol})`;
  if (e.nScale && e.label.degree) return `${pitch} (degree ${e.label.degree.label})`;
  return pitch;
}

/** One onset can be a whole chord or several drums. Report the score, not a
 * loudness estimate, and never compare a free attempt with an answer string. */
export function readBar(events: readonly ViewEvent[], track: string, bar: number, tool: string) {
  const starts = new Map<number, ViewEvent[]>();
  for (const e of events) {
    if (e.track !== track || e.bar !== bar || e.gain <= 0) continue;
    const together = starts.get(e.onset) ?? [];
    together.push(e);
    starts.set(e.onset, together);
  }
  const attacks = [...starts.keys()]
    .sort((a, b) => a - b)
    .map((onset) => {
      const group = starts.get(onset) ?? [];
      const notes = group.sort((a, b) => (a.midi ?? 0) - (b.midi ?? 0));
      return {
        onset,
        ids: notes.map((e) => e.id),
        beat: notes[0]?.beatLabel,
        name: notes.map(writtenName).join(" + "),
        pitch: notes.length === 1 ? notes[0]?.midi : null,
        gain: Math.max(...notes.map((e) => e.gain)),
      };
    });
  const first = attacks[0];
  const last = attacks.at(-1);
  if (!first || !last)
    return {
      attacks,
      cue: "No new attacks here. Listen for a rest or a note carrying over from the previous bar.",
    };

  const peak = Math.max(...attacks.map((a) => a.gain));
  const peaks = attacks.filter((a) => a.gain === peak);
  const vary = peaks.length < attacks.length;
  const gainTask = tool === "tb.gain" || tool === "tb.velocity";
  const cues: string[] = [];
  if (vary && peaks.length <= 4) {
    const counts = new Intl.ListFormat("en").format(peaks.map((a) => a.beat ?? ""));
    cues.push(peaks.length === 1 ? `Highest gain on ${counts}.` : `Counts ${counts} share the highest gain.`);
    if (tool === "tb.gain" && peaks.length > 1) cues.push("Try leaving just one accent and clap with it.");
    else cues.push("Which attack sounds strongest?");
  } else if (gainTask && !vary) {
    cues.push("The attacks have the same gain. Try bringing out one hit, then move the accent.");
  }
  if (
    attacks.length > 1 &&
    attacks.every((a) => a.pitch != null) &&
    first.pitch != null &&
    last.pitch != null
  ) {
    const change = last.pitch - first.pitch;
    const steps = Math.abs(change);
    if (Number.isInteger(steps))
      cues.push(
        steps === 0
          ? "You end on the starting pitch. Sing the path back."
          : `Your last note is ${steps} half step${steps === 1 ? "" : "s"} ${change > 0 ? "above" : "below"} the first. Sing those two notes.`,
      );
  }
  if (cues.length === 0) {
    const gaps = attacks.map((a, i) => (attacks[i + 1]?.onset ?? first.onset + 1) - a.onset);
    if (attacks.length === 1)
      cues.push("Tap the pulse through the rest of the bar. Where could a reply begin?");
    else if (Math.max(...gaps) - Math.min(...gaps) < 1e-6)
      cues.push("The starts are evenly spaced when this bar repeats. Clap along, then leave one out.");
    else
      cues.push(
        `When this bar repeats, listen for a long gap between starts after ${attacks[gaps.indexOf(Math.max(...gaps))]?.beat}. Keep tapping through it.`,
      );
  }
  return { attacks, cue: cues.join(" ") };
}
