// Melody families: dictation (contour → degree pad → code → staff), echo (sing back), sight-singing,
// and the daily "Read it" family (two bars on the staff, the learner writes the code).
import type { Degree, KeySpec, ScaleMode } from "@oak/content-kit";
import { buildPiece, trackLine } from "../build.ts";
import {
  chordCode,
  degreeOfMidi,
  diatonicChord,
  MODE_STEPS,
  rnRoot,
  rnRootPc,
  spellMidi,
  stepToMidi,
  tonicMidi,
} from "../kernel.ts";
import { composeTune, melodyBarNode, type Tune } from "../ladder.ts";
import { closeVoices, type Voiced } from "../music.ts";
import { atom, type Node, rest, seq } from "../pat.ts";
import type { Rng } from "../types.ts";
import {
  cueOf,
  type GenCtx,
  type Generator,
  num,
  pickKey,
  pickSound,
  pickTempo,
  range,
  str,
  trialOf,
} from "./common.ts";
import { chordTrack, contextBar, pickOctave, register, singTargets, stepTrack } from "./keyed.ts";

/** A melodic line as scale steps of a seven-note mode (0 = tonic; may go below 0 or above 6). */
export function melodySteps(
  rng: Rng,
  opts: {
    length: number;
    lowest: number;
    highest: number;
    leaps: boolean;
    leapMax: number;
    endOnTonic?: boolean;
  },
): number[] {
  const out: number[] = [rng.pick([0, 2, 4].filter((s) => s >= opts.lowest && s <= opts.highest))];
  while (out.length < opts.length) {
    const cur = out[out.length - 1] as number;
    const moves = [-1, 1, -1, 1, -2, 2];
    if (opts.leaps) for (let k = 2; k <= opts.leapMax; k++) moves.push(k, -k);
    const options = moves.map((m) => cur + m).filter((s) => s >= opts.lowest && s <= opts.highest);
    out.push(rng.pick(options.length > 0 ? options : [cur]));
  }
  if (opts.endOnTonic) out[out.length - 1] = (out[out.length - 1] as number) >= 4 ? 7 : 0;
  return out;
}

/**
 * A short diatonic phrase as scale steps (0 = tonic), the material of dictation, echo and sight-singing:
 * it usually starts on a note of the tonic chord, moves mostly by step, leaps at most `leapMax` steps (1 = steps
 * only, 2 = up to a 3rd), turns back by step after a leap of a 4th or more, never repeats a note, stays in
 * [lowest, highest] and ends on 1, 3 or 5 (on 1 when `endOnTonic`), reached by step or by a skip of a 3rd.
 */
export function phraseSteps(
  rng: Rng,
  opts: {
    length: number;
    lowest: number;
    highest: number;
    leapMax: number;
    endOnTonic?: boolean;
    singleTurn?: boolean;
  },
): number[] {
  const { length, lowest, highest } = opts;
  const leapMax = Math.max(1, opts.leapMax);
  const inRange = (x: number) => x >= lowest && x <= highest;
  const stable = [-7, -5, -3, 0, 2, 4, 7, 9, 11].filter(
    (x) => inRange(x) && (opts.endOnTonic ? x % 7 === 0 : [0, 2, 4].includes(((x % 7) + 7) % 7)),
  );
  // An even number of notes moving strictly by step cannot both start and
  // finish on 1, 3 or 5 below the octave. For these short lines, let
  // 2, 4 or 6 lead into the tonic chord. Otherwise every draw falls back to
  // the same descending scale, giving away four- and six-note answers.
  const approach = leapMax === 1 && length % 2 === 0 && highest < 7;
  const starts = (approach ? [1, 3, 5] : [0, 2, 4]).filter(inRange);
  for (let attempt = 0; attempt < 60; attempt++) {
    const out: number[] = [rng.pick(starts.length > 0 ? starts : [lowest])];
    let ok = true;
    while (out.length < length && ok) {
      const cur = out[out.length - 1] as number;
      const prev = out[out.length - 2];
      const last = out.length === length - 1;
      const moves: number[] = [];
      const weights: number[] = [];
      for (let m = -leapMax; m <= leapMax; m++) {
        if (m === 0 || !inRange(cur + m)) continue;
        // After a leap of a 4th or more, step back the other way.
        if (
          prev !== undefined &&
          Math.abs(cur - prev) >= 3 &&
          (Math.sign(m) === Math.sign(cur - prev) || Math.abs(m) > 1)
        )
          continue;
        if (last && (!stable.includes(cur + m) || Math.abs(m) > 2)) continue;
        moves.push(m);
        weights.push(Math.abs(m) === 1 ? 4 : Math.abs(m) === 2 ? 2 : 1);
      }
      if (moves.length === 0) ok = false;
      else out.push(cur + rng.weighted(moves, weights));
    }
    if (ok && out.length === length) {
      // The four contour choices can describe at most one change of
      // direction. A zigzag is a good dictation but has no honest button.
      if (opts.singleTurn) {
        const moves = out.slice(1).map((s, i) => Math.sign(s - (out[i] as number)));
        if (moves.filter((d, i) => i > 0 && d !== moves[i - 1]).length > 1) continue;
      }
      return out;
    }
  }
  // Fallback: a stepwise descent onto the tonic.
  return Array.from({ length }, (_, i) => Math.min(highest, length - 1 - i));
}

const ARP_STEPS = [0, 2, 4, 6, 7, 9] as const;

/**
 * An arpeggio line over tonic chord tones (1 3 5 7 8 10): checks actual scale step for `endOnTonic`
 * (`step % 7 === 0`), never leaps into or out of leading tone 6, and resolves rising 4 → 6 up to 7.
 */
export function arpeggioSteps(rng: Rng, opts: { length: number; endOnTonic?: boolean }): number[] {
  const { length } = opts;
  const endOk = (step: number) =>
    opts.endOnTonic ? step % 7 === 0 : [0, 2, 4].includes(((step % 7) + 7) % 7);
  const starts = [0, 1, 2, 4];
  for (let attempt = 0; attempt < 60; attempt++) {
    const idxs: number[] = [rng.pick(starts)];
    let ok = true;
    while (idxs.length < length && ok) {
      const curIdx = idxs[idxs.length - 1] as number;
      const prevIdx = idxs[idxs.length - 2];
      const cur = ARP_STEPS[curIdx] as number;
      const last = idxs.length === length - 1;
      const moves: number[] = [];
      const weights: number[] = [];
      for (let m = -2; m <= 2; m++) {
        const nextIdx = curIdx + m;
        if (m === 0 || nextIdx < 0 || nextIdx >= ARP_STEPS.length) continue;
        const next = ARP_STEPS[nextIdx] as number;
        if ((cur === 6 || next === 6) && Math.abs(m) > 1) continue;
        if (cur === 6 && prevIdx !== undefined && prevIdx < curIdx && next !== 7) continue;
        if (last && !endOk(next)) continue;
        moves.push(nextIdx);
        weights.push(Math.abs(m) === 1 ? 4 : 2);
      }
      if (moves.length === 0) ok = false;
      else idxs.push(rng.weighted(moves, weights));
    }
    if (ok && idxs.length === length) return idxs.map((i) => ARP_STEPS[i] as number);
  }
  const tail = [0, 2, 4, 7, 4, 2, 0];
  return Array.from({ length }, (_, i) => {
    const rem = length - 1 - i;
    return rem < tail.length ? (tail[tail.length - 1 - rem] as number) : (tail[i % 4] as number);
  });
}

/**
 * One bar of a melody: quarters (rhythm given) or a mix of quarters, eighth pairs and halves. Halves sit on
 * beat 1 or 3 and nothing crosses a bar line: no ties, no dots, no pickup.
 */
function rhythmBars(
  rng: Rng,
  notes: (number | string)[],
  bars: number,
  varied: boolean,
  minNotes = 0,
): { nodes: Node[]; used: number } {
  const out: Node[] = [];
  let i = 0;
  for (let b = 0; b < bars; b++) {
    const beats: Node[] = [];
    const w: number[] = [];
    let beat = 0;
    while (beat < 4) {
      if (i >= notes.length) {
        beats.push(rest);
        w.push(4 - beat);
        beat = 4;
        break;
      }
      const remBeats = (bars - 1 - b) * 4 + (4 - beat);
      const need = minNotes - i;
      const r = rng.next();
      if (varied && i + 1 < notes.length && (need > remBeats || r < 0.25)) {
        beats.push(seq([atom(notes[i] as number), atom(notes[i + 1] as number)]));
        w.push(1);
        i += 2;
        beat += 1;
      } else if (varied && r < 0.4 && beat % 2 === 0 && (remBeats - 2) * 2 >= need - 1) {
        beats.push(atom(notes[i] as number));
        w.push(2);
        i += 1;
        beat += 2;
      } else {
        beats.push(atom(notes[i] as number));
        w.push(1);
        i += 1;
        beat += 1;
      }
    }
    out.push(w.every((x) => x === 1) ? seq(beats) : seq(beats, w));
  }
  return { nodes: out, used: i };
}

interface MelodyMaterial {
  key: KeySpec;
  octave: number;
  melodyBars: Node[];
  steps: (number | string)[];
  degrees: Degree[];
  midis: number[];
  bars: number;
  cueBars: number;
  tracks: ReturnType<typeof stepTrack>[];
  bpm: number;
  sound: string;
}
function melodyMaterial(ctx: GenCtx, withContext: boolean): MelodyMaterial {
  const mode = str<ScaleMode>(ctx.level, "mode", "major");
  const key = pickKey(ctx, mode);
  const [lo, _hi] = register(ctx, [57, 76]);
  const octave = pickOctave(ctx.rng, key, lo, lo + 11);
  const [minLen, maxLen] = range(ctx.level, "length", [3, 4]);
  const length = ctx.rng.int(minLen, maxLen);
  const [lowest, highest] = range(ctx.level, "steps", [0, 4]);
  const leapMax = num(ctx.level, "leapMax", 1);
  const plain = phraseSteps(ctx.rng, {
    length,
    lowest,
    highest,
    leapMax,
    endOnTonic: ctx.level.endOnTonic === true,
    singleTurn: ctx.level.ui === "contour",
  });
  // L7: chromatic neighbours / blue notes; L8: arpeggio lines (chord tones only).
  let steps: (number | string)[] = plain;
  if (ctx.level.chromatic === true) {
    const diatonic = MODE_STEPS[key.mode].map((x) => x % 12);
    const chromaticOpts = (s: number): string[] =>
      (["#", "b"] as const)
        .map((acc) => `${s}${acc}`)
        .filter((cand) => {
          const m = stepToMidi(cand, key, octave);
          const pcFromTonic = (((m - tonicMidi(key.tonic, octave)) % 12) + 12) % 12;
          return !diatonic.includes(pcFromTonic);
        });
    steps = plain.map((s, i) => {
      if (i > 0 && i < plain.length - 1 && ctx.rng.next() < 0.25 && s % 7 !== 0) {
        const opts = chromaticOpts(s);
        if (opts.length > 0) return ctx.rng.pick(opts);
      }
      return s;
    });
    const limit = Math.min(plain.length, minLen);
    if (!steps.slice(0, limit).some((s) => typeof s === "string")) {
      const interior = Array.from({ length: Math.max(0, limit - 2) }, (_, k) => k + 1).filter(
        (i) => (plain[i] as number) % 7 !== 0 && chromaticOpts(plain[i] as number).length > 0,
      );
      const any = Array.from({ length: limit }, (_, i) => i).filter(
        (i) => chromaticOpts(plain[i] as number).length > 0,
      );
      const pool = interior.length > 0 ? interior : any;
      if (pool.length > 0) {
        const at = ctx.rng.pick(pool);
        steps[at] = ctx.rng.pick(chromaticOpts(plain[at] as number));
      }
    }
  }
  if (ctx.level.arpeggio === true) {
    steps = arpeggioSteps(ctx.rng, {
      length,
      endOnTonic: ctx.level.endOnTonic === true,
    });
  }
  const bars = num(ctx.level, "bars", 1);
  if (ctx.level.overChords === true && withContext) return tuneMaterial(ctx, key, octave);
  const varied = ctx.level.rhythm === "dictated";
  const sound = pickSound(ctx);
  const bpm = pickTempo(ctx);
  const tracks = [];
  const placed = rhythmBars(ctx.rng, steps, bars, varied, varied ? minLen : 0);
  const melodyBars = placed.nodes;
  steps = steps.slice(0, placed.used);
  let cueBars = 0;
  const context = withContext ? contextBar(ctx, key, ctx.level.context ?? "cadence") : null;
  if (context) {
    cueBars = 1;
    tracks.push(chordTrack(ctx, key, [context, ...melodyBars.map(() => null)]));
    tracks.push(stepTrack(key, octave, [null, ...melodyBars], sound));
  } else tracks.push(stepTrack(key, octave, melodyBars, sound));
  const midis = steps.map((s) => stepToMidi(s, key, octave));
  const degrees = midis.map((m) => degreeOfMidi(m, { tonic: key.tonic, mode: "major" }));
  return { key, octave, melodyBars, steps, degrees, midis, bars, cueBars, tracks, bpm, sound };
}

/**
 * Melodic dictation over chords (U07's vocabulary, levels 5–6): a two-bar tune composed like a ladder L4
 * item (`composeTune`): a chord tone on beats 1 and 3, steps and small leaps that turn back, eighth pairs,
 * an ending on 1 over I, and at level 6 at least one passing or neighbour tone on a weak eighth. The cue bar
 * sets the key; the chords keep sounding, softly and below the tune, while it plays.
 */
function tuneMaterial(ctx: GenCtx, key: KeySpec, octave: number): MelodyMaterial {
  const nct = ctx.level.nct === true;
  const tune = composeTune(ctx.rng, 2, nct ? 3 : 2, { requireNct: nct }) as Tune;
  const melodyBars: Node[] = [];
  let i = 0;
  for (const r of tune.rhythms) {
    melodyBars.push(melodyBarNode(tune.steps.slice(i, i + r.length), r));
    i += r.length;
  }
  const context = contextBar(ctx, key, ctx.level.context ?? "cadence") as Voiced[];
  const under = closeVoices(tune.harmony.flat(), key, Math.max(57, tonicMidi(key.tonic, octave) - 8));
  const maxChord = Math.max(...under.flatMap((v) => v.midis));
  let melOctave = octave;
  while (Math.min(...tune.steps.map((st) => stepToMidi(st, key, melOctave))) <= maxChord) melOctave++;
  let k = 0;
  const chordBars = tune.harmony.map((h) => h.map(() => under[k++] as Voiced));
  const sound = pickSound(ctx);
  const tracks = [
    chordTrack(ctx, key, [context, ...chordBars], { gain: 0.4 }),
    stepTrack(key, melOctave, [null, ...melodyBars], sound),
  ];
  const midis = tune.steps.map((st) => stepToMidi(st, key, melOctave));
  const degrees = midis.map((m) => degreeOfMidi(m, { tonic: key.tonic, mode: "major" }));
  return {
    key,
    octave: melOctave,
    melodyBars,
    steps: tune.steps,
    degrees,
    midis,
    bars: 2,
    cueBars: 1,
    tracks,
    bpm: pickTempo(ctx),
    sound,
  };
}

/** A curriculum category, "contour", covers all four movements. Every line offers all four. */
export const CONTOUR_OPTIONS = ["up", "down", "arch", "valley"] as const;

function contour(midis: readonly number[]): (typeof CONTOUR_OPTIONS)[number] {
  // These lines have no repeated notes and at most one turn. Even a
  // semitone counts, and an arch can return exactly to its starting pitch.
  const up = (midis[1] as number) > (midis[0] as number);
  const endUp = (midis.at(-1) as number) > (midis.at(-2) as number);
  return up ? (endUp ? "up" : "arch") : endUp ? "valley" : "down";
}

export const melDictation: Generator = {
  name: "melody-dictation",
  generate(ctx) {
    const m = melodyMaterial(ctx, true);
    const ui = str(ctx.level, "ui", "degree-pad");
    const piece = buildPiece({ bpm: m.bpm, bars: m.cueBars + m.bars, tracks: m.tracks });
    const params = { key: m.key, octave: m.octave, steps: m.steps, cueBars: m.cueBars, ui };
    const cue = cueOf(ctx, { context: ctx.level.context ?? "cadence" });
    if (ui === "contour")
      return trialOf(piece, { choice: [contour(m.midis)] }, cue, {
        ...params,
        mode: "choice",
        options: [...CONTOUR_OPTIONS],
      });
    if (ui === "degree-pad")
      return trialOf(piece, { degrees: m.degrees }, cue, {
        ...params,
        mode: "choice",
        sequenceLen: m.degrees.length,
      });
    return trialOf(piece, { degrees: m.degrees }, cue, {
      ...params,
      mode: "code",
      answerTrack: "mel",
      answerFromBar: m.cueBars,
      answerBars: m.bars,
      answerKey: { key: m.key, octave: m.octave },
      // The response starts on the tune. Including the cadence or backing here would turn
      // a copy of the worked example into a wrong answer.
      ...(ui === "code"
        ? {
            answerCode: trackLine(stepTrack(m.key, m.octave, m.melodyBars, "piano")).line,
            starter: trackLine(
              stepTrack(
                m.key,
                m.octave,
                m.melodyBars.map(() => seq([rest, rest, rest, rest])),
                "piano",
              ),
            ).line,
          }
        : {}),
      // Written on the staff (levels 7–9), every length is one value the staff writes (a quarter, an eighth of a
      // pair, a half; the end of the line is a rest), so the lengths are graded as "Read it" grades them: a half
      // note and a quarter followed by a rest are different answers. The code levels (4–6) keep onsets and pitches.
      ...(ui === "staff-input" ? { gradeDurations: true } : {}),
    });
  },
};

export const melEcho: Generator = {
  name: "melody-echo",
  generate(ctx) {
    const m = melodyMaterial(ctx, true);
    const piece = buildPiece({ bpm: m.bpm, bars: m.cueBars + m.bars, tracks: m.tracks });
    const melEvents = piece.events.filter((e) => e.track === "mel");
    const start = m.cueBars;
    const shiftTargets = singTargets(
      ctx,
      melEvents.map((e) => e.midi as number),
      1,
    );
    const targets = melEvents.map((e, i) => {
      const on = (e.onset[0] / e.onset[1] - start) / piece.cps;
      const off = on + e.dur[0] / e.dur[1] / piece.cps;
      return { midi: (shiftTargets[i] as { midi: number }).midi, on, off };
    });
    return trialOf(
      piece,
      { midi: targets.map((t) => t.midi) },
      cueOf(ctx, { context: ctx.level.context ?? "cadence" }),
      {
        mode: "sing",
        key: m.key,
        singMode: "echo",
        cueBars: m.cueBars,
        singTargets: targets,
        responseAt: (m.cueBars + m.bars) / piece.cps,
      },
    );
  },
};

/** The staff view of a melody: note names with octave in the key's spelling, one duration per note. */
function staffOf(piece: ReturnType<typeof buildPiece>, key: KeySpec, track: string, clef: "treble" | "bass") {
  const evs = piece.events.filter((e) => e.track === track);
  return {
    clef,
    key,
    notes: evs.map((e) => spellMidi(e.midi as number, key).name),
    durations: evs.map((e) => `${e.dur[0]}/${e.dur[1]}`),
  };
}

export const melSight: Generator = {
  name: "melody-sight",
  generate(ctx) {
    const m = melodyMaterial(ctx, false);
    const piece = buildPiece({ bpm: m.bpm, bars: m.bars, tracks: m.tracks });
    const clef = str<"treble" | "bass">(ctx.level, "clef", "treble");
    const targets = singTargets(ctx, m.midis, 60 / m.bpm);
    return trialOf(
      piece,
      { midi: targets.map((t) => t.midi) },
      cueOf(ctx, { context: "tonic-chord", countInBars: 1, click: true }),
      {
        mode: "sing",
        key: m.key,
        singMode: "sight",
        showStaff: true,
        playFirst: false,
        degreeLabels: ctx.level.labels === true,
        staff: staffOf(piece, m.key, "mel", clef),
        singTargets: rhythmTargets(
          piece,
          "mel",
          targets.map((t) => t.midi),
        ),
        responseAt: 0,
      },
    );
  },
};
function rhythmTargets(piece: ReturnType<typeof buildPiece>, track: string, midis: number[]) {
  return piece.events
    .filter((e) => e.track === track)
    .map((e, i) => {
      const on = e.onset[0] / e.onset[1] / piece.cps;
      return { midi: midis[i] as number, on, off: on + e.dur[0] / e.dur[1] / piece.cps };
    });
}

// --- not.read ("Read it") -----------------------------------------------------------------------

export const notRead: Generator = {
  name: "notation-read",
  generate(ctx) {
    if (ctx.category === "lead-sheet") {
      const key = pickKey(ctx, "major");
      // U07.L09 S6 asks for the symbol above a bar and the first pitch below it.
      // Choose the bar separately from the contour. Every page has two rising
      // and two falling figures, any of which may start on a root, third or fifth.
      const degrees = ctx.rng.pick([
        [1, 6, 4, 5],
        [2, 5, 1, 6],
        [1, 4, 5, 1],
        [6, 2, 5, 1],
      ]);
      const chords = degrees.map((d) => diatonicChord(key, d));
      const symbols = chords.map((chord) => chordCode(rnRoot(chord, key), chord.quality));
      const readBar = ctx.rng.int(1, 4);
      const directions = ctx.rng.shuffle([1, 1, -1, -1]);
      const figures = chords.map((chord, i) => {
        const root = rnRootPc(chord, key);
        const tones = [root, root + (chord.quality === "maj" ? 4 : 3), root + 7];
        const from = ctx.rng.pick(tones);
        const direction = directions[i] as number;
        // Put both notes on the treble staff, no more than a fifth apart.
        const start = 60 + (from % 12);
        const jumps = tones.map((tone) => (direction * (tone - from) + 12) % 12);
        const move = direction * ctx.rng.pick(jumps.filter((n) => n > 0 && n <= 7));
        const first = start + (start + move < 60 ? 12 : 0);
        return [spellMidi(first, key), spellMidi(first + move, key)] as const;
      });
      const melody = figures.map((pair) => seq(pair.map((note) => atom(note.code))));
      const symbol = symbols[readBar - 1] as string;
      const pitch = (figures[readBar - 1] as (typeof figures)[number])[0].name;
      const voiced = closeVoices(chords, key, 60);
      const piece = buildPiece({
        bpm: pickTempo(ctx),
        bars: 4,
        tracks: [
          chordTrack(
            ctx,
            key,
            voiced.map((v) => [v]),
            { sound: "piano", gain: 0.36 },
          ),
          { label: "mel", src: "note", pat: { t: "alt", items: melody }, s: "triangle", gain: 0.43 },
        ],
      });
      return trialOf(piece, { text: [symbol, pitch] }, cueOf(ctx, { context: "none", replays: -1 }), {
        key,
        ui: "text",
        textKind: "lead-sheet",
        readBar,
        leadSheet: symbols,
        showStaff: true,
        playFirst: false,
        answerTrack: "mel",
        prompt: `Read bar ${readBar}. Type the chord symbol, a space, then the first melody note with its octave. Check the key signature. Use b for a flat or # for a sharp.`,
      });
    }
    const bass = ctx.category === "bass";
    // A beginner can read white keys on the treble staff at U02.L08. Signatures start at U03.L06.
    const plain = ctx.category === "treble" && ctx.level.keys === "C";
    const key = pickKey(ctx, "major");
    const [lo, hi] = bass ? [41, 59] : plain ? [60, 77] : [62, 79];
    const octave = pickOctave(ctx.rng, key, lo, hi - 7);
    const tonic = tonicMidi(key.tonic, octave);
    const lowest = Math.ceil(-7 * ((tonic - lo) / 12));
    const highest = Math.floor(7 * ((hi - tonic) / 12));
    const steps = melodySteps(ctx.rng, {
      length: 7,
      lowest: Math.max(-3, lowest),
      highest: Math.min(9, highest),
      leaps: true,
      leapMax: 3,
    });
    const melodyBars = rhythmBars(ctx.rng, steps, 2, !plain).nodes;
    const sound = pickSound(ctx);
    const melody = {
      label: "mel",
      src: "note" as const,
      pat: {
        t: "alt" as const,
        items: melodyBars.map((b) => mapAtoms(b, (v) => spellMidi(stepToMidi(v, key, octave), key).code)),
      },
      s: sound,
    };
    const piece = buildPiece({ bpm: pickTempo(ctx), bars: 2, tracks: [melody] });
    return trialOf(piece, {}, cueOf(ctx, { replays: -1 }), {
      mode: "code",
      ui: "code",
      key,
      showStaff: true,
      playFirst: false,
      staff: staffOf(piece, key, "mel", bass ? "bass" : "treble"),
      answerTrack: "mel",
      answerFromBar: 0,
      answerBars: 2,
      starter: 'mel: note("<[~ ~ ~ ~] [~ ~ ~ ~]>").s("piano")',
      answerCode: trackLine(melody).line,
      // A half note is not a quarter and a rest (U01.L05): the lengths on the staff are graded too.
      gradeDurations: true,
      prompt: plain
        ? "Read the treble staff. Put one note name and octave on each sounding beat in the two bars. Keep the rests you see."
        : `Read the ${bass ? "bass" : "treble"} staff. Write two bars of note names and octaves. Check the key signature. Two notes on one beat go in brackets.`,
    });
  },
};
function mapAtoms(node: Node, f: (v: string) => string): Node {
  switch (node.t) {
    case "atom":
      return { ...node, v: f(node.v) };
    case "rest":
      return node;
    default:
      return { ...node, items: node.items.map((n) => mapAtoms(n, f)) } as Node;
  }
}
