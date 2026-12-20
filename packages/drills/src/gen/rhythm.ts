// Rhythm families: pulse, echo, read, dictation, count, meter, subdivision, syncopation, swing, clave,
// odd-meter grouping (exercises §4.4 "Rhythm"). Rhythms are built beat by beat; each beat prints with the
// smallest division that holds its onsets, so the shown code reads like the counting the learner does.
import type { Answer, KeySpec, MeterId, Rat } from "@oak/content-kit";
import {
  BEAT_DIVISION_OPTIONS,
  CLAVE_GRIDS,
  CLAVE_OPTIONS,
  FEEL_OPTIONS,
  METER_GROUPINGS,
  R,
  rat,
  SWING_RATIO_OPTIONS,
} from "@oak/content-kit";
import { METERS } from "@oak/theory";
import { buildPiece, fmtNum, type Piece, type TrackSpec } from "../build.ts";
import { spellMidi } from "../kernel.ts";
import { alt, atom, chordOf, line, type Node, rest, seq } from "../pat.ts";
import type { Rng } from "../types.ts";
import {
  cueOf,
  type GenCtx,
  type Generator,
  jitter,
  num,
  pickClick,
  pickKit,
  pickTempo,
  str,
  type TrialBody,
  trialOf,
} from "./common.ts";
import {
  isWritten,
  type Span,
  type WrittenCategory,
  writtenMeter,
  writtenNeeds,
  writtenNode,
  writtenOnsets,
  writtenPhrase,
} from "./written.ts";

/** A quarter-note tempo expressed in the meter's tempo unit (eighths ×2, dotted quarters ×2/3). */
export function unitBpm(quarterBpm: number, meter: MeterId): number {
  const unit = METERS[meter].tempoUnit;
  return unit === "eighth"
    ? quarterBpm * 2
    : unit === "dottedQuarter"
      ? Math.round((quarterBpm * 2) / 3)
      : quarterBpm;
}

// --- beats --------------------------------------------------------------------------------------

/** One beat: `div` equal slots, `true` where a note starts. */
export interface Beat {
  div: number;
  hits: boolean[];
}
const B = (...hits: (0 | 1)[]): Beat => ({ div: hits.length, hits: hits.map((h) => h === 1) });

/** Prints a beat with the smallest division that keeps its onsets. */
function beatNode(beat: Beat, sound: string): Node {
  if (!beat.hits.some(Boolean)) return rest;
  for (const d of [1, 2, 3, 4, 6, 8, 12]) {
    if (beat.div % d !== 0) continue;
    const k = beat.div / d;
    if (beat.hits.every((h, i) => !h || i % k === 0)) {
      if (d === 1) return atom(sound);
      const slots = Array.from({ length: d }, (_, j) => (beat.hits[j * k] ? atom(sound) : rest));
      if (slots.every((s) => s.t === "atom")) return atom(sound, d);
      return seq(slots);
    }
  }
  return seq(beat.hits.map((h) => (h ? atom(sound) : rest)));
}
/** One bar of beats as a node: `bd [~ bd] bd*2 ~`. */
export function barNode(beats: readonly Beat[], sound: string): Node {
  const items = beats.map((b) => beatNode(b, sound));
  if (items.every((i) => i.t === "rest")) return seq([rest]);
  return seq(items);
}
/** Several bars: one bar plain, more bars as `< >`. */
export function barsNode(bars: readonly (readonly Beat[])[], sound: string): Node {
  if (bars.length === 1) return barNode(bars[0] as Beat[], sound);
  return { t: "alt", items: bars.map((b) => barNode(b, sound)) };
}
/** Onset positions of a grid (`steps` per bar) as beats of `perBeat` steps. */
export function gridBeats(hits: readonly number[], beats: number, perBeat: number): Beat[] {
  return Array.from({ length: beats }, (_, b) => ({
    div: perBeat,
    hits: Array.from({ length: perBeat }, (_, i) => hits.includes(b * perBeat + i)),
  }));
}

/** Onsets in seconds of a track's events. */
export function onsetsSec(
  piece: Piece,
  track: string,
  fromBar = 0,
  toBar = Number.POSITIVE_INFINITY,
): number[] {
  return piece.events
    .filter((e) => e.track === track)
    .map((e) => R.toNum(e.onset))
    .filter((t) => t >= fromBar && t < toBar)
    .map((t) => (t - fromBar) / piece.cps);
}

// --- beat vocabularies per ladder rung (rhy.echo / rhy.read / rhy.dictation) ----------------------

const VOCAB: Readonly<Record<string, Beat[]>> = {
  quarters: [B(1), B(1), B(1, 1)],
  rests: [B(0), B(0, 1), B(1, 1), B(1)],
  sixteenths: [B(1, 1, 1, 1), B(1, 1, 1, 0), B(1, 0, 1, 1)],
  // The echo family's "dotted" figure of U01.L06 (a hit, then one on the last sixteenth). Dotted values as
  // written lengths, ties, triplets and the compound bar are gen/written.ts (Rhythm II, U13).
  dotted: [B(1, 0, 0, 1)],
};
/**
 * The categories a family writes with lengths (gen/written.ts). The echo family's "dotted" is the older
 * beat figure; the reading and dictation families' "dotted" is U13.L03's dotted value.
 */
function writtenCategory(ctx: GenCtx, category: string): WrittenCategory | null {
  if (!isWritten(category)) return null;
  if (category === "dotted" && ctx.def.generator === "rhythm-echo") return null;
  return category;
}
/** Random bars from a vocabulary: the first beat always sounds (it anchors the echo), no bar is empty. */
export function randomBars(
  rng: Rng,
  vocab: readonly Beat[],
  beats: number,
  bars: number,
  newest: Beat[],
): Beat[][] {
  const out: Beat[][] = [];
  for (let b = 0; b < bars; b++) {
    const bar: Beat[] = [];
    for (let i = 0; i < beats; i++) {
      const pool = b === 0 && i === 0 ? vocab.filter((x) => x.hits[0]) : vocab;
      bar.push(rng.pick(pool.length > 0 ? pool : vocab));
    }
    // The level's new figure appears at least once, so the category is really asked.
    if (newest.length > 0 && !bar.some((x) => newest.includes(x)))
      bar[rng.int(1, beats - 1)] = rng.pick(newest);
    out.push(bar);
  }
  return out;
}

interface EchoMaterial {
  piece: Piece;
  bars: number;
  meter: MeterId;
  /** The beat-by-beat bars of the older levels (empty for a written phrase). */
  beats: Beat[][];
  /** A written phrase (Rhythm II): its spans, and what the staff needs to write it back. */
  written: { spans: Span[]; category: WrittenCategory; needs: ReturnType<typeof writtenNeeds> } | null;
}
function echoMaterial(ctx: GenCtx, over: { meter?: MeterId; bars?: number } = {}): EchoMaterial {
  // The category is the figure being asked; the vocabulary is every open figure of the level.
  const cat = ctx.category;
  const wcat = writtenCategory(ctx, cat);
  const sound = pickClick(ctx);
  if (wcat) {
    // A written phrase: dotted values, ties, triplets, 3/4 and 6/8 with their lengths in the code.
    const meter = writtenMeter(wcat);
    const bars = over.bars ?? num(ctx.level, "bars", 2);
    const tied = wcat === "tied" || wcat === "syncopation";
    const spans = writtenPhrase(ctx.rng, wcat, bars, {
      acrossBar: tied && bars >= 2 && ctx.rng.next() < 0.4,
    });
    const track: TrackSpec = {
      label: "perc",
      src: "s",
      pat: writtenNode(spans, sound),
      gain: jitter(ctx, 0.8),
    };
    const piece = buildPiece({ bpm: unitBpm(pickTempo(ctx), meter), meter, bars, tracks: [track] });
    return {
      piece,
      bars,
      meter,
      beats: [],
      written: { spans, category: wcat, needs: writtenNeeds(spans, wcat) },
    };
  }
  const meter: MeterId = str<MeterId>(ctx.level, "meter", "4/4");
  const spec = METERS[meter];
  const bars = num(ctx.level, "bars", 1);
  const open = ctx.level.categories.filter((c) => ctx.openCategories.includes(c));
  const vocab = [...new Set(["quarters", ...open])].flatMap((n) =>
    writtenCategory(ctx, n) ? [] : (VOCAB[n] ?? []),
  );
  const newest = VOCAB[cat] ?? [];
  const beats = randomBars(ctx.rng, vocab, spec.unitsPerBar, bars, newest);
  if (cat === "swing") {
    for (const bar of beats)
      for (let i = 0; i < bar.length; i++) if ((bar[i] as Beat).div > 2) bar[i] = B(1, 1);
    if (!beats.flat().some((b) => b.div === 2 && b.hits[1])) {
      const b = ctx.rng.int(0, beats.length - 1);
      const beat = ctx.rng.int(1, spec.unitsPerBar - 1);
      (beats[b] as Beat[])[beat] = B(1, 1);
    }
  }
  const track: TrackSpec = {
    label: "perc",
    src: "s",
    pat: barsNode(beats, sound),
    gain: jitter(ctx, 0.8),
    ...(cat === "swing" ? { swing: { amount: rat(1, 3), per: spec.unitsPerBar } } : {}),
  };
  const piece = buildPiece({ bpm: unitBpm(pickTempo(ctx), meter), meter, bars, tracks: [track] });
  return { piece, bars, meter, beats, written: null };
}

// --- rhy.pulse ----------------------------------------------------------------------------------

const GROOVES: Readonly<
  Record<string, { kick: number[]; snare: number[]; hats: number[]; target: number[] }>
> = {
  "four-on-floor": { kick: [0, 4, 8, 12], snare: [4, 12], hats: [2, 6, 10, 14], target: [0, 4, 8, 12] },
  backbeat: { kick: [0, 8], snare: [4, 12], hats: [0, 2, 4, 6, 8, 10, 12, 14], target: [0, 4, 8, 12] },
  "syncopated-kick": {
    kick: [0, 6, 8, 14],
    snare: [4, 12],
    hats: [0, 2, 4, 6, 8, 10, 12, 14],
    target: [0, 4, 8, 12],
  },
  sparse: { kick: [0, 10], snare: [12], hats: [2, 6, 10, 14], target: [0, 4, 8, 12] },
  "half-time": { kick: [0, 14], snare: [8], hats: [0, 2, 4, 6, 8, 10, 12, 14], target: [0, 4, 8, 12] },
};
export const pulse: Generator = {
  name: "rhythm-pulse",
  generate(ctx) {
    const g = GROOVES[ctx.category] ?? (GROOVES.backbeat as (typeof GROOVES)[string]);
    const bank = pickKit(ctx);
    const bars = 4;
    const mk = (label: string, s: string, hits: number[], gain: number): TrackSpec => ({
      label,
      src: "s",
      pat: barNode(gridBeats(hits, 4, 4), s),
      gain: jitter(ctx, gain),
      ...(bank ? { bank } : {}),
    });
    const piece = buildPiece({
      bpm: pickTempo(ctx),
      bars,
      tracks: [mk("kick", "bd", g.kick, 0.9), mk("snare", "sd", g.snare, 0.8), mk("hats", "hh", g.hats, 0.5)],
    });
    // Tap along from bar 2: the first bar is for finding the beat.
    const tapTargets: number[] = [];
    for (let b = 1; b < bars; b++) for (const s of g.target) tapTargets.push((b + s / 16) / piece.cps);
    return trialOf(piece, {}, cueOf(ctx, { replays: 0 }), {
      mode: "tap",
      groove: ctx.category,
      tapTargets,
      responseAt: 0,
      levels: ctx.levels,
    });
  },
};

// --- rhy.echo and rhy.read ------------------------------------------------------------------------

export const echo: Generator = {
  name: "rhythm-echo",
  generate(ctx) {
    const { piece, bars, meter, written } = echoMaterial(ctx);
    // The echo is tapped in the bars right after the stimulus, over the locked click.
    return trialOf(piece, {}, cueOf(ctx, { countInBars: 1, click: true }), {
      mode: "tap",
      meter,
      ...(written ? { figure: written.category } : {}),
      tapTargets: onsetsSec(piece, "perc"),
      responseAt: bars / piece.cps,
      levels: ctx.levels,
    });
  },
};
export const read: Generator = {
  name: "rhythm-read",
  generate(ctx) {
    const { piece, meter, written } = echoMaterial(ctx);
    // Shown on the staff, tapped after a count-in; the audio is the reveal.
    return trialOf(piece, {}, cueOf(ctx, { countInBars: 1, click: true, replays: 0 }), {
      mode: "tap",
      meter,
      ...(written ? { staffNeeds: written.needs, figure: written.category } : {}),
      showStaff: true,
      playFirst: false,
      tapTargets: onsetsSec(piece, "perc"),
      responseAt: 0,
      levels: ctx.levels,
    });
  },
};

// --- rhy.dictation ------------------------------------------------------------------------------

export const dictation: Generator = {
  name: "rhythm-dictation",
  generate(ctx) {
    if (ctx.category === "compound") return compoundDictation(ctx);
    const { piece, bars, meter, beats, written } = echoMaterial(ctx);
    const spec = METERS[meter];
    const ui = str(ctx.level, "ui", "grid");
    const cue = cueOf(ctx, { countInBars: 1, click: true });
    if (ui === "grid" && !written) {
      // Grid answer: the indices of the sounding cells, `stepsPerBar` per bar.
      const per = num(ctx.level, "stepsPerBeat", 2);
      const cells: string[] = [];
      beats.forEach((bar, b) => {
        bar.forEach((beat, i) => {
          beat.hits.forEach((h, j) => {
            const cell = (j * per) / beat.div;
            if (h && Number.isInteger(cell)) cells.push(String((b * spec.unitsPerBar + i) * per + cell));
          });
        });
      });
      return trialOf(piece, { choice: cells }, cue, {
        mode: "choice",
        ui: "grid",
        stepsPerBar: per * spec.unitsPerBar,
        gridBars: bars,
      });
    }
    // Code (L3+) and staff (L5+): the learner writes the rhythm; graded on onsets. A written phrase tells the
    // staff which values it needs (dots, ties, triplets), so the palette offers them and the reveal shows them.
    return trialOf(piece, {}, cue, {
      mode: "code",
      ui: written && ui === "grid" ? "staff-input" : ui,
      answerTrack: "perc",
      answerFromBar: 0,
      answerBars: bars,
      ...(written ? { staffNeeds: written.needs, figure: written.category } : {}),
    });
  },
};

/**
 * Compound-meter dictation (U13.L04, U13.L06): one bar of 12/8 on a twelve-step grid in four groups of three
 * ("1 la li 2 la li …"), the grid U13.L06 uses. The answer is the sounding cells.
 */
function compoundDictation(ctx: GenCtx): TrialBody {
  const meter: MeterId = "12/8";
  const halves = writtenPhrase(ctx.rng, "compound", 2);
  const span: Span = { bars: 1, values: halves.flatMap((h) => h.values) };
  const sound = pickClick(ctx);
  const piece = buildPiece({
    bpm: unitBpm(pickTempo(ctx), meter),
    meter,
    bars: 1,
    tracks: [{ label: "perc", src: "s", pat: writtenNode([span], sound), gain: jitter(ctx, 0.8) }],
  });
  const cells = writtenOnsets([span]).map((u) => String(u));
  return trialOf(piece, { choice: cells }, cueOf(ctx, { countInBars: 1, click: true }), {
    mode: "choice",
    ui: "grid",
    stepsPerBar: 12,
    gridBars: 1,
    gridGroups: [3, 3, 3, 3],
    figure: "compound",
  });
}

// --- rhy.count ----------------------------------------------------------------------------------

const COUNT_GRIDS: Readonly<Record<string, { meter: MeterId; perBeat: number; syl: string[] }>> = {
  eighths: { meter: "4/4", perBeat: 2, syl: ["", "&"] },
  sixteenths: { meter: "4/4", perBeat: 4, syl: ["", "e", "&", "a"] },
  triplets: { meter: "4/4", perBeat: 3, syl: ["", "trip", "let"] },
  compound: { meter: "6/8", perBeat: 3, syl: ["", "la", "li"] },
};
export const count: Generator = {
  name: "rhythm-count",
  generate(ctx) {
    const grid = COUNT_GRIDS[ctx.category] ?? (COUNT_GRIDS.eighths as (typeof COUNT_GRIDS)[string]);
    const spec = METERS[grid.meter];
    const steps = spec.unitsPerBar * grid.perBeat;
    const label = (k: number): string => `${Math.floor(k / grid.perBeat) + 1}${grid.syl[k % grid.perBeat]}`;
    // Choose neighbouring counts before choosing the clap. Any offered
    // count can sound, including the edges. Wrap at the bar line so
    // 4-and and 1 can be heard against one another too.
    const start = ctx.rng.int(0, steps - 1);
    const counts = Array.from({ length: 4 }, (_, i) => (start + i) % steps);
    const pos = ctx.rng.pick(counts);
    const all = Array.from({ length: steps }, (_, k) => k);
    const bank = pickKit(ctx);
    const bpm = unitBpm(pickTempo(ctx), grid.meter);
    // Keep a steady subdivision. Mark each beat and let beat one of each bar stand out.
    // These accents never depend on the position of the clap.
    const base = jitter(ctx, 0.42);
    const hats = line(all.map((k) => fmtNum(base * (k === 0 ? 1.52 : k % grid.perBeat === 0 ? 1.12 : 0.8))));
    const piece = buildPiece({
      bpm,
      meter: grid.meter,
      bars: 2,
      tracks: [
        {
          label: "hats",
          src: "s",
          pat: barNode(gridBeats(all, spec.unitsPerBar, grid.perBeat), "hh"),
          gain: hats,
          ...(bank ? { bank } : {}),
        },
        {
          label: "perc",
          src: "s",
          pat: {
            t: "alt",
            items: [seq([rest]), barNode(gridBeats([pos], spec.unitsPerBar, grid.perBeat), "cp")],
          },
          ...(bank ? { bank } : {}),
        },
      ],
    });
    const options = ctx.rng.shuffle(counts).map(label);
    return trialOf(piece, { choice: [label(pos)] }, cueOf(ctx), {
      mode: "choice",
      options,
      prompt: `Which count gets the clap in bar 2? Start again at 1 on the strongest tick. ${grid.perBeat === 2 ? "Count 1 & 2 & 3 & 4 &." : grid.meter === "6/8" ? "Count 1 la li 2 la li." : grid.perBeat === 3 ? "Count 1 trip let, 2 trip let, and so on." : "Count 1 e & a, 2 e & a, and so on."}`,
    });
  },
};

// --- rhy.meter ----------------------------------------------------------------------------------

/** Accent pattern (kick on group starts, snare on the other beats) of a meter, in eighths. */
function meterDrums(meter: MeterId): { kick: number[]; snare: number[]; hats: number[]; eighths: number } {
  const spec = METERS[meter];
  const eighths = spec.den === 8 ? spec.num : spec.num * 2;
  const groupStarts: number[] = [];
  if (spec.den === 8) {
    let at = 0;
    for (const g of spec.grouping) {
      groupStarts.push(at);
      at += g;
    }
  } else for (let b = 0; b < spec.num; b++) groupStarts.push(b * 2);
  return {
    kick: [0],
    snare: groupStarts.slice(1),
    hats: Array.from({ length: eighths }, (_, i) => i),
    eighths,
  };
}
// Reduce a four-bar groove to three audible roles. The bass marks the return,
// a keyboard plays the group heads, and quiet hats keep the same eighth
// pulse for both ways of grouping nine. No cue, spoken count or score.
function hearGroups(ctx: GenCtx, meter: MeterId): TrialBody {
  const shape = METERS[meter].grouping;
  const chords = ctx.rng.pick([
    [
      ["c3", "c4", "e4", "g4"],
      ["a2", "c4", "e4", "a4"],
      ["f2", "c4", "f4", "a4"],
      ["g2", "b3", "d4", "g4"],
    ],
    [
      ["d3", "d4", "f4", "a4"],
      ["g2", "d4", "g4", "bb4"],
      ["c3", "c4", "e4", "g4"],
      ["f2", "c4", "f4", "a4"],
    ],
    [
      ["a2", "c4", "e4", "a4"],
      ["f2", "c4", "f4", "a4"],
      ["d3", "d4", "f4", "a4"],
      ["e3", "b3", "e4", "g#4"],
    ],
  ] as const);
  const firstTone = ctx.rng.int(0, 2);
  const direction = ctx.rng.pick([1, 2]);
  const tune = alt(
    chords.map(([, ...pitches], bar) =>
      seq(
        shape.map((_, i) => atom(pitches[(firstTone + bar + i * direction) % 3] as string)),
        [...shape],
      ),
    ),
  );
  const bpm = unitBpm(3 * Math.round(pickTempo(ctx) / 3), meter);
  const piece = buildPiece({
    bpm,
    meter,
    bars: chords.length,
    tracks: [
      {
        label: "bass",
        src: "note",
        pat: alt(chords.map(([root]) => atom(root))),
        s: "fingerbass",
        gain: 0.67,
      },
      { label: "mel", src: "note", pat: tune, s: ctx.rng.pick(["piano", "marimba"]), gain: 0.74 },
      { label: "hats", src: "s", pat: atom("hh", METERS[meter].num), bank: "RolandTR909", gain: 0.31 },
    ],
  });
  return trialOf(piece, { choice: [meter] }, cueOf(ctx), {
    mode: "choice",
    options: ctx.level.categories.filter(
      (id) => ctx.openCategories.length === 0 || ctx.openCategories.includes(id) || id === ctx.category,
    ),
    prompt:
      "The bass changes at each new bar. Count the quiet ticks, starting at one on each higher note. Which groups fit?",
  });
}

/** Metric strong-beat positions (in eighths) for `melodyOnly`: downbeat plus secondary strong beats. */
function strongEighths(spec: (typeof METERS)[MeterId], d: ReturnType<typeof meterDrums>): number[] {
  if (spec.den === 8) return [0, ...d.snare];
  if (spec.id === "4/4") return [0, 4];
  if (spec.id === "5/4") return [0, (spec.grouping[0] ?? 3) * 2];
  return [0];
}

export const meterId: Generator = {
  name: "rhythm-meter",
  generate(ctx) {
    const meter = ctx.category as MeterId;
    const spec = METERS[meter] ?? METERS["4/4"];
    if (ctx.level.hearGroups === true) return hearGroups(ctx, spec.id);
    const d = meterDrums(spec.id);
    const bars = 4;
    const melodyOnly = ctx.level.melodyOnly === true;
    const tracks: TrackSpec[] = [];
    const eighthBeats = (hits: number[]): Node =>
      seq(Array.from({ length: d.eighths }, (_, i) => (hits.includes(i) ? atom("x") : rest)));
    if (melodyOnly) {
      // A 4-bar melody whose long, loud notes fall on metric strong beats and shorter, softer notes on weak beats.
      const strong = strongEighths(spec, d);
      const chordTones = [
        ["c4", "e4", "g4"],
        ["f4", "a4", "c5"],
        ["g4", "b4", "d5"],
        ["c4", "e4", "g4"],
      ] as const;
      const weakNotes = ["c4", "d4", "e4", "f4", "g4", "a4", "b3", "g3"] as const;
      const phraseBars = Array.from({ length: bars }, (_, barIdx) => {
        const tones = chordTones[barIdx % chordTones.length] as readonly string[];
        const items: Node[] = [];
        const weights: number[] = [];
        if (spec.den === 4) {
          for (let beat = 0; beat < spec.num; beat++) {
            const eighth = beat * 2;
            if (strong.includes(eighth)) {
              const pitch = barIdx === bars - 1 && beat === 0 ? "c4" : ctx.rng.pick(tones);
              items.push(atom(pitch));
              weights.push(2);
            } else {
              items.push(atom(ctx.rng.pick(weakNotes)));
              weights.push(1);
              const tailRest = (barIdx === bars - 1 && beat === spec.num - 1) || ctx.rng.next() < 0.5;
              items.push(tailRest ? rest : atom(ctx.rng.pick(weakNotes)));
              weights.push(1);
            }
          }
        } else {
          for (const g of spec.grouping) {
            const headLen = g > 2 ? 2 : 1;
            items.push(atom(barIdx === bars - 1 && items.length === 0 ? "c4" : ctx.rng.pick(tones)));
            weights.push(headLen);
            for (let k = headLen; k < g; k++) {
              items.push(ctx.rng.next() < 0.35 ? rest : atom(ctx.rng.pick(weakNotes)));
              weights.push(1);
            }
          }
        }
        return seq(items, weights);
      });
      const pat = alt(phraseBars);
      const gain = line(
        Array.from({ length: d.eighths }, (_, i) => fmtNum(i === 0 ? 1 : strong.includes(i) ? 0.8 : 0.55)),
      );
      tracks.push({ label: "mel", src: "note", pat, s: "piano", gain });
    } else {
      const bank = pickKit(ctx);
      const kitOf = bank ? { bank } : {};
      const sub = (hits: number[], s: string): Node => {
        const n = eighthBeats(hits);
        return replaceAtoms(n, s);
      };
      tracks.push({ label: "kick", src: "s", pat: sub(d.kick, "bd"), gain: jitter(ctx, 0.9), ...kitOf });
      if (d.snare.length > 0)
        tracks.push({ label: "snare", src: "s", pat: sub(d.snare, "sd"), gain: jitter(ctx, 0.7), ...kitOf });
      tracks.push({ label: "hats", src: "s", pat: sub(d.hats, "hh"), gain: jitter(ctx, 0.4), ...kitOf });
    }
    const piece = buildPiece({ bpm: unitBpm(pickTempo(ctx), spec.id), meter: spec.id, bars, tracks });
    return trialOf(piece, { choice: [spec.id] }, cueOf(ctx), {
      mode: "choice",
      options: (ctx.level.categories as string[]).filter(
        (c) => ctx.openCategories.length === 0 || ctx.openCategories.includes(c) || c === ctx.category,
      ),
    });
  },
};
function replaceAtoms(node: Node, s: string): Node {
  switch (node.t) {
    case "atom":
      return { ...node, v: s };
    case "seq":
      return { ...node, items: node.items.map((n) => replaceAtoms(n, s)) };
    case "stack":
    case "alt":
      return { ...node, items: node.items.map((n) => replaceAtoms(n, s)) };
    default:
      return node;
  }
}

// --- rhy.subdivision ----------------------------------------------------------------------------

const SUBDIVISIONS: Readonly<Record<string, number>> = { eighths: 2, triplets: 3, sixteenths: 4 };
/** The answers in U13.L05's words (BEAT_DIVISION_OPTIONS for two and three to the beat). */
const DIVISION_LABELS: Readonly<Record<string, string>> = {
  eighths: BEAT_DIVISION_OPTIONS.find((o) => o.id === "duple")?.label ?? "Two to the beat (eighths)",
  triplets: BEAT_DIVISION_OPTIONS.find((o) => o.id === "triplet")?.label ?? "Three to the beat (triplets)",
  sixteenths: "Four to the beat (sixteenths)",
};
export const subdivision: Generator = {
  name: "rhythm-subdivision",
  generate(ctx) {
    const mixed = ctx.level.mixed === true;
    const bank = pickKit(ctx);
    const per = SUBDIVISIONS[ctx.category] ?? 2;
    const beats: Beat[] = Array.from({ length: 4 }, (_, i) => {
      // Mixed level: the asked subdivision fills beats 3 and 4; beats 1–2 move in another one.
      const d = mixed && i < 2 ? ctx.rng.pick(Object.values(SUBDIVISIONS).filter((x) => x !== per)) : per;
      return { div: d, hits: Array.from({ length: d }, () => true) };
    });
    const piece = buildPiece({
      bpm: pickTempo(ctx),
      bars: 2,
      tracks: [
        {
          label: "hats",
          src: "s",
          pat: barNode(beats, "hh"),
          gain: jitter(ctx, 0.6),
          ...(bank ? { bank } : {}),
        },
        { label: "kick", src: "s", pat: line(["bd", null, "bd", null]), ...(bank ? { bank } : {}) },
        { label: "snare", src: "s", pat: line([null, "sd", null, "sd"]), ...(bank ? { bank } : {}) },
      ],
    });
    // The level's divisions the learner has met, slowest first, in BEAT_DIVISION_OPTIONS' words.
    const open = ctx.level.categories.filter((c) => ctx.openCategories.includes(c) || c === ctx.category);
    const options = Object.keys(SUBDIVISIONS).filter((c) => open.includes(c));
    return trialOf(piece, { choice: [ctx.category] }, cueOf(ctx), {
      mode: "choice",
      options,
      optionLabels: Object.fromEntries(options.map((o) => [o, DIVISION_LABELS[o] as string])),
      prompt: mixed ? "How do the hats move in beats 3 and 4?" : "How do the hats move?",
    });
  },
};

// --- rhy.syncopation ----------------------------------------------------------------------------

const DISPLACED_RIFFS: readonly (readonly (string | null)[])[] = [
  ["c4", null, "e4", "g4", "a4", null, "g4", null],
  ["d4", null, "f4", "a4", "g4", null, "f4", null],
  ["g4", null, "b4", "d5", "c5", null, "b4", null],
  ["a4", null, "c5", "e5", "d5", null, "c5", null],
];
const DISPLACED_LABELS: Readonly<Record<"straight" | "displaced", string>> = {
  straight: "On the beat (straight)",
  displaced: "Shifted an eighth late (displaced)",
};

export const syncopation: Generator = {
  name: "rhythm-syncopation",
  generate(ctx) {
    const bank = pickKit(ctx);
    const kitOf = bank ? { bank } : {};
    if (ctx.category === "displaced") {
      const shifted = ctx.rng.next() < 0.5;
      const baseRiff = ctx.rng.pick(DISPLACED_RIFFS);
      const riff = shifted ? [baseRiff[7] as string | null, ...baseRiff.slice(0, 7)] : [...baseRiff];
      const sound = ctx.rng.pick(["clav", "rhodes", "piano"]);
      const piece = buildPiece({
        bpm: pickTempo(ctx),
        bars: 2,
        tracks: [
          {
            label: "hats",
            src: "s",
            pat: barNode(gridBeats([0, 2, 4, 6, 8, 10, 12, 14], 4, 4), "hh"),
            gain: jitter(ctx, 0.4),
            ...kitOf,
          },
          {
            label: "snare",
            src: "s",
            pat: barNode(gridBeats([4, 12], 4, 4), "sd"),
            gain: jitter(ctx, 0.7),
            ...kitOf,
          },
          {
            label: "kick",
            src: "s",
            pat: barNode(gridBeats([0, 8], 4, 4), "bd"),
            gain: jitter(ctx, 0.85),
            ...kitOf,
          },
          {
            label: "keys",
            src: "note",
            pat: line(riff),
            s: sound,
            gain: jitter(ctx, 0.75),
          },
        ],
      });
      const answer = shifted ? "displaced" : "straight";
      return trialOf(piece, { choice: [answer] }, cueOf(ctx), {
        mode: "choice",
        options: ["straight", "displaced"],
        optionLabels: DISPLACED_LABELS,
        prompt:
          "Listen to the riff against the drums. Does it start on the beat, or is it displaced an eighth note late?",
      });
    }
    const cells = (() => {
      switch (ctx.category) {
        case "anticipation":
          return [ctx.rng.pick([6, 14])];
        case "offbeat-8th":
          return [ctx.rng.pick([2, 6, 10, 14])];
        case "offbeat-16th":
          return [ctx.rng.pick([1, 3, 5, 7, 9, 11, 13, 15])];
        default: {
          const a = ctx.rng.pick([2, 3, 6, 7]);
          const b = ctx.rng.pick([10, 11, 13, 14, 15]);
          return [a, b];
        }
      }
    })();
    // The kick keeps beats 1 and 3, except that a push into beat 3 takes its place ("it arrives early"): the
    // near miss of every pushed kick is the kick on the beat next to it.
    const pushesThree = cells.some((c) => c === 6 || c === 7);
    const bassHits = [...new Set([0, ...(pushesThree ? [] : [8]), ...cells])].sort((a, b) => a - b);
    const piece = buildPiece({
      bpm: pickTempo(ctx),
      bars: 2,
      tracks: [
        {
          label: "hats",
          src: "s",
          pat: barNode(gridBeats([0, 2, 4, 6, 8, 10, 12, 14], 4, 4), "hh"),
          gain: jitter(ctx, 0.45),
          ...kitOf,
        },
        {
          label: "snare",
          src: "s",
          pat: barNode(gridBeats([4, 12], 4, 4), "sd"),
          gain: jitter(ctx, 0.7),
          ...kitOf,
        },
        {
          label: "kick",
          src: "s",
          pat: barNode(gridBeats(bassHits, 4, 4), "bd"),
          gain: jitter(ctx, 0.9),
          ...kitOf,
        },
      ],
    });
    return trialOf(piece, { choice: cells.map((c) => `c${c}`) }, cueOf(ctx), {
      mode: "choice",
      ui: "click-cell",
      stepsPerBar: 16,
      prompt: cells.length > 1 ? "Click the two kicks off the beat." : "Click the kick that is off the beat.",
    });
  },
};

// --- rhy.swing ----------------------------------------------------------------------------------

/**
 * The swing amounts of the feels, the `swingBy` amounts of content-kit `SWING_FEELS` (one table: straight 1:1,
 * light .2 = 3:2, swung 1/3 = 2:1, hard .5 = 3:1). U11.L07 calls the 2:1 feel "swung"; R1.L02 names it
 * "triplet swing".
 */
const SWING: Readonly<Record<string, Rat | null>> = {
  straight: null,
  light: rat(1, 5),
  swung: rat(1, 3),
  hard: rat(1, 2),
};
/** The category of each feel as `SWING_RATIO_OPTIONS` names it (level 4, R1.L02). */
export const RATIO_ID: Readonly<Record<string, string>> = {
  straight: "straight",
  light: "light",
  swung: "triplet",
  hard: "hard",
};
/**
 * The feels as U11.L07 names them (FEEL_OPTIONS for straight and swung): "swung" puts the off-beat eighth two
 * thirds of the way through the beat (long–short, 2:1); light swing a little less (3:2), hard swing more (3:1).
 */
const FEEL_LABELS: Readonly<Record<string, string>> = {
  ...Object.fromEntries(FEEL_OPTIONS.map((o) => [o.id, o.label])),
  light: "Light swing: a little long–short",
  hard: "Hard swing: very long–short",
};
const RATIO_LABELS: Readonly<Record<string, string>> = Object.fromEntries(
  SWING_RATIO_OPTIONS.map((o) => [o.id, o.label]),
);
export const swingFeel: Generator = {
  name: "rhythm-swing",
  generate(ctx) {
    // Level 4 (R1.L02, swing ratios): the four feels by their ratio, on the eighths or on the sixteenths
    // (`.swingBy(a, 8)` in 4/4); half the trials swing the sixteenths, R1.L02's new idea.
    const ratios = ctx.level.ratios === true;
    const sixteenths = ratios ? ctx.rng.next() < 0.5 : ctx.level.sixteenths === true;
    const full = ctx.level.full === true || ratios;
    const amount = SWING[ctx.category] ?? null;
    const bank = pickKit(ctx);
    const kitOf = bank ? { bank } : {};
    const tracks: TrackSpec[] = [
      {
        label: "hats",
        src: "s",
        pat: seq([atom("hh", sixteenths ? 16 : 8)]),
        gain: jitter(ctx, 0.6),
        ...(amount ? { swing: { amount, per: sixteenths ? 8 : 4 } } : {}),
        ...kitOf,
      },
      { label: "kick", src: "s", pat: line(["bd", null, "bd", null]), ...kitOf },
      { label: "snare", src: "s", pat: line([null, "sd", null, "sd"]), ...kitOf },
    ];
    if (full) {
      const k = ctx.rng.pick([0, 5, 7, 9]);
      const roots = [36 + k, 43 + k];
      const bassBar = (m: number) =>
        sixteenths
          ? line([
              midiName(m),
              null,
              null,
              null,
              null,
              null,
              null,
              midiName(m),
              midiName(m),
              null,
              null,
              null,
              midiName(m + 7),
              null,
              null,
              midiName(m + 7),
            ])
          : line([midiName(m), null, null, midiName(m), null, null, midiName(m + 7), null]);
      tracks.push({
        label: "bass",
        src: "note",
        pat: { t: "alt", items: roots.map(bassBar) },
        s: "upright",
        ...(amount ? { swing: { amount, per: sixteenths ? 8 : 4 } } : {}),
      });
    }
    const piece = buildPiece({ bpm: pickTempo(ctx), bars: 2, tracks });
    // Only the feels the level offers and the learner has met, in order from straight to hard.
    const open = ctx.level.categories.filter((c) => ctx.openCategories.includes(c) || c === ctx.category);
    const feels = ["straight", "light", "swung", "hard"].filter((c) => open.includes(c));
    if (ratios) {
      const options = feels.map((f) => RATIO_ID[f] as string);
      return trialOf(piece, { choice: [RATIO_ID[ctx.category] as string] }, cueOf(ctx), {
        mode: "choice",
        options,
        optionLabels: Object.fromEntries(options.map((o) => [o, RATIO_LABELS[o] as string])),
        subdivision: sixteenths ? 16 : 8,
        prompt: sixteenths
          ? "The sixteenths: how hard do they swing?"
          : "The eighths: how hard do they swing?",
      });
    }
    return trialOf(piece, { choice: [ctx.category] }, cueOf(ctx), {
      mode: "choice",
      options: feels,
      optionLabels: Object.fromEntries(feels.map((o) => [o, FEEL_LABELS[o] as string])),
      prompt: feels.length > 2 ? "Straight, or how much swing?" : "Straight or swung?",
    });
  },
};
const NAMES = ["c", "c#", "d", "eb", "e", "f", "f#", "g", "ab", "a", "bb", "b"];
const midiName = (m: number): string => `${NAMES[m % 12]}${Math.floor(m / 12) - 1}`;

// --- rhy.clave ----------------------------------------------------------------------------------

/**
 * Onsets on a 16-step grid per bar: content-kit `CLAVE_GRIDS` (son and rumba, 3-2 and 2-3, the two-bar 8th
 * grid) read at 16 steps, and the one-bar cells of R3.L01 (E(3,8) and E(5,8) on the 8th grid).
 */
const CLAVES: Readonly<Record<string, number[][]>> = {
  tresillo: [[0, 6, 12]],
  cinquillo: [[0, 4, 6, 10, 12]],
  straight: [[0, 4, 8, 12]],
  ...Object.fromEntries(
    (["son", "rumba"] as const).flatMap((type) =>
      (["3-2", "2-3"] as const).map((dir) => [
        `${type}-${dir}`,
        CLAVE_GRIDS[type][dir].map((bar) => bar.map(([n, d]) => (n * 16) / d)),
      ]),
    ),
  ),
};
/** The answers' words: CLAVE_OPTIONS for the claves (its ids written "son 3-2"), R3.L01's for the cells. */
const CLAVE_LABELS: Readonly<Record<string, string>> = {
  tresillo: "Tresillo: three, (3,8)",
  cinquillo: "Cinquillo: five, (5,8)",
  straight: "Straight: four on the beat",
  ...Object.fromEntries(CLAVE_OPTIONS.map((o) => [o.id.replace(" ", "-"), o.label])),
};
export const clave: Generator = {
  name: "rhythm-clave",
  generate(ctx) {
    const bars = CLAVES[ctx.category] ?? (CLAVES.tresillo as number[][]);
    const full = ctx.level.full === true;
    const bank = pickKit(ctx);
    const kitOf = bank ? { bank } : {};
    // Every level plays the kick and the hats the same in both bars (R3.L01–L02: "the kick and hats fixed, the
    // rimshot changes"). A clave's direction only exists against the phrase, so a two-bar figure is heard over
    // a two-bar bass vamp (I in bar 1, V in bar 2): bar 1 is marked before the question is asked.
    const tracks: TrackSpec[] = [
      {
        label: "perc",
        src: "s",
        pat: barsNode(
          bars.map((b) => gridBeats(b, 4, 4)),
          "rim",
        ),
        gain: jitter(ctx, 0.85),
        ...kitOf,
      },
      { label: "hats", src: "s", pat: seq([atom("hh", 8)]), gain: jitter(ctx, 0.3), ...kitOf },
      { label: "kick", src: "s", pat: line(["bd", null, null, "bd"]), gain: jitter(ctx, 0.6), ...kitOf },
    ];
    const twoBar = bars.length === 2;
    const k = ctx.rng.pick([0, 2, 5, 7, 9]);
    if (twoBar || full) {
      // A bass on 1, the "and" of 2 and beat 4 (beat 1 marks the bar): the root of I in bar 1, of V in bar 2.
      const root = 36 + k;
      const fifth = root + 7 > 47 ? root - 5 : root + 7;
      tracks.push({
        label: "bass",
        src: "note",
        pat: {
          t: "alt",
          items: [root, fifth].map((m) =>
            line([midiName(m), null, null, midiName(m), null, null, midiName(m), null]),
          ),
        },
        s: "upright",
        gain: jitter(ctx, 0.7),
      });
    }
    if (full) {
      // In a full groove (level 4) a piano plays the I and the V7 on the bar lines, the clave a little softer.
      const key: KeySpec = {
        tonic: (["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"] as const)[k] ?? "C",
        mode: "major",
      };
      const tonic = 60 + (k > 5 ? k - 12 : k);
      const I = [tonic, tonic + 4, tonic + 7].map((m) => spellMidi(m, key).code);
      const V7 = [tonic - 1, tonic + 2, tonic + 5, tonic + 7].map((m) => spellMidi(m, key).code);
      tracks.push({
        label: "keys",
        src: "note",
        pat: { t: "alt", items: [I, V7].map((c) => seq([chordOf(c), rest, rest, rest])) },
        s: "piano",
        gain: jitter(ctx, 0.45),
      });
    }
    const piece = buildPiece({ bpm: pickTempo(ctx), bars: 2, tracks });
    const open = ctx.level.categories.filter((c) => ctx.openCategories.includes(c) || c === ctx.category);
    return trialOf(piece, { choice: [ctx.category] }, cueOf(ctx), {
      mode: "choice",
      options: open,
      optionLabels: Object.fromEntries(open.map((o) => [o, CLAVE_LABELS[o] ?? o])),
      prompt: twoBar ? "Which clave, and which way round from bar 1?" : "Which rhythm does the rim play?",
    });
  },
};

// --- rhy.odd-grouping ---------------------------------------------------------------------------

/**
 * Odd-meter groupings (R2.L01–L02): a category "7/8:2+2+3" plays two bars of that meter with the kick on 1 and
 * the snare on every other group start, the hi-hat on every unit (eighths in 7/8 and 9/8, quarters in 5/4)
 * accented on the group starts. The tempo is the meter's own unit (contracts §6.9): 7/8 and 9/8 run at 200–260
 * eighths a minute (R2.L01 plays 7/8 at 240), 5/4 at 100–130 quarters. The options are the groupings of the
 * trial's meter that the learner has met (content-kit `METER_GROUPINGS`), so 2+2+3 is always heard against its
 * rotations; `grouping` carries the sizes for the planned grouping widget.
 */
export const oddGrouping: Generator = {
  name: "rhythm-odd-grouping",
  generate(ctx) {
    const [meterText, groupText] = ctx.category.split(":") as [string, string];
    const meter = meterText as MeterId;
    const groups = groupText.split("+").map(Number);
    const total = groups.reduce((s, g) => s + g, 0);
    const starts: number[] = [];
    let at = 0;
    for (const g of groups) {
      starts.push(at);
      at += g;
    }
    const melodyOnly = ctx.level.melodyOnly === true;
    const tracks: TrackSpec[] = [];
    if (melodyOnly) {
      const notes = ["d4", "e4", "f#4"];
      const melAccents = line(
        Array.from({ length: total }, (_, i) => fmtNum(i === 0 ? 1 : starts.includes(i) ? 0.85 : 0.6)),
      );
      tracks.push({
        label: "mel",
        src: "note",
        pat: seq(
          Array.from({ length: total }, (_, i) =>
            atom(i === 0 ? "d5" : starts.includes(i) ? "a4" : ctx.rng.pick(notes)),
          ),
        ),
        s: "piano",
        gain: melAccents,
      });
    } else {
      const accents = line(Array.from({ length: total }, (_, i) => fmtNum(starts.includes(i) ? 1 : 0.5)));
      const bank = pickKit(ctx);
      const kitOf = bank ? { bank } : {};
      tracks.push({ label: "hats", src: "s", pat: seq([atom("hh", total)]), gain: accents, ...kitOf });
      tracks.push({
        label: "kick",
        src: "s",
        pat: seq(
          Array.from({ length: total }, (_, i) =>
            i === 0 ? atom("bd") : starts.includes(i) ? atom("sd") : rest,
          ),
        ),
        ...kitOf,
      });
    }
    const piece = buildPiece({ bpm: unitBpm(pickTempo(ctx), meter), meter, bars: 2, tracks });
    const known = new Set((METER_GROUPINGS[meter] ?? []).map((g) => g.join("+")));
    const open = ctx.level.categories.filter(
      (c) => (ctx.openCategories.includes(c) || c === ctx.category) && c.startsWith(`${meter}:`),
    );
    const options = open.map((c) => c.slice(meter.length + 1)).filter((g) => known.has(g));
    const unit = METERS[meter].tempoUnit === "quarter" ? "beats" : "eighths";
    return trialOf(piece, { choice: [groupText] }, cueOf(ctx), {
      mode: "choice",
      meter,
      grouping: groups,
      options,
      optionLabels: Object.fromEntries(options.map((o) => [o, o.replaceAll("+", " + ")])),
      prompt: `Two bars of ${meter.replace("i", "")}: how are the ${unit} grouped?`,
    });
  },
};

export type { Answer };
