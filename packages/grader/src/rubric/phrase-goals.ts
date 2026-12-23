// Read the section the learner takes over. A longer edit cannot fix a missing ending
// in the song by adding notes after the handoff.
import { R, type Rat, rat } from "@oak/content-kit";
import { keyFromScaleCtx, noteToMidi, parseStrudelInterval, scalePcs } from "@oak/theory";
import { inCycles, locAt, mod12, onsets, pitched, ratKey, simultaneities } from "../analyze/events.ts";
import { soundingNotes } from "../analyze/instrument-pitch.ts";
import { keyFromContext } from "../analyze/key.ts";
import { melodyLine, motifReuse, type Note } from "../analyze/melody.ts";
import { periodOf, selectTrack, tracksOfRole } from "../analyze/tracks.ts";
import {
  type AstNode,
  callSites,
  numericValue,
  parseProgram,
  programInfo,
  stringLit,
  walk,
} from "../lint/ast.ts";
import { noteName } from "../match/common.ts";
import { degreeAtoms } from "../rewrite/degrees.ts";
import type { Normalized } from "../types.ts";
import type { RubricContext } from "./context.ts";
import type { CorrectionEval, CorrectionRule } from "./corrections-rules.ts";

const heard = (n: Normalized, track: string, bars: number) =>
  pitched(inCycles(selectTrack(n, track), 0, bars)).filter(
    (e) => !e.drum && e.gain > 0 && R.lt(rat(0), e.clipDur ?? e.dur),
  );
const yes = (detail: string): CorrectionEval => ({ ok: true, detail, value: 1, target: 1 });
const no =
  (ctx: RubricContext, track: string) =>
  (detail: string, at: Rat = rat(0)): CorrectionEval => ({
    ok: false,
    detail,
    where: locAt(at, ctx, { track }),
    value: 0,
    target: 1,
  });
const motion = (line: Note[]) => new Set(line.map((e) => mod12(e.midi))).size > 1;
// A stack of notes can move in any voice. Repeating one chord is still a single shape.
const changesPitch = (notes: ReturnType<typeof heard>) =>
  new Set(simultaneities(notes).map(({ midis }) => [...new Set(midis)].join(","))).size > 1;
const barOf = (e: Note) => R.floor(e.onset) + 1;
const turn = (line: Note[], first: number, bars: number) =>
  line.filter((e) => barOf(e) > first && barOf(e) <= first + bars);
const signature = (line: Note[], bar: number, octaveFree = false) =>
  line
    .map((e) =>
      [octaveFree ? mod12(e.midi) : e.midi, ratKey(R.sub(e.onset, rat(bar))), ratKey(e.dur)].join(":"),
    )
    .join("|");

// With no toolbox, still exclude unpitched samples and noise without drum roles.
const unpitched = new Set([
  "brush",
  "speech",
  "fall",
  "drone",
  "tape",
  "vinyl",
  "white",
  "pink",
  "brown",
  "crackle",
]);

// Keep one P02 mark. Assess the best individual melody, never the union of
// several parts or the length of the accompaniment. Extra bars are welcome.
function namedLine(n: Normalized, ctx: RubricContext): CorrectionEval {
  const need = 5;
  const bars = ctx.bars ?? 16;
  let best: CorrectionEval = no(ctx, "mel")("Write the tune on a melody line with note names");
  for (const track of tracksOfRole(n, "melody")) {
    // The default oscillator and native GM instruments aren't toolbox aliases.
    const notes = heard(n, track, bars).filter(
      ({ s }) => s === undefined || s.startsWith("gm_") || (ctx.pitchedSounds?.has(s) ?? !unpitched.has(s)),
    );
    const named = notes.filter((e) => e.pitchSource === "note-str");
    const count = new Set(named.map((e) => e.midi)).size;
    // Measure pitch and timing. A change of instrument alone still plays
    // the same tune, while a clipped ending genuinely changes the rhythm.
    const tune = named.map((e) => ({ ...e, s: "", dur: e.clipDur ?? e.dur }));
    const repeats = periodOf(tune, 2, bars) < 2;
    if (count >= need && !repeats)
      return yes(`The melody plays ${count} different pitches over at least two bars`);
    const credit = Math.min(count / need, repeats ? 0.5 : 1);
    if (credit < (best.credit ?? 0)) continue;
    const fail = no(ctx, track);
    const reason = !notes.length
      ? fail("Choose a pitched sound for the melody, such as `piano` or `plainkeys`")
      : named.length < notes.length && count < need
        ? fail("Write at least five different pitches using note names with `note()`")
        : count < need
          ? fail(`I hear ${count} of the five different pitches on this line. Try another note name`)
          : fail("This bar repeats unchanged. Try changing a note or its timing in bar 2", rat(1));
    best = { ...reason, credit, value: count < need ? count : 1, target: count < need ? need : 2 };
  }
  return best;
}

// The first four units use the labels a beginner has seen. Check the tune
// itself, so extra sounds on a different labelled line cannot supply it.
const firstRiff: CorrectionRule = (n, ctx, p) => {
  if (p.part === "named-line") return namedLine(n, ctx);
  const fail = no(ctx, "mel");
  const notes = heard(n, "mel", p.part === "octaves" ? 4 : 8);
  if (!notes.length && n.byTrack.mel?.some((e) => e.drum))
    return fail('I hear percussion on `mel:`. Try your notes with `.s("piano")` so you can hear the pitches');
  if (!notes.length) return fail("Put sounding notes on the `mel:` line");
  const heights = new Set(notes.map((e) => e.midi));
  const byName = new Set([...heights].map(mod12));
  if (p.part === "octaves") {
    const count = [...heights].filter((x) => mod12(x) === 0).length;
    if (count < 3)
      return fail(
        `C sounds at ${count} ${count === 1 ? "height" : "heights"}. Try changing the number after c on one note`,
      );
    return yes("C rings at three or more heights");
  }
  if (p.part === "white") {
    const wrong = notes.find((e) => ![0, 2, 4, 5, 7, 9, 11].includes(mod12(e.midi)));
    if (wrong)
      return fail(
        `Try a white key in bar ${R.floor(wrong.onset) + 1} for ${noteName(wrong.midi, null)}`,
        wrong.onset,
      );
    if (byName.size < 4)
      return fail(
        `I hear ${byName.size} different ${byName.size === 1 ? "letter" : "letters"}. Use four from A to G. Changing the number keeps the same letter`,
      );
    return yes("Four different white-key names sound in the riff");
  }
  if (p.part === "staff") {
    const wrong = notes.find((e) => e.midi < 64 || e.midi > 77);
    if (wrong)
      return fail(
        `${noteName(wrong.midi, null)} in bar ${R.floor(wrong.onset) + 1} is ${wrong.midi < 64 ? "below E4" : "above F5"}. Move it onto the staff`,
        wrong.onset,
      );
    if (!changesPitch(notes)) return fail("Move between at least two pitches on the staff. Try `e4 g4`");
    return yes("The tune moves between E4 and F5");
  }
  if (p.part === "echo") {
    if (!inCycles(notes, 0, 1).length)
      return fail("Start the call on `mel:` in bar 1. Leave bar 2 open for your echo", rat(0));
    const lo = ctx.profile?.rangeLow;
    const hi = ctx.profile?.rangeHigh;
    if (lo !== undefined && hi !== undefined) {
      const wrong = notes.find((e) => e.midi < lo || e.midi > hi);
      if (wrong) {
        const measured = ctx.profile?.hasMeasuredRange;
        const range = measured
          ? "your saved range"
          : measured === false
            ? "the default practice range"
            : "the practice range";
        return fail(
          `${noteName(wrong.midi, null)} in bar ${R.floor(wrong.onset) + 1} is outside ${range}. Try a note from ${noteName(lo, null)} to ${noteName(hi, null)}`,
          wrong.onset,
        );
      }
    }
    for (let b = 0; b < 8; b++) {
      const here = inCycles(notes, b, b + 1);
      if (!here.length) continue;
      if (!changesPitch(here))
        return fail(`Give the call in bar ${b + 1} two different notes. Try moving by one white key`, rat(b));
      const next = rat(b + 1);
      const overlap = here.find((e) => R.lt(next, R.add(e.onset, e.clipDur ?? e.dur)));
      if (b === 7)
        return fail(
          "Leave bar 8 empty on mel so there is time for an echo before the tune starts again",
          rat(7),
        );
      if (overlap || inCycles(notes, b + 1, b + 2).length)
        return fail(
          `Leave all of bar ${b + 2} on mel for your echo. Try a single rest inside the angle brackets after the call`,
          next,
        );
    }
    return yes("The call leaves room to sing it back");
  }
  return fail("Choose a goal for the riff");
};

function melodySource(track: string, code: string) {
  const parsed = parseProgram(code);
  if (!parsed.ok) return null;
  const { labels, consts, expressions } = programInfo(parsed.ast);
  const part =
    labels.find((l) => l.label === track)?.expr ??
    (track === "main"
      ? expressions.at(-1)
      : labels.filter((l) => l.label === "$")[Number(track.slice(1))]?.expr);
  if (!part) return null;
  // Follow the melody's constants, leaving other labelled tracks out of the scan.
  const bindings = new Map(consts.map((c) => [c.name, c.init]));
  const sources = new Set([part]);
  for (const source of sources) {
    walk(source, (node) => {
      const binding = node.type === "Identifier" && bindings.get(String(node.name));
      if (binding) sources.add(binding);
    });
  }
  return { bindings, calls: [...sources].flatMap(callSites) };
}

// Each sounding event carries its mini-notation source spans. A name on a
// different part or in an unused expression cannot explain this part's move.
// Only transpose arguments count, since a pitch like A4 is also an interval.
export function namedShift(track: string, notes: ReturnType<typeof heard>, code: string): number | null {
  const source = melodySource(track, code);
  if (!source) return 0;
  const names = source.calls.flatMap(({ name, args }) => {
    if (name !== "transpose") return [];
    let node: AstNode | null = args[0] ?? null;
    for (let i = 0; node?.type === "Identifier" && i < source.bindings.size; i++)
      node = source.bindings.get(String(node.name)) ?? null;
    const literal = stringLit(node);
    return literal ? [literal.node] : [];
  });
  let shift: number | undefined;
  for (const note of notes) {
    let amount = 0;
    for (const { from, to } of note.locs) {
      if (names.some(({ start, end }) => start <= from && to <= end))
        amount += parseStrudelInterval(code.slice(from, to))?.semitones ?? 0;
    }
    if (shift !== undefined && amount !== shift) return null;
    shift = amount;
  }
  return shift ?? 0;
}

// A rhythm multiplier, gain pattern or sample index can also contain a large
// number. Match an audible n-scale pitch to the n argument that produced it.
function reachesBeyondHome(notes: ReturnType<typeof heard>, code: string): boolean {
  const track = notes[0]?.track;
  const source = track && melodySource(track, code);
  if (!source) return false;
  const { bindings, calls } = source;
  const resolve = (arg: AstNode | undefined) => {
    let node: AstNode | null = arg ?? null;
    for (let i = 0; node?.type === "Identifier" && i < bindings.size; i++)
      node = bindings.get(String(node.name)) ?? null;
    return node;
  };
  const outside = (d: number) => Number.isInteger(d) && (d < 0 || d > 6);
  const degrees = new Map<number, number>();
  let numeric = false;
  for (const { name, args } of calls) {
    if (name !== "n") continue;
    const value = resolve(args[0]);
    const literal = stringLit(value);
    if (literal) {
      for (const atom of degreeAtoms(code, literal)) degrees.set(atom.start, Number(atom.text));
    } else numeric ||= outside(numericValue(value) ?? 0);
  }
  return notes.some((e) => {
    if (e.pitchSource !== "n-scale" || !e.scaleCtx) return false;
    const root = noteToMidi(e.scaleCtx.split(" ")[0] ?? "");
    if (root === null || (e.midi >= root && e.midi < root + 12)) return false;
    // Transposing an ordinary degree up an octave doesn't change its number.
    // A direct n(number) has no mini-notation location.
    const atoms = e.locs.filter(({ from }) => degrees.has(from));
    return atoms.length ? atoms.some(({ from }) => outside(degrees.get(from) ?? 0)) : numeric;
  });
}

const melodyShape: CorrectionRule = (n, ctx, p) => {
  const part = p.part;
  // Follow the same single melody as the song, giving an explicit mel: line
  // priority even when silent. Never splice in a second track to meet the goal.
  const track = n.byTrack.mel ? "mel" : (n.roles.melody ?? "mel");
  const fail = no(ctx, track);
  if (part === "diminuendo") {
    // The pitches and rhythm are given. Check the gain at each attack so a
    // repeated level or a muted note cannot stand in for a softer note.
    const notes = heard(n, track, 1);
    let first = 0;
    let previous = Infinity;
    for (let beat = 0; beat < 4; beat++) {
      const onset = rat(beat, 4);
      const note = notes.find((e) => R.eq(e.onset, onset));
      if (!note) return fail(`Give beat ${beat + 1} enough gain to hear its note`, onset);
      if (note.gain > 1) return fail(`Lower the gain on beat ${beat + 1} to 1 or less`, onset);
      if (note.gain >= previous)
        return fail(`Make beat ${beat + 1} softer than beat ${beat}. Use a smaller number in .gain()`, onset);
      if (beat === 0) first = note.gain;
      previous = note.gain;
    }
    return previous <= first / 2
      ? yes("Each note gets softer as the tune climbs")
      : fail("All four levels fall. Lower beat 4 to half the gain on beat 1 or less", rat(3, 4));
  }
  if (part === "eight" || part === "midpoint") {
    // The backing is the eight-bar phrase in C. Repeating a shorter pattern
    // to fill the analysis window doesn't turn it into a longer melody.
    const bars = ctx.bars ?? 16;
    const tune = heard(soundingNotes(n), track, bars).map((e) => ({
      ...e,
      s: "",
      dur: e.clipDur ?? e.dur,
    }));
    const line = melodyLine(inCycles(tune, 0, 8));
    if (part === "midpoint") {
      const last = turn(line, 0, 4).at(-1);
      return last && mod12(last.midi) === 7 && R.lt(rat(3), R.add(last.onset, last.dur))
        ? yes("The first half pauses on G")
        : fail("Try leaving the melody on G, degree 5, in bar 4", rat(3));
    }
    // Both halves need a melody. A note held across the midpoint can start the answer.
    for (const start of [0, 4]) {
      const half = line.filter(
        (e) => R.lt(e.onset, rat(start + 4)) && R.lt(rat(start), R.add(e.onset, e.dur)),
      );
      if (!motion(half))
        return fail(`Use two different note names in bars ${start + 1}–${start + 4}`, rat(start));
    }
    const period = periodOf(tune, 8, bars);
    if (period < 8)
      return fail("Vary a pitch or rhythm so the melody takes eight bars before it repeats", rat(period));
    const last = line.at(-1);
    if (!last || !R.lt(rat(7), R.add(last.onset, last.dur)))
      return fail("Play or hold the last note into bar 8", rat(7));
    if (mod12(last.midi) !== 0) return fail("End bar 8 on C, degree 1 in the backing's key", last.onset);
    return yes("The eight-bar melody comes home to C");
  }
  if (part === "joined") {
    // melodyLine shortens overlapping notes at the next attack. Check the
    // original sounding length, or a long overlap would look like a join.
    const line = melodyLine(heard(n, track, 4));
    if (melodySource(track, ctx.code)?.calls.some((c) => c.name === "legato")) {
      for (const [i, note] of line.entries()) {
        const next = line[i + 1];
        const held = note.event.clipDur;
        if (held && next && note.midi !== next.midi && R.eq(R.add(note.onset, held), next.onset))
          return yes("One melody note ends just as the next pitch begins");
      }
    }
    return fail("Use `.legato()` on the melody to join two different pitches without a gap or overlap");
  }
  if (part === "reach")
    return reachesBeyondHome(heard(n, track, 4), ctx.code)
      ? yes("The melody reaches below home or past degree 7")
      : fail("Give a sounding note of the melody an `n` below 0 or above 6 in bars 1–4");
  if (!["opening", "range", "steps", "open", "high"].includes(String(part)))
    return fail("Choose a melody goal for the phrase");
  // A repeated four-bar tune has no extra move from bar 4 back to bar 1.
  const short = part === "opening" || part === "range" || part === "steps";
  const notes = heard(n, track, short ? 4 : 8);
  const line = melodyLine(notes);
  if (!motion(line)) return fail(`Move between at least two different note names on the ${track} line`);
  if (part === "opening") {
    const white = new Set<number>(scalePcs({ tonic: "C", mode: "major" }));
    const wrong = notes.find((e) => !white.has(mod12(e.midi)));
    if (wrong)
      return fail(
        `In bar ${R.floor(wrong.onset) + 1}, replace ${noteName(wrong.midi, ctx.key ?? null)} with a white key, C D E F G A or B`,
        wrong.onset,
      );
    const first = turn(line, 0, 1);
    const answer = turn(line, 1, 1);
    if (!first.length) return fail("Give the tune a first bar for bar 2 to answer");
    if (!answer.length || signature(first, 0) === signature(answer, 1))
      return fail("Answer bar 1 in bar 2. Try changing one note or moving a rest", rat(1));
    return yes("Bar 2 answers bar 1 and every note belongs to C major");
  }
  if (part === "range") {
    const low = Math.min(...notes.map((e) => e.midi));
    const high = Math.max(...notes.map((e) => e.midi));
    const top = notes.find((e) => e.midi === high);
    if (top && high - low > 9)
      return fail(
        `The tune spans ${high - low} half steps. Lower ${noteName(high, ctx.key ?? null)} in bar ${R.floor(top.onset) + 1} or lift the lowest notes to bring it within 9`,
        top.onset,
      );
    return yes(`Your tune moves within ${high - low} half steps`);
  }
  const span = part === "steps" ? 2 : 4;
  for (const start of [0, span]) {
    const phrase = turn(line, start, span);
    if (!motion(phrase))
      return fail(
        `Let the melody move between two note names in bars ${start + 1}–${start + span}`,
        rat(start),
      );
    if (part === "open" || part === "high") {
      const first = phrase[0];
      const last = phrase.at(-1);
      if (!first || barOf(first) !== start + 1)
        return fail(`Begin the phrase in bar ${start + 1}`, rat(start));
      if (!last || !R.lt(rat(start + 3), R.add(last.onset, last.dur)))
        return fail(`Play or hold the last note into bar ${start + 4}`, rat(start + 3));
      const key = (part === "open" && keyFromScaleCtx(last.event.scaleCtx ?? "")) || {
        tonic: "C",
        mode: "major" as const,
      };
      const pcs: readonly number[] = scalePcs(key);
      const degree = pcs.indexOf(mod12(last.midi)) + 1;
      if (part === "open" && start === 0 && ![2, 5, 7].includes(degree))
        return fail("Pause on 2, 5 or 7 in bar 4 so there is still somewhere to go", rat(3));
      if (start === 4 && degree !== 1) return fail("Bring the melody home to degree 1 in bar 8", rat(7));
    }
  }
  if (part === "open") return yes("The tune pauses in bar 4 and comes home in bar 8");
  // Count moves of a half or whole step, ignoring repeats. At least one leap is
  // requested in the by-numbers lesson, but an entirely stepwise arch is welcome later.
  let steps = 0;
  let moves = 0;
  let leap: Note | undefined;
  for (const [i, e] of line.entries()) {
    const previous = line[i - 1];
    if (!previous || e.midi === previous.midi) continue;
    moves++;
    if (Math.abs(e.midi - previous.midi) <= 2) steps++;
    else leap ??= e;
  }
  if (steps < 0.6 * moves && leap)
    return fail(
      `${steps} of ${moves} moves are steps. Fill in the jump in bar ${barOf(leap)} with neighbouring notes`,
      leap.onset,
    );
  if (part === "steps" && !leap)
    return fail("Keep one leap. Try skipping a degree in bar 2 and walking back", rat(1));
  if (part === "high") {
    const top = Math.max(...line.map((e) => e.midi));
    const peaks = line.filter((e) => e.midi === top);
    const first = peaks[0];
    const again = peaks[1];
    if (first && barOf(first) < 5)
      return fail(`Save the highest note in bar ${barOf(first)} for bars 5–8`, first.onset);
    if (again)
      return fail(
        `The highest note comes back in bar ${barOf(again)}. Lower one of its appearances`,
        again.onset,
      );
  }
  return yes(
    part === "steps"
      ? "Mostly steps, with a leap for contrast"
      : "The melody climbs to one late high point and returns home",
  );
};

const clashRelease: CorrectionRule = (n, ctx) => {
  const fail = no(ctx, "keys");
  const pairs = simultaneities(heard(soundingNotes(n), "keys", 8));
  let clash: Rat | undefined;
  let held: Rat | undefined;
  for (const [i, pair] of pairs.entries()) {
    const pcs = new Set(pair.midis.map(mod12));
    if (pcs.size !== 2 || !pcs.has(11) || !pcs.has(5)) continue;
    clash ??= pair.onset;
    const next = pairs[(i + 1) % pairs.length];
    if (!next || new Set(next.midis).size < 2) continue;
    // An octave doubling can hide a dissonance between the outer voices.
    const bass = next.midis[0] as number;
    const intervals = new Set(next.midis.map((m) => mod12(m - bass)));
    if (intervals.size > 2 || [...intervals].some((d) => ![0, 3, 4, 7, 8, 9].includes(d))) continue;
    // Allow a legato overlap as long as the second pair gets a chance to
    // sound free of the tritone. The last attack can resolve into bar 1.
    const start = i + 1 < pairs.length ? next.onset : R.add(rat(8), next.onset);
    const end = R.add(start, next.events.map((e) => e.clipDur ?? e.dur).reduce(R.min));
    const stillSounds = (pc: number) =>
      next.midis.some((m) => mod12(m) === pc) ||
      pair.events.some(
        (e) => e.midi !== null && mod12(e.midi) === pc && R.lte(end, R.add(e.onset, e.clipDur ?? e.dur)),
      );
    if (stillSounds(11) && stillSounds(5)) {
      held ??= pair.onset;
      continue;
    }
    return yes("B and F sound together, then the next pair lets the clash go");
  }
  if (held)
    return fail(
      `B and F in bar ${R.floor(held) + 1} still clash through the next pair. Shorten the hold and listen for the release`,
      held,
    );
  return clash
    ? fail(`After B and F in bar ${R.floor(clash) + 1}, play a pair at rest such as C and E together`, clash)
    : fail("Play B and F at the same moment on keys. Try [b3,f4] in bar 2", rat(1));
};

const riffReplies: CorrectionRule = (n, ctx, p) => {
  const calls = heard(n, "mel", 12);
  const mel = melodyLine(calls);
  const vox = melodyLine(heard(n, "vox", 12));
  // In the checkpoint a call may follow the harmony. Compare each return with
  // bars 1–2, including rhythm, never with an incidental repeat in the answers.
  const moved =
    p.allowTransposition === true
      ? motifReuse(mel, 2, {
          shape: "either",
          key: keyFromContext(calls) ?? ctx.key ?? null,
          minSimilarity: 1,
          figure: true,
          fromOpening: true,
        }).reusedAt
      : [];
  const replyShapes = new Set<string>();
  let opening = "";
  for (const start of [0, 4, 8]) {
    const call = turn(mel, start, 2);
    const reply = turn(vox, start + 2, 2);
    for (const [track, part, other, bar] of [
      ["mel", call, vox, start],
      ["vox", reply, mel, start + 2],
    ] as const) {
      const fail = no(ctx, track);
      if (!motion(part))
        return fail(
          `Give the ${track === "mel" ? "riff" : "answer"} at least two note names on ${track} in bars ${bar + 1}–${bar + 2}`,
          rat(bar),
        );
      const overlap = other.find((e) => R.lt(e.onset, rat(bar + 2)) && R.lt(rat(bar), R.add(e.onset, e.dur)));
      if (overlap)
        return no(ctx, overlap.event.track)(
          `Leave bars ${bar + 1}–${bar + 2} for ${track} alone. Rest the ${overlap.event.track} line here`,
          rat(bar),
        );
    }
    const here = signature(call, start, true);
    if (!start) opening = here;
    else if (here !== opening && !moved.includes(start))
      return no(ctx, "mel")(
        `Repeat the ${p.allowTransposition ? "shape" : "notes"} and rhythm of bars 1–2 in bars ${start + 1}–${start + 2}`,
        rat(start),
      );
    const answer = signature(reply, start + 2);
    if (replyShapes.has(answer))
      return no(ctx, "vox")(
        `Give bars ${start + 3}–${start + 4} a different answer. Change the rhythm or its last note`,
        rat(start + 2),
      );
    replyShapes.add(answer);
  }
  return yes("Three calls, each with its own reply");
};

// Register is a relationship between parts. A single chord in the middle register
// cannot demonstrate that the two other voices have space to play around it.
const registerTrio: CorrectionRule = (n, ctx) => {
  for (const [track, lo, hi, label] of [
    ["bass", 24, 47, "C1–B2"],
    ["chords", 48, 84, "C3–C6"],
    ["mel", 60, 96, "C4–C7"],
  ] as const) {
    const notes = heard(n, track, 4);
    const fail = no(ctx, track);
    if (!notes.length) return fail(`Give the ${track} line sounding notes in ${label}`);
    const out = notes.find((e) => e.midi < lo || e.midi > hi);
    if (out)
      return fail(
        `Move ${noteName(out.midi, ctx.key ?? null)} on ${track} in bar ${R.floor(out.onset) + 1} into ${label}`,
        out.onset,
      );
    if (track === "mel" && !motion(melodyLine(notes)))
      return fail("Move between at least two note names on the mel line");
    for (const b of [0, 2]) {
      const phrase = notes.filter(
        (e) => R.lt(e.onset, rat(b + 2)) && R.lt(rat(b), R.add(e.onset, e.clipDur ?? e.dur)),
      );
      if (!phrase.length) return fail(`Let ${track} play in bars ${b + 1}–${b + 2} as well`, rat(b));
      if (
        track === "chords" &&
        !onsets(phrase).some(
          (t) => new Set(phrase.filter((e) => R.eq(e.onset, t)).map((e) => mod12(e.midi))).size >= 2,
        )
      )
        return fail(`Sound at least two note names together on chords in bars ${b + 1}–${b + 2}`, rat(b));
    }
  }
  return yes("The bass, chords and tune play in their own registers");
};

export const phraseGoals: Record<string, CorrectionRule> = {
  "first-riff": firstRiff,
  "melody-shape": melodyShape,
  "register-trio": registerTrio,
  "clash-release": clashRelease,
  "riff-replies": riffReplies,
};
