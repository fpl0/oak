// A guide-tone or chord-scale solo has to be heard against the chart it was written for.
// Inspect sounding parts. A rootless hand, a shell and a full voicing can all support the same line.
import { R, type Rat, rat } from "@oak/content-kit";
import { CHORD_SCALES, type ChordId, guideTones, parseChordSymbol, toLeadSheet } from "@oak/theory";
import { inCycles, locAt, mod12, onsets, pitched } from "../analyze/events.ts";
import { melodyLine, type Note } from "../analyze/melody.ts";
import { selectTrack, sliceNormalized, tracksOfRole } from "../analyze/tracks.ts";
import { noteName } from "../match/common.ts";
import type { Normalized } from "../types.ts";
import type { RubricContext } from "./context.ts";
import type { CorrectionEval, CorrectionRule } from "./corrections-rules.ts";
import { placeText } from "./corrections-rules.ts";
import { guideTonesWave6 } from "./wave6-rules.ts";
import { isStructural, scalesFor } from "./wave7-custom.ts";

function miss(ctx: RubricContext, track: string, at: Rat, detail: string): CorrectionEval {
  return { ok: false, detail, value: 0, target: 1, where: locAt(at, ctx, { track }) };
}
const yes = (detail: string): CorrectionEval => ({ ok: true, detail, value: 1, target: 1 });

function chartIssue(n: Normalized, ctx: RubricContext, chart: ChordId[]): CorrectionEval | null {
  const part = (track: string) =>
    pitched(selectTrack(n, track)).filter((e) => !e.drum && e.gain > 0 && R.lt(rat(0), e.clipDur ?? e.dur));
  const chords = part("@chords");
  const bass = part("@bass");
  const sounding = (e: (typeof chords)[number], t: Rat) =>
    R.lte(e.onset, t) && R.lt(t, R.add(e.onset, e.clipDur ?? e.dur));
  for (const [b, c] of chart.entries()) {
    const at = rat(b);
    const name = toLeadSheet(c);
    const { third, seventh } = guideTones(c);
    const need: (number | undefined)[] = [third?.pc, seventh?.pc];
    if (c.quality === "m7b5") need.push(mod12(c.rootPc + 6));
    if (c.quality === "m9" || c.quality === "maj9") need.push(mod12(c.rootPc + 2));
    if (c.quality === "13") need.push(mod12(c.rootPc + 9));
    const hits = onsets(inCycles(chords, b, b + 1));
    // A held chord counts. Offbeat comping can leave the downbeat silent.
    const times = hits.length ? hits : [at];
    const wrong = times.find((t) => {
      const heard = chords.filter((e) => sounding(e, t)).map((e) => mod12(e.midi));
      return need.some((pc) => pc === undefined || !heard.includes(pc));
    });
    if (wrong)
      return miss(
        ctx,
        "chords",
        wrong,
        `Keep ${name} on the chords line in bar ${b + 1} so you can hear how the tune fits`,
      );
    const bottom = bass.filter((e) => sounding(e, at)).sort((a, b) => a.midi - b.midi)[0];
    if (!bottom || mod12(bottom.midi) !== c.rootPc)
      return miss(ctx, "bass", at, `Let the bass play the root of ${name} on beat 1 of bar ${b + 1}`);
  }
  return null;
}

function scaleSet(c: ChordId) {
  return new Set(
    scalesFor(c, null, null).flatMap((id) => CHORD_SCALES[id].map((pc) => mod12(c.rootPc + pc))),
  );
}
function twoKeys(line: Note[], chart: ChordId[], ctx: RubricContext): CorrectionEval {
  const scales = chart.map(scaleSet);
  for (const start of [0, 4]) {
    const other = scales.slice(4 - start, 8 - start);
    const phrase = line.filter((e) => R.floor(e.onset) >= start && R.floor(e.onset) < start + 4);
    if (new Set(phrase.map((e) => mod12(e.midi))).size < 2)
      return miss(
        ctx,
        "mel",
        rat(start),
        `Use at least two different note names on beats or long notes in bars ${start + 1}–${start + 4}`,
      );
    if (
      !phrase.some(
        (e) => scales[R.floor(e.onset)]?.has(mod12(e.midi)) && other.every((s) => !s.has(mod12(e.midi))),
      )
    )
      return miss(
        ctx,
        "mel",
        rat(start),
        start === 0
          ? "Bring out G in bars 1–4 with B or F♯ on a beat or a long note"
          : "Bring out B♭ in bars 5–8 with B♭ or E♭ on a beat or a long note",
      );
  }
  const bad = line.filter((e) => !scales[R.floor(e.onset)]?.has(mod12(e.midi)));
  const e = bad[0];
  const c = e && chart[R.floor(e.onset)];
  if (e && c && bad.length > line.length * 0.1)
    return miss(
      ctx,
      "mel",
      e.onset,
      `${line.length - bad.length} of ${line.length} fit. Listen to ${noteName(e.midi, ctx.key ?? null)} in ${placeText(e.onset, ctx)} and choose a note from the scale over ${toLeadSheet(c)}`,
    );
  return yes("The solo brings out both keys and fits the scales of the changes");
}

function ballad(line: Note[], chart: ChordId[], ctx: RubricContext): CorrectionEval {
  for (const start of [0, 4]) {
    const phrase = line.filter((e) => R.floor(e.onset) >= start && R.floor(e.onset) < start + 4);
    const hits = phrase.filter((e) => {
      const c = chart[R.floor(e.onset)];
      return c && [2, 9].includes(mod12(e.midi - c.rootPc));
    });
    if (hits.length < 2)
      return miss(
        ctx,
        "mel",
        rat(start),
        `${hits.length} of 2 colours in bars ${start + 1}–${start + 4}. Play a 9th or a 13th on a beat or hold it for a beat`,
      );
    if (new Set(phrase.map((e) => mod12(e.midi))).size < 2)
      return miss(
        ctx,
        "mel",
        rat(start),
        `Give the tune in bars ${start + 1}–${start + 4} a second note name on a beat or a long note`,
      );
  }
  return yes("A moving line lands on at least two colours in each four-bar phrase");
}

export const soloOnChart: CorrectionRule = (n, ctx, p) => {
  const changes = Array.isArray(p.changes) ? p.changes.filter((c): c is string => typeof c === "string") : [];
  const chart = changes.map(parseChordSymbol).filter((c): c is ChordId => !!c);
  if (!chart.length || chart.length !== changes.length)
    return miss(ctx, "chords", rat(0), "Choose a chord for each bar");
  const bars = chart.length;
  const piece = sliceNormalized(n, 0, bars);
  const window = { ...ctx, bars, totalBars: bars };
  if (p.part === "guides") {
    const result = guideTonesWave6(
      {
        id: "guides",
        label: "Guide tones",
        required: true,
        skills: [],
        rule: "guide-tones",
        track: tracksOfRole(piece, "melody")[0] ?? "@melody",
        harmony: tracksOfRole(piece, "chords")[0] ?? "@chords",
        changes,
        at: p.at === "bar" ? "bar" : "change",
        minRatio: typeof p.minRatio === "number" ? p.minRatio : 1,
        ...(typeof p.maxMoveSemis === "number" ? { maxMoveSemis: p.maxMoveSemis } : {}),
      },
      piece,
      window,
    );
    return result.ok ? (chartIssue(piece, window, chart) ?? result) : result;
  }
  const problem = chartIssue(piece, window, chart);
  if (problem) return problem;
  const melody = melodyLine(selectTrack(piece, "@melody").filter((e) => !e.drum && e.gain > 0));
  const structural = melody.filter((e) => isStructural(e.event, ctx.meter, false));
  return p.part === "ballad" ? ballad(structural, chart, ctx) : twoKeys(structural, chart, ctx);
};
