// Four-bar composition briefs. A chord's lowest voice cannot stand in for the learner's bass track.
// Work from the pitches that sounded so names, degrees, inversion, rhythm and instrument can all change.
import type { NEvent, Rat } from "@oak/content-kit";
import { R, rat } from "@oak/content-kit";
import { chordPcs, identifyChord, METERS, parseChordSymbol } from "@oak/theory";
import { inCycles, locAt, mod12, onsets, pitched, ratKey } from "../analyze/events.ts";
import { soundingNotes } from "../analyze/instrument-pitch.ts";
import { type Note as MelodyNote, melodyLine } from "../analyze/melody.ts";
import { periodOf, selectTrack } from "../analyze/tracks.ts";
import { noteName } from "../match/common.ts";
import type { Normalized } from "../types.ts";
import { approachPhrase } from "./approach-phrase.ts";
import { arrangementGoal } from "./arrangement-goals.ts";
import { colourPhrase } from "./colour-phrase.ts";
import type { RubricContext } from "./context.ts";
import type { CorrectionEval, CorrectionRule } from "./corrections-rules.ts";
import { placeText } from "./corrections-rules.ts";
import { type VoicedChord, voicingGateCheck } from "./harmony-rules.ts";
import { usesMethodOnTracks } from "./oak2-pitch.ts";
import { phraseGoals } from "./phrase-goals.ts";
import { chartPhrase, minorTurn } from "./section-phrase.ts";
import { soloOnChart } from "./solo-on-chart.ts";
import { triadPhrase } from "./triad-phrases.ts";

type Note = NEvent & { midi: number };
const notes = (n: Normalized, track: string) =>
  pitched(selectTrack(n, track)).filter((e) => !e.drum && e.gain > 0 && R.lt(rat(0), e.clipDur ?? e.dur));
const fail = (ctx: RubricContext, track: string, at: Rat, detail: string): CorrectionEval => ({
  ok: false,
  value: 0,
  target: 1,
  detail,
  where: locAt(at, ctx, { track }),
});
const pass = (detail: string): CorrectionEval => ({ ok: true, value: 1, target: 1, detail });
const name = (note: Note, ctx: RubricContext) => noteName(note.midi, ctx.key ?? null);
const barOf = (notes: Note[], bar: number) => inCycles(notes, bar, bar + 1);
// The second turn might change only how far a note carries. Read its
// sounding length when deciding whether the first turn really repeats.
function loopBars(chartBars: number, notes: Note[], ctx: RubricContext) {
  const sounding = notes.map((e) => (e.clipDur ? { ...e, dur: e.clipDur } : e));
  return Math.max(chartBars, periodOf(sounding, 8, Math.min(ctx.bars ?? 8, 8)));
}

function holdsAt(e: Note, at: Rat) {
  const end = R.add(e.onset, e.clipDur ?? e.dur);
  // Brief legato tails across a change are not another harmony. Use
  // chordSlots' eighth-bar minimum only for an extension past the written end.
  return R.lt(at, end) && (R.lt(at, R.add(e.onset, e.dur)) || R.lte(R.add(at, rat(1, 8)), end));
}

// A common tone can be tied into the next chord. Check that it is still
// sounding when the new voices enter, even if they play after beat one.
function harmonyInBar(chords: Note[], bar: number) {
  const hits = barOf(chords, bar);
  const start = rat(bar);
  const at = hits[0]?.onset ?? start;
  const held = chords.filter((e) => R.lt(e.onset, start) && holdsAt(e, at));
  return { hits, voices: [...held, ...hits] };
}
const sameClasses = (notes: Note[], wanted: readonly number[]) => {
  const pcs = new Set(notes.map((e) => mod12(e.midi)));
  return pcs.size === wanted.length && wanted.every((pc) => pcs.has(pc));
};
function readChart(plan: unknown) {
  if (!Array.isArray(plan) || !plan.length) return [];
  return plan.map((symbol: unknown) => {
    const chord = typeof symbol === "string" ? parseChordSymbol(symbol) : null;
    return chord ? { name: String(symbol), root: chord.rootPc, pcs: [...chordPcs(chord)] as number[] } : null;
  });
}

// U05.L06 supplies the harmony in the Band. Later lessons supply it in an editable second part.
// Grade a four-bar chart once, or both turns when the learner varies the second four bars.
const bassAgainstChords: CorrectionRule = (n, ctx, p) => {
  const piece = p.soundingNotes ? soundingNotes(n) : n;
  const bass = notes(piece, "bass");
  const chords = notes(piece, "chords");
  const chart = readChart(p.chart);
  if (!chart.length || chart.some((c) => !c))
    return fail(ctx, "chords", rat(0), "Choose a chord for each bar");
  if (!bass.length) return fail(ctx, "bass", rat(0), "Give the `bass` line pitched notes under the chords");
  const part = p.part;
  const bars = part === "walk" ? chart.length : loopBars(chart.length, [...bass, ...chords], ctx);
  const starts: Note[] = [];
  const ends: Note[] = [];
  const wrong: Note[] = [];
  let total = 0;
  let cells = 0;
  let inversions = 0;
  for (let b = 0; b < bars; b++) {
    const expected = chart[b % chart.length];
    if (!expected) return fail(ctx, "chords", rat(b), "Choose a chord for each bar");
    const { name: symbol, root, pcs } = expected;
    const at = rat(b);
    const line = barOf(bass, b);
    const harmony = harmonyInBar(chords, b).voices;
    if (p.band !== true && !sameClasses(harmony, pcs))
      return fail(
        ctx,
        "chords",
        at,
        `Keep ${symbol} on the chords line in bar ${b + 1} so you can hear the bass against it`,
      );
    const first = line[0];
    const last = line.at(-1);
    if (!first || !last || (part !== "cell" && !R.eq(first.onset, at)))
      return fail(
        ctx,
        "bass",
        at,
        part === "cell"
          ? `Play the bass under ${symbol} in bar ${b + 1}`
          : `Start a bass note on beat 1 of bar ${b + 1}, under ${symbol}`,
      );
    if (p.band === true) {
      const high = line.find((e) => e.midi > 48 || e.midi < 24);
      if (high)
        return fail(
          ctx,
          "bass",
          high.onset,
          `Move ${name(high, ctx)} in ${placeText(high.onset, ctx)} into the bass range, C1 to C3`,
        );
    } else {
      const low = Math.min(...harmony.map((e) => e.midi));
      // The U17 two-key degree plan doubles the piano’s low D and E. A root can reinforce
      // that bottom voice without dropping an octave, as long as it stays at the bottom.
      const bottom = part === "cell" ? Math.min(...line.map((e) => e.midi)) : first.midi;
      if (bottom > low || (bottom === low && p.doubleRoot !== true))
        return fail(ctx, "bass", first.onset, `Take the bass below the ${symbol} chord in bar ${b + 1}`);
    }
    const stacked = line.find((e, i) => {
      const previous = line[i - 1];
      return previous && R.eq(e.onset, previous.onset) && e.midi !== previous.midi;
    });
    if (stacked)
      return fail(
        ctx,
        "bass",
        stacked.onset,
        `Choose one bass note at a time in ${placeText(stacked.onset, ctx)}`,
      );
    if (part === "cell") {
      const roots = line.filter((e) => mod12(e.midi) === root);
      const fifth = (e: Note) => mod12(e.midi - root) === 7;
      if (roots.length && (line.some(fifth) || new Set(roots.map((e) => e.midi)).size > 1)) cells++;
      wrong.push(...line.filter((e) => mod12(e.midi) !== root && !fifth(e)));
      total += line.length;
      continue;
    }
    if (part === "member" || part === "walk") {
      if (!pcs.includes(mod12(first.midi)))
        return fail(
          ctx,
          "bass",
          at,
          `Replace ${name(first, ctx)} on beat 1 of bar ${b + 1} with a note of ${symbol}`,
        );
      if (mod12(first.midi) !== root) inversions++;
    } else if (mod12(first.midi) !== root)
      return fail(
        ctx,
        "bass",
        at,
        `On beat 1 of bar ${b + 1}, replace ${name(first, ctx)} with the root of ${symbol}`,
      );
    if (part === "walk") {
      const prev = starts.at(-1);
      if (prev && ![1, 2].includes(prev.midi - first.midi))
        return fail(
          ctx,
          "bass",
          at,
          `From ${name(prev, ctx)} in bar ${b}, step down one or two half steps to a note of ${symbol} in bar ${b + 1}`,
        );
    }
    starts.push(first);
    ends.push(last);
  }
  if (part === "cell") {
    const bad = wrong[0];
    if (bad && wrong.length > total / 10)
      return fail(
        ctx,
        "bass",
        bad.onset,
        `Try a root, 5th or octave in place of ${name(bad, ctx)} in ${placeText(bad.onset, ctx)}`,
      );
    if (!cells)
      return fail(ctx, "bass", rat(0), "Pair a root with its 5th or octave in one bar, in either order");
    return pass("The bass moves between roots, 5ths or octaves under the four chords");
  }
  if (part === "walk") {
    if (!inversions)
      return fail(ctx, "bass", rat(1), "Put a 3rd or 5th under its chord as the bass steps down");
    return pass("The bass steps down under the first three chords, including an inversion");
  }
  if (part === "approach") {
    // Count distinct changes, including the return to bar 1. Compare actual registers: E2 to F1 is a leap.
    const positions = new Set<number>();
    let miss: number | undefined;
    for (const [b, end] of ends.entries()) {
      const target = starts[(b + 1) % starts.length] as Note;
      const gap = Math.abs(end.midi - target.midi);
      if (R.lte(rat(4 * b + 3, 4), end.onset) && (gap === 1 || (gap === 2 && !p.halfStep)))
        positions.add(b % chart.length);
      else miss ??= b;
    }
    const min = p.halfStep ? 1 : 2;
    if (positions.size < min) {
      const b = miss ?? 0;
      const next = starts[(b + 1) % starts.length] as Note;
      return fail(
        ctx,
        "bass",
        rat(4 * b + 3, 4),
        `On beat 4 of bar ${b + 1}, finish ${p.halfStep ? "one half step" : "one or two half steps"} above or below the next bass note, ${name(next, ctx)}`,
      );
    }
    return pass(
      p.halfStep
        ? "A half step leads into the next root"
        : "The last beat leads into at least two roots by step",
    );
  }
  return pass(
    part === "member" ? "Every downbeat fits its chord" : "Every chord has its root in the bass on beat 1",
  );
};

// U08.L04. Count attacks, not durations or the number of pitches in a stack. A label cannot turn a
// pitched line into a kick, or a drum into a bass.
const kickWithBass: CorrectionRule = (n, ctx, p) => {
  const bass = notes(n, "@bass");
  const kicks = onsets(selectTrack(n, "@drums"), { drum: "kick" });
  if (!kicks.length) return fail(ctx, "kick", rat(0), "Give the kick line a kick drum such as `bd`");
  const hits = new Set(kicks.map(ratKey));
  const beats = METERS[ctx.meter].unitsPerBar;
  const bars = Math.min(ctx.bars ?? 4, 8);
  const starts = onsets(inCycles(bass, 0, bars));
  for (let b = 0; b < bars; b++) {
    if (starts.filter((o) => R.floor(o) === b).length < 2)
      return fail(ctx, "bass", rat(b), `Play at least two pitched bass notes in bar ${b + 1}`);
  }
  const missed = starts.filter((o) => !hits.has(ratKey(o)));
  const early = missed[0];
  if (early && (p.all === true || missed.length > starts.length / 4))
    return fail(
      ctx,
      "bass",
      early,
      `Move the bass note in ${placeText(early, ctx)} onto a kick or put a kick under it`,
    );
  if (!starts.some((o) => hits.has(ratKey(o)) && R.mul(o, rat(beats))[1] !== 1))
    return fail(
      ctx,
      "bass",
      rat(1, 8),
      "Give both parts a hit between beats, for example halfway from beat 1 to beat 2",
    );
  return pass("The kick and bass lock together, including a hit between beats");
};

// In U05.CP the learner chooses the chart. Infer it from the first stack of each bar.
// The bass can take any inversion and move freely after its first note.
function learnerChart(
  chords: Note[],
  bass: Note[],
  ctx: RubricContext,
): ReturnType<typeof readChart> | CorrectionEval {
  const chart: ReturnType<typeof readChart> = [];
  const different = new Set<string>();
  // Use two full passes when inferring the learner's period. Wrapping a five-bar
  // answer after bar eight would invent a leap from its third bar to its first.
  const sounding = [...bass, ...chords].map((e) => (e.clipDur ? { ...e, dur: e.clipDur } : e));
  const period = periodOf(sounding, 8, Math.min(ctx.bars ?? 8, 16));
  const bars = Math.ceil(4 / period) * period;
  for (let b = 0; b < bars; b++) {
    const start = rat(b);
    const at = barOf(chords, b)[0]?.onset ?? start;
    const stack = chords.filter((e) => R.lte(e.onset, at) && holdsAt(e, at));
    const chord = identifyChord(stack.map((e) => e.midi))[0];
    if (
      !chord ||
      !["maj", "min", "dim", "aug"].includes(chord.quality) ||
      !sameClasses(stack, [...chordPcs(chord)])
    )
      return fail(
        ctx,
        "chords",
        at,
        `Play a complete triad on \`chords\` in bar ${b + 1}. Check all three notes`,
      );
    const pcs: number[] = [...chordPcs(chord)].sort((a, b) => a - b);
    const low = bass.find((e) => R.lte(e.onset, start) && holdsAt(e, start)) ?? barOf(bass, b)[0];
    if (!low || !pcs.includes(mod12(low.midi)) || low.midi >= Math.min(...stack.map((e) => e.midi)))
      return fail(
        ctx,
        "bass",
        low?.onset ?? start,
        `Start the bass in bar ${b + 1} with any note of your triad below the three voices`,
      );
    different.add(pcs.join());
    chart.push({ name: "the same triad", root: chord.rootPc, pcs });
  }
  if (different.size < 2)
    return fail(
      ctx,
      "chords",
      rat(1),
      "Change the chord in at least one bar. Try keeping two notes and moving the third",
    );
  return chart;
}

// Compare hand-written voices, automatically voiced names or comping against the same chart.
// A voice held over a change counts even when that pitch has no new attack.
const chordLoop: CorrectionRule = (n, ctx, p) => {
  const piece = p.soundingNotes ? soundingNotes(n) : n;
  const chords = notes(piece, "chords");
  const free = p.part === "free-hand";
  const chart = free ? learnerChart(chords, notes(piece, "bass"), ctx) : readChart(p.chart);
  if (!Array.isArray(chart)) return chart;
  const miss = (at: Rat, detail: string) => fail(ctx, "chords", at, detail);
  if (!chart.length || chart.some((c) => !c)) return miss(rat(0), "Choose a chord for each bar");
  const named = p.part === "named";
  const comp = p.part === "comp";
  const landing = p.part === "landing";
  if (!chords.length) return miss(rat(0), "Play the four chords on the `chords` line");
  const uses = (...names: string[]) => usesMethodOnTracks(ctx.code, new Set(["chords"]), names);
  if ((free || p.part === "hand") && uses("voicing", "voicings"))
    return miss(rat(0), "Place the three notes of each chord by hand on `chords` without `.voicing()`");
  if (named && !uses("voicing", "voicings"))
    return miss(rat(0), "Write the chord names on `chords` and place the notes with `.voicing()`");
  if (comp && !uses("struct")) return miss(rat(0), "Give the `chords` line its own rhythm with `.struct()`");
  const bars = free ? chart.length : loopBars(chart.length, chords, ctx);
  const stacks: VoicedChord[] = [];
  let afterDownbeat = false;
  for (let b = 0; b < bars; b++) {
    const expected = chart[b % chart.length];
    if (!expected) return miss(rat(b), "Choose a chord for each bar");
    const { hits, voices: harmony } = harmonyInBar(chords, b);
    const wrong = `Play all three notes of ${expected.name} in bar ${b + 1}`;
    if (!harmony.length) return miss(rat(b), wrong);
    if (named) {
      if (!sameClasses(harmony, expected.pcs)) return miss(rat(b), wrong);
      if (harmony.some((e) => !e.chordSymbol))
        return miss(rat(b), `Use \`.voicing()\` to place the chord in bar ${b + 1}`);
      continue;
    }
    for (const at of hits.length ? onsets(hits) : [rat(b)]) {
      if (!R.eq(at, rat(b))) afterDownbeat = true;
      const voices = chords.filter((e) => R.lte(e.onset, at) && holdsAt(e, at));
      if (!sameClasses(voices, expected.pcs)) return miss(at, wrong);
      if (!comp && !landing) {
        if (voices.length !== 3)
          return miss(at, `Play ${expected.name} in three voices in bar ${b + 1}, one note per voice`);
        stacks.push({ at, voices: voices.map((e) => e.midi), ids: voices.map((e) => e.id) });
      }
    }
  }
  if (landing) {
    const line = melodyLine(inCycles(notes(n, "mel"), 0, 8));
    let total = 0;
    let misses = 0;
    let first: MelodyNote | undefined;
    for (let b = 0; b < 8; b++) {
      const expected = chart[b % chart.length];
      if (!expected) return miss(rat(b), "Choose a chord for each bar");
      const landings = line.filter((e) => R.floor(e.onset) === b && R.mul(e.onset, rat(2))[1] === 1);
      if (!landings.length)
        return fail(
          ctx,
          "mel",
          rat(b),
          `Start a melody note on beat 1 or 3 in bar ${b + 1} over ${expected.name}`,
        );
      for (const e of landings) {
        total++;
        if (!expected.pcs.includes(mod12(e.midi))) {
          misses++;
          first ??= e;
        }
      }
    }
    if (new Set(line.map((e) => mod12(e.midi))).size < 2)
      return fail(ctx, "mel", rat(1), "Move the tune to another note as the chords change");
    if (first && misses > 0.4 * total) {
      const chord = chart[R.floor(first.onset) % chart.length];
      return fail(
        ctx,
        "mel",
        first.onset,
        `${total - misses} of ${total} landings fit. Try a note of ${chord?.name} in place of ${noteName(first.midi, ctx.key ?? null)} in ${placeText(first.onset, ctx)}`,
      );
    }
    return pass("The tune moves and most strong beats land on chord tones");
  }
  if (named) return pass("The named chords keep their place under the tune");
  if (comp)
    return afterDownbeat
      ? pass("The four chords have a rhythm of their own")
      : miss(rat(1, 4), "Try a chord hit after beat 1, for example on beat 2");
  // Include the change back to the first chord. Report it at bar 1, where the learner can edit it.
  const first = stacks[0];
  if (!first) return miss(rat(0), "Play the chords in three voices");
  const maxMovePerVoice = typeof p.maxMovePerVoice === "number" ? p.maxMovePerVoice : 2;
  const wrapMax = typeof p.wrapMaxMovePerVoice === "number" ? p.wrapMaxMovePerVoice : maxMovePerVoice;
  const inner = voicingGateCheck(stacks, { maxMovePerVoice }, ctx, ctx.key ?? null);
  const wrap = voicingGateCheck(
    [stacks.at(-1) as VoicedChord, first],
    { maxMovePerVoice: wrapMax },
    ctx,
    ctx.key ?? null,
  );
  const fault = inner.faults[0] ?? wrap.faults[0];
  if (fault) {
    const params = fault.diagnostic.params;
    return miss(
      fault.at,
      `Try another inversion in ${placeText(fault.at, ctx)} to shorten the leap from ${params.from} to ${params.to}`,
    );
  }
  return pass(
    maxMovePerVoice <= 2
      ? "All three voices move by step or stay, even on the way back to bar 1"
      : "All three voices move smoothly, even on the way back to bar 1",
  );
};

export const loopBriefRules: Record<string, CorrectionRule> = {
  "chord-loop": chordLoop,
  ...phraseGoals,
  "solo-on-chart": soloOnChart,
  "colour-phrase": colourPhrase,
  "approach-phrase": approachPhrase,
  "arrangement-goal": arrangementGoal,
  "chart-phrase": chartPhrase,
  "minor-turn": minorTurn,
  "triad-phrase": triadPhrase,
  "bass-against-chords": bassAgainstChords,
  "kick-with-bass": kickWithBass,
};
