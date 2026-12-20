// U17. A key plan or a cadence can be heard in just one part. In a three-part
// exercise, check what the other players actually contribute to the change.
import { type KeySpec, R, rat } from "@oak/content-kit";
import { chordPcs, isMinorish, keyDisplay, pcOf, scalePcs, triadCore } from "@oak/theory";
import type { ChordSlot } from "../analyze/chords.ts";
import { inCycles, mod12, pitched } from "../analyze/events.ts";
import { melodyLine } from "../analyze/melody.ts";
import { selectTrack } from "../analyze/tracks.ts";
import type { Normalized } from "../types.ts";
import type { RuleEval } from "./rules.ts";

type Lift = { from: number; bars: number; semitones: number };

export function keyChangeParts(
  n: Normalized,
  harmony: ChordSlot[],
  start: number,
  end: number,
  target: KeySpec,
  lift?: Lift,
): RuleEval | null {
  const miss = (track: string, bar: number, detail: string): RuleEval => ({
    ok: false,
    detail,
    where: { track, bar: bar + 1 },
  });
  const part = (label: string, role: string) =>
    pitched(selectTrack(n, n.byTrack[label] ? label : role)).filter(
      (e) => e.gain > 0 && R.lt(rat(0), e.clipDur ?? e.dur),
    );
  const mel = part("mel", "@melody");
  const bass = part("bass", "@bass");
  const chords = part("chords", "@chords");
  const tune = (from: number, to: number) => melodyLine(inCycles(mel, from, to));
  const line = tune(start, end);
  const moving = (notes: typeof line) =>
    new Set(notes.map((x) => mod12(x.midi))).size >= 2 &&
    new Set(notes.map((x) => R.floor(x.onset))).size >= 2;
  const pcs = new Set<number>(scalePcs(target));
  if (isMinorish(target.mode)) {
    // Both the natural and the raised sixth and seventh can sing over a minor cadence.
    for (const step of [8, 9, 10, 11]) pcs.add(mod12(pcOf(target.tonic) + step));
  }
  if (!moving(line) || new Set(line.filter((e) => pcs.has(mod12(e.midi))).map((e) => mod12(e.midi))).size < 2)
    return miss(
      "mel",
      start,
      `Let the tune move through two different notes of ${keyDisplay(target)} across at least two bars from bar ${start + 1}`,
    );
  const low = inCycles(bass, start, end);
  if (new Set(low.map((e) => mod12(e.midi))).size < 2)
    return miss("bass", start, `Listen for two different bass notes under the chords from bar ${start + 1}`);
  if (!inCycles(chords, start, end).length)
    return miss("chords", start, `Bring the chords in with the bass and tune from bar ${start + 1}`);

  if (lift) {
    const old = tune(lift.from, lift.from + lift.bars);
    if (!moving(old)) return miss("mel", lift.from, "Play a moving tune in the earlier chorus too");
    const phrase = (notes: typeof line) => notes.map((e) => mod12(e.midi)).join(" ");
    if (phrase(line) === phrase(old))
      return miss(
        "mel",
        start,
        `The tune repeats its old pitches at bar ${start + 1}. Move it with the chords`,
      );
  }

  // Compare the main change in each bar. A later colour chord, a different
  // inversion, a short stab or a new walking note between changes is fine.
  const change = (bar: number) =>
    harmony.find((s) => s.chord && R.lt(s.span[0], rat(bar + 1)) && R.lt(rat(bar), s.span[1]));
  const first = (bar: number) => inCycles(bass, bar, bar + 1)[0];
  for (let b = start; b < end; b++) {
    const slot = change(b);
    const note = first(b);
    if (lift) {
      const prev = lift.from + b - start;
      if (prev >= lift.from + lift.bars) break;
      const old = change(prev)?.chord;
      const now = slot?.chord;
      if (
        !old ||
        !now ||
        mod12(now.rootPc - old.rootPc) !== lift.semitones ||
        triadCore(old).quality !== triadCore(now).quality
      )
        return miss(
          "chords",
          b,
          `Compare the first chords in bars ${prev + 1} and ${b + 1}. Move the root up ${lift.semitones} half steps and keep the chord quality`,
        );
      const before = first(prev);
      if ((before || note) && (!before || !note || mod12(note.midi - before.midi) !== lift.semitones))
        return miss(
          "bass",
          b,
          `Move the first bass note of bar ${prev + 1} up ${lift.semitones} half steps in bar ${b + 1}`,
        );
    }
    if (!slot?.chord) continue;
    if (note && note.midi > Math.min(...slot.midis))
      return miss("bass", b, `Take the bass down an octave under the chord in bar ${b + 1}`);
    if (!lift && b >= end - 2 && (!note || ![...chordPcs(slot.chord)].some((pc) => pc === mod12(note.midi))))
      return miss("bass", b, `Start the bass in bar ${b + 1} on a note of the chord. Try its root`);
  }
  return null;
}
