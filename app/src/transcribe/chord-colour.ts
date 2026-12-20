import { type NEvent, R } from "@oak/content-kit";
import { chordNotes, chordOf, spellMidi, toLeadSheet } from "@oak/theory";
import { cycleOfBar, layerOfTrack, type SongGiven } from "./song.ts";
import { stimulusCode } from "./stimulus-code.ts";
import { type Study, studyComparisons } from "./study.ts";

export type ColourChoice = "A" | "B";
export type ColourClip = "all" | "thirds" | "lift" | "band" | "Source" | ColourChoice;
export const colourStages = ["Source", "A", "B"] as const;
interface Sound {
  name: string;
  third: string;
  high: boolean;
  pitch: number;
  notes: NEvent[];
}
export interface ColourBar {
  bar: number;
  root: string;
  source: NEvent[];
  original: Sound;
  alternate: Sound;
}
export interface ColourRound {
  target: ColourBar;
  answer: ColourChoice;
  seen: number[];
  A: Sound;
  B: Sound;
}

const pretty = (note: string) => note.replaceAll("b", "♭").replaceAll("#", "♯");

// Use the actual checked performance. Melody notes and unchecked bars never
// enter a clip or its feedback. Keep the written bass register throughout.
export function colourBars(
  study: Study,
  events: readonly NEvent[],
  given: Pick<SongGiven, "key" | "pickupBeats">,
): ColourBar[] {
  const bars: ColourBar[] = [];
  for (const { layer, span } of studyComparisons(study)) {
    if (layer !== "chords") continue;
    for (let bar = span[0]; bar <= span[1]; bar++) {
      const cycle = cycleOfBar(bar, given.pickupBeats !== null);
      const source = events.flatMap((e) => {
        if (e.midi === null || e.gain <= 0 || !["bass", "chords"].includes(layerOfTrack(e.track))) return [];
        const onset = R.sub(e.onset, [cycle, 1]);
        if (R.lt(onset, [0, 1]) || !R.lt(onset, [1, 1])) return [];
        const dur = R.min(e.clipDur ?? e.dur, R.sub([1, 1], onset));
        return [{ ...e, midi: e.midi, onset, dur, clipDur: dur }];
      });
      const bass = source
        .filter((e) => layerOfTrack(e.track) === "bass")
        .sort((a, b) => R.cmp(a.onset, b.onset))[0];
      const comp = source.filter((e) => layerOfTrack(e.track) === "chords");
      const strike = comp[0];
      if (!bass || !strike) continue;
      const tones = comp.filter((e) => R.eq(e.onset, strike.onset));
      // The originals use a root downbeat and one grip per bar. Skip a future
      // split or altered chord if moving a single third would be ambiguous.
      const interval = (note: number) => (((note - bass.midi) % 12) + 12) % 12;
      const shape = tones
        .map((e) => interval(e.midi))
        .sort((a, b) => a - b)
        .join(",");
      if (!["0,3,7", "0,4,7", "0,3,7,10", "0,4,7,10"].includes(shape)) continue;
      if (comp.some((e) => !tones.some((t) => t.midi === e.midi))) continue;
      const third = tones.find((e) => [3, 4].includes(interval(e.midi)));
      if (!third) continue;
      const root = spellMidi(bass.midi, { key: given.key }).name.replace(/-?\d+$/, "");
      const major = interval(third.midi) === 4;
      const version = (high: boolean): Sound => {
        const chord = chordOf(root, tones.length === 4 ? (high ? "7" : "m7") : high ? "maj" : "min");
        const pitch = third.midi + Number(high) - Number(major);
        // Both answers have the same sound, length and voicing. Hearing the
        // pulsed original through sustained piano makes this a transfer task.
        const notes = [bass, ...tones].map(
          (e): NEvent => ({
            id: e.id,
            track: e === bass ? "bass" : "chords",
            midi: e === third ? pitch : e.midi,
            s: "piano",
            gain: e === bass ? 0.52 : 0.4,
            onset: [0, 1],
            dur: [3, 4],
            pitchSource: e.pitchSource,
            locs: [],
          }),
        );
        return {
          name: toLeadSheet(chord),
          third: pretty(chordNotes(chord)[1] as string),
          high,
          pitch,
          notes,
        };
      };
      bars.push({ bar, source, root: pretty(root), original: version(major), alternate: version(!major) });
    }
  }
  return bars;
}

// Prefer a naturally occurring change of third on the same bass. If the
// chart has no such pair, practise the ear's comparison over a fresh root.
export function colourRound(
  bars: ColourBar[],
  previous?: ColourRound,
  random = Math.random,
): ColourRound | null {
  if (!bars.length) return null;
  const seen = previous && previous.seen.length < bars.length ? previous.seen : [];
  const remaining = bars.filter((a) => !seen.includes(a.bar));
  const natural = remaining.filter((a) => remaining.some((b) => b.original.name === a.alternate.name));
  const other = remaining.filter((a) => a.root !== previous?.target.root);
  const partner = remaining.filter((a) => a.original.name === previous?.target.alternate.name);
  const pool =
    [
      seen.length % 2 ? partner : [],
      natural.filter((a) => a.root !== previous?.target.root),
      other,
      remaining,
    ].find((choices) => choices.length) ?? bars;
  const target = pool[Math.floor(random() * pool.length)] ?? bars[0];
  if (!target) return null;
  return drawColourChoices({ target, seen: [...seen, target.bar] }, random);
}

/** Revisit the same bar after listening for the third. A predictable swap
 * would give away the answer. Preserve the list of bars already heard. */
export function drawColourChoices(
  { target, seen }: Pick<ColourRound, "target" | "seen">,
  random = Math.random,
): ColourRound {
  const answer = random() < 0.5 ? "A" : "B";
  return {
    target,
    answer,
    seen,
    A: answer === "A" ? target.original : target.alternate,
    B: answer === "B" ? target.original : target.alternate,
  };
}

export function colourClip(round: ColourRound, id: ColourClip) {
  const parts =
    id === "all" || id === "thirds" || id === "lift" || id === "band" ? colourStages : ([id] as const);
  const events = parts.flatMap((part, index) => {
    const sound = part === "Source" ? round.target.original : round[part];
    if (id === "thirds") {
      const voice = sound.notes.find((e) => e.midi === sound.pitch) as NEvent;
      return [{ ...voice, onset: [index, 1] as const, midi: sound.pitch + 12, s: "triangle", gain: 0.26 }];
    }
    // Retain every original attack and voicing. Only the third of the chord
    // moves, even when the bass walks past the same pitch or a grip repeats.
    const notes =
      id === "band"
        ? round.target.source.map((e) =>
            layerOfTrack(e.track) === "chords" && e.midi === round.target.original.pitch
              ? { ...e, midi: sound.pitch }
              : e,
          )
        : part === "Source"
          ? round.target.source
          : sound.notes;
    const full = notes.map((e) => ({ ...e, onset: R.add(e.onset, [index, 1]) }));
    if (id !== "lift") return full;
    // Double only the third, at the octave heard in isolation. Let the
    // quieter original voice carry the second half of each attack alone.
    const cue = full
      .filter((e) => layerOfTrack(e.track) === "chords" && e.midi === sound.pitch)
      .map(
        (e): NEvent => ({
          id: e.id,
          track: "guide",
          midi: sound.pitch + 12,
          s: "triangle",
          gain: 0.18,
          onset: e.onset,
          dur: R.mul(e.dur, [1, 2]),
          pitchSource: e.pitchSource,
          locs: [],
        }),
      );
    return [...full, ...cue];
  });
  return { code: stimulusCode(events, parts.length).code, bars: parts.length };
}
