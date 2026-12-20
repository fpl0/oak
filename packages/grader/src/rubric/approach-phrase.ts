// U15 and J5 ask for directed motion, in a melody or in two parts at the same time.
// Keep the general Roman-numeral and device checks independent of these briefs.
import { R, type Rat, rat } from "@oak/content-kit";
import {
  arrivesOn,
  METERS,
  parseChordSymbol,
  SEVENTH_CORE,
  scalePcs,
  toLeadSheet,
  triadCore,
} from "@oak/theory";
import { type ChordSlot, chordSlots, unclustered } from "../analyze/chords.ts";
import { inCycles, locAt, mod12, pitched } from "../analyze/events.ts";
import { melodyLine, type Note } from "../analyze/melody.ts";
import { selectTrack } from "../analyze/tracks.ts";
import { noteName } from "../match/common.ts";
import type { RubricContext } from "./context.ts";
import type { CorrectionEval, CorrectionRule } from "./corrections-rules.ts";

const symbol = (name: string) => {
  const c = parseChordSymbol(name);
  if (!c) throw Error(`Unknown chord ${name}`);
  return c;
};
const move = (from: string, into: string, tone: string, landing: string, step = 1) => ({
  from: symbol(from),
  into: symbol(into),
  tone,
  landing,
  step,
});
const five = [move("D7", "G", "F♯", "G")];
const visitors = [move("E7", "Am", "G♯", "A"), move("A7", "Dm", "C♯", "D"), move("C7", "F", "B♭", "A", -1)];
const slides = [move("Db7", "Cm", "D♭", "C", -1), move("B7", "Bb", "B", "B♭", -1)];
const walks = [
  move("C#o7", "Dm", "C♯", "D"),
  move("D#o7", "Em", "D♯", "E"),
  move("Eo7", "F", "E", "F"),
  move("F#o7", "G", "F♯", "G"),
  move("G#o7", "Am", "G♯", "A"),
];

/** Two different approaches by step, with at least one semitone. This leaves room for
 * F♯–G♯–A over Am as well as a pair of separate half steps in different directions. */
function chromaticSteps(line: Note[], ctx: RubricContext, bars: number): CorrectionEval {
  const key = ctx.key ?? { tonic: "C", mode: "major" };
  const inside = new Set<number>(scalePcs(key));
  const bent = new Set<number>();
  const steps = new Set<number>();
  let half = false;
  let leap: Note | undefined;
  for (const [i, note] of line.entries()) {
    const pc = mod12(note.midi);
    if (inside.has(pc)) continue;
    bent.add(pc);
    const next = line[i + 1] ?? line[0];
    if (!next) continue;
    const arrival = i + 1 < line.length ? next.onset : R.add(next.onset, rat(bars));
    const distance = Math.abs(next.midi - note.midi);
    if (R.lt(rat(1), R.sub(arrival, R.add(note.onset, note.dur))) || distance > 2) {
      leap ??= note;
    } else if (distance > 0) {
      steps.add(pc);
      if (distance === 1) half = true;
    }
  }
  if (steps.size >= 2 && half) {
    return { ok: true, value: steps.size, target: 2, detail: "Two different outside notes lead by step" };
  }
  const at = leap?.onset ?? rat(0);
  const detail =
    bent.size < 2
      ? "Choose two different notes outside the key. Repeating one in a new octave keeps its colour"
      : steps.size >= 2
        ? "Both notes move by step. Try making one landing closer still, just a half step away"
        : leap
          ? `Listen after ${noteName(leap.midi, key)} in bar ${R.floor(at) + 1}. Try a half step or whole step to the next note`
          : "Give each outside note a neighbour to move into";
  return {
    ok: false,
    value: Math.min(steps.size, 1),
    target: 2,
    detail,
    ...(leap && bent.size >= 2 && steps.size < 2 ? { where: locAt(at, ctx, { track: "mel" }) } : {}),
  };
}

/** Require audible guide tones. A jazz voicing may leave its root for the bass. */
function voiced(slot: ChordSlot, source: boolean) {
  const c = slot.chord;
  if (!c) return false;
  const pcs = new Set(slot.midis.map((midi) => mod12(midi - c.rootPc)));
  const third = triadCore(c).quality === "min" ? 3 : 4;
  if (pcs.size < 2 || !pcs.has(third)) return false;
  if (source && SEVENTH_CORE[c.quality] === "7") return pcs.has(10);
  return pcs.has(7) || pcs.has(10) || pcs.has(11);
}
const rooted = (slot: ChordSlot): slot is ChordSlot & { bassMidi: number } =>
  slot.bassMidi !== undefined && mod12(slot.bassMidi) === slot.chord?.rootPc;
const hasRoot = (slot: ChordSlot) =>
  rooted(slot) || slot.midis.some((midi) => mod12(midi) === slot.chord?.rootPc);
const over = (line: Note[], s: ChordSlot) =>
  line.filter((e) => R.lt(e.onset, s.span[1]) && R.lt(s.span[0], R.add(e.onset, e.dur)));

export const approachPhrase: CorrectionRule = (n, ctx, p) => {
  const slide = p.goal === "slide";
  const routes = slide ? slides : p.goal === "visitor" ? visitors : five;
  const bars = Math.min(8, ctx.bars ?? 8);
  const part = (name: string) =>
    pitched(inCycles(selectTrack(n, name), 0, bars)).filter(
      (e) => !e.drum && e.gain > 0 && R.lt(rat(0), e.clipDur ?? e.dur),
    );
  const line = melodyLine(part("mel"));
  if (p.goal === "chromatic") return chromaticSteps(line, ctx, bars);
  const harmony = chordSlots(part("chords"), { bass: part("bass") }).map(unclustered);
  const miss = (track: string, at: Rat, detail: string): CorrectionEval => ({
    ok: false,
    value: 0,
    target: 1,
    detail,
    where: locAt(at, ctx, { track }),
  });
  const pass = (detail: string): CorrectionEval => ({ ok: true, value: 1, target: 1, detail });
  let landing: CorrectionEval | undefined;
  let follow: CorrectionEval | undefined;
  if (p.goal === "walk-up") {
    const beat = rat(1, METERS[ctx.meter].unitsPerBar);
    for (const [i, source] of harmony.entries()) {
      const c = source.chord;
      if (!c || !["dim", "dim7", "m7b5"].includes(c.quality)) continue;
      // The four notes of a diminished seventh repeat every minor third.
      // A low bass note disambiguates a hand-played inversion.
      const root = !source.symbol && source.bassMidi !== undefined ? mod12(source.bassMidi) : c.rootPc;
      const route = walks.find((r) => r.from.rootPc === root);
      if (!route) continue;
      const at = source.span[0];
      const bar = R.floor(at) + 1;
      const during = new Set(source.midis.map((midi) => mod12(midi - root)));
      if (source.bassMidi !== undefined) during.add(mod12(source.bassMidi - root));
      if (![0, 3, 6, 9].every((interval) => during.has(interval))) {
        landing ??= miss(
          "chords",
          at,
          `Listen to bar ${bar}. A fully diminished seventh has four notes, each a minor third above the last. Check the seventh`,
        );
        continue;
      }
      if (R.lt(R.sub(source.span[1], at), beat)) {
        landing ??= miss("chords", at, `Give the diminished seventh in bar ${bar} at least a beat to sound`);
        continue;
      }
      const dest = harmony[(i + 1) % harmony.length];
      if (!dest?.chord || !arrivesOn(dest.chord, route.into) || !voiced(dest, false)) {
        landing ??= miss(
          "chords",
          at,
          `Hear the pull of ${route.tone} in bar ${bar}. Try landing on ${toLeadSheet(route.into)}`,
        );
        continue;
      }
      if (
        source.bassMidi === undefined ||
        mod12(source.bassMidi) !== root ||
        dest.bassMidi !== source.bassMidi + 1
      ) {
        follow ??= miss(
          "bass",
          at,
          `The chords fit. Match the roots in the bass from bar ${bar}, moving just a half step up from ${route.tone} to ${route.landing}`,
        );
        continue;
      }
      return pass(
        `The diminished seventh in bar ${bar} leads up from ${route.tone} to ${route.landing} in the bass`,
      );
    }
    return (
      follow ??
      landing ??
      miss(
        "chords",
        rat(0),
        "Choose a landing away from home. Play a diminished seventh a half step below its root just before it arrives",
      )
    );
  }
  for (const [i, source] of harmony.entries()) {
    const c = source.chord;
    if (!c) continue;
    const route = routes.find((r) => r.from.rootPc === c.rootPc);
    if (!route) continue;
    // The major triad can do the same job. C major, however, is already
    // the tonic and needs its seventh. A tritone substitute needs both guides.
    const seventh = SEVENTH_CORE[c.quality] === "7";
    if (!seventh && (slide || c.rootPc === 0 || c.quality !== "maj")) continue;
    const dest = harmony[(i + 1) % harmony.length];
    const from = toLeadSheet({ ...c, bassPc: c.rootPc });
    const into = toLeadSheet(route.into);
    const at = source.span[0];
    const bar = R.floor(at) + 1;
    if (!voiced(source, true)) {
      landing ??= miss(
        "chords",
        at,
        `Play the notes of ${from} together in bar ${bar} so its pull can be heard`,
      );
      continue;
    }
    if (
      !dest?.chord ||
      dest.chord.rootPc !== route.into.rootPc ||
      triadCore(dest.chord).quality !== triadCore(route.into).quality ||
      !voiced(dest, false)
    ) {
      landing ??= miss("chords", at, `Listen just after ${from} in bar ${bar}. Try landing on ${into}`);
      continue;
    }
    if (slide) {
      // Listen for the structural root motion. A walking line can fill the space between the changes.
      if (!rooted(source) || !rooted(dest)) {
        const spot = rooted(source) ? dest : source;
        follow ??= miss(
          "bass",
          spot.span[0],
          `Sing the roots from ${from} into ${into}. Match each one in the bass as its chord begins, starting with ${route.tone} in bar ${bar}`,
        );
        continue;
      }
      if (source.bassMidi !== dest.bassMidi + 1) {
        follow ??= miss(
          "bass",
          at,
          `Both roots are there. Check the octaves so the bass drops just a half step from ${route.tone} to ${route.landing}`,
        );
        continue;
      }
      return pass(`The bass brings out ${route.tone} under ${from} and ${route.landing} under ${into}`);
    }
    if (!hasRoot(source) || !hasRoot(dest)) {
      landing ??= miss("chords", at, `Include the roots of ${from} and ${into} in the harmony or the bass`);
      continue;
    }
    const during = over(line, source);
    const colour = mod12(c.rootPc + (route.step === 1 ? 4 : 10));
    if (!during.some((e) => mod12(e.midi) === colour)) {
      follow ??= miss(
        "mel",
        at,
        `The chords land. Loop bar ${bar} and sing ${route.tone} against ${from}. Give the tune that note while ${from} sounds`,
      );
      continue;
    }
    // The tune can anticipate the landing or breathe across it. A direct
    // half-step from one chord to the next is a separate, optional challenge.
    if (!line.some((e) => mod12(e.midi) !== colour)) {
      follow ??= miss(
        "mel",
        dest.span[0],
        `Let the tune move away from ${route.tone} as ${into} arrives. Try ${route.landing}`,
      );
      continue;
    }
    const last = during.at(-1),
      first = over(line, dest)[0];
    if (p.land && (!last || !first || mod12(last.midi) !== colour || first.midi - last.midi !== route.step)) {
      follow ??= miss(
        "mel",
        at,
        `Try making ${route.tone} the last note over ${from}, then move a half step to ${route.landing} on ${into}`,
      );
      continue;
    }
    return pass(`The tune sings ${route.tone} over ${from} in bar ${bar} before the chords land on ${into}`);
  }
  return (
    follow ??
    landing ??
    miss(
      "chords",
      rat(0),
      slide
        ? "Play the turnaround and listen for a dominant a half step above the next chord"
        : "Find the chord to aim for. Play its own dominant right before it on the chords line",
    )
  );
};
