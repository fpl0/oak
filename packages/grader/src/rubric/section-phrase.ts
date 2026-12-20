// U10–U12. Grade the phrase that goes into the song. A colour found only
// in a later variation is too late for a four-bar opening or ending.
import { R, type Rat, rat } from "@oak/content-kit";
import { chordPcs, guideTones, parseChordSymbol, rhythmChanges, toLeadSheet } from "@oak/theory";
import { type ChordSlot, chordSlots, unclustered } from "../analyze/chords.ts";
import { inCycles, locAt, mod12, pitched } from "../analyze/events.ts";
import { melodyLine, type Note } from "../analyze/melody.ts";
import { selectTrack } from "../analyze/tracks.ts";
import type { Normalized } from "../types.ts";
import { soundsAsTriad } from "./colour-phrase.ts";
import type { RubricContext } from "./context.ts";
import type { CorrectionDeps, CorrectionEval, CorrectionRule } from "./corrections-rules.ts";

const part = (n: Normalized, name: string, bars: number) =>
  pitched(inCycles(selectTrack(n, name), 0, bars)).filter(
    (e) => !e.drum && e.gain > 0 && R.lt(rat(0), e.clipDur ?? e.dur),
  );
const fail = (ctx: RubricContext, track: string, at: Rat, detail: string): CorrectionEval => ({
  ok: false,
  detail,
  value: 0,
  target: 1,
  where: locAt(at, ctx, { track }),
});
const yes = (detail: string): CorrectionEval => ({ ok: true, detail, value: 1, target: 1 });
function tuneIssue(line: Note[], bars: number, ctx: RubricContext, track: string) {
  for (const first of [0, bars / 2]) {
    const end = first + bars / 2;
    if (!line.some((e) => R.lt(e.onset, rat(end)) && R.lt(rat(first), R.add(e.onset, e.dur))))
      return fail(ctx, track, rat(first), `Play part of the tune on ${track} in bars ${first + 1}–${end}`);
  }
  if (new Set(line.map((e) => mod12(e.midi))).size < 2)
    return fail(ctx, track, rat(0), `Let ${track} move between at least two different note names`);
  return null;
}
const active = (s: ChordSlot, from: Rat, to: Rat) => R.lt(s.span[0], to) && R.lt(from, s.span[1]);
const rootAt = (bass: ReturnType<typeof part>, from: Rat, to: Rat) =>
  bass.find((e) => R.lt(e.onset, to) && R.lt(from, R.add(e.onset, e.clipDur ?? e.dur)));

export const chartPhrase: CorrectionRule = (n, ctx, p) => {
  const plan = Array.isArray(p.chart) ? p.chart.map(String) : [];
  const bars = p.bars === 4 ? 4 : 8;
  const bass = part(n, "bass", bars);
  const slots = chordSlots(part(n, "chords", bars)).map(unclustered);
  // A relative-key verse may leave the first four bars of C major in place.
  const relative = p.part === "relative" && soundsAsTriad(slots[0], "C");
  const walk = p.part === "descent";
  const doubleTime = walk && slots.some((s) => R.lt(s.span[0], rat(1)) && soundsAsTriad(s, "G"));
  const grid = doubleTime ? 2 : 1;
  let previous: number | undefined;
  for (let i = 0; i < bars * grid; i++) {
    const at = rat(i, grid);
    const end = rat(i + 1, grid);
    const bar = R.floor(at) + 1;
    const place = doubleTime ? `bar ${bar}, beat ${i % 2 === 0 ? 1 : 3}` : `bar ${bar}`;
    const symbol = relative && i < 4 ? ["C", "G", "Am", "F"][i] : plan[i % plan.length];
    const c = symbol && parseChordSymbol(symbol);
    if (!symbol || !c) return fail(ctx, "chords", at, "Choose a chord for each bar");
    const hits = slots.filter((s) => active(s, at, end));
    if (!hits.length || hits.some((s) => !soundsAsTriad(s, symbol)))
      return fail(ctx, "chords", at, `Let ${toLeadSheet(c)} sound on the chords line in ${place}`);
    const low = rootAt(bass, at, end);
    if (!low || mod12(low.midi) !== c.rootPc)
      return fail(ctx, "bass", at, `Start the bass on the root of ${toLeadSheet(c)} in ${place}`);
    if (walk && i % 4 !== 0 && previous !== undefined && previous <= low.midi)
      return fail(
        ctx,
        "bass",
        at,
        `Walk down to the next root in ${place}. Try dropping that bass note an octave`,
      );
    previous = low.midi;
  }
  if (walk) return yes("The chords follow the bass down A, G, F, E");
  const track = p.part === "blues" ? "gtr" : "mel";
  const line = melodyLine(part(n, track, bars));
  const issue = tuneIssue(line, bars, ctx, track);
  if (issue) return issue;
  const tones = new Set(line.map((e) => mod12(e.midi)));
  if (p.part === "bridge" && !(tones.has(3) && tones.has(8)))
    return fail(
      ctx,
      track,
      rat(0),
      `Add ${tones.has(3) ? "A♭, le" : "E♭, me"} to your tune over the C minor loop`,
    );
  if (p.part === "verse" && !(tones.has(0) && tones.has(5) && tones.has(7)))
    return fail(
      ctx,
      track,
      rat(0),
      `Try ${!tones.has(0) ? "C, me" : !tones.has(5) ? "F, le" : "G, te"} on the mel line. Listen for all three lowered notes`,
    );
  if (p.part === "relative") {
    const last = line.at(-1);
    const end = line.filter((e) => R.floor(e.onset) >= 4);
    if (!last || mod12(last.midi) !== 9 || new Set(end.map((e) => mod12(e.midi))).size < 2)
      return fail(
        ctx,
        track,
        last?.onset ?? rat(7),
        "Let the tune move between notes in bars 5–8 and land on A at the end",
      );
  }
  if (p.part === "blues" && ![3, 6, 10].some((pc) => tones.has(pc)))
    return fail(
      ctx,
      track,
      rat(0),
      "Play E♭, G♭ or B♭ on gtr in the first four bars. Try sliding from E♭ up to E",
    );
  if (p.part === "climb") {
    // Repeated attacks and spaces to breathe are welcome. Test the actual
    // steps, not just pitch classes in any octave or in any order.
    const steps = line.filter(
      (e, i) =>
        R.floor(e.onset) >= 2 &&
        (i === 0 || line[i - 1]?.midi !== e.midi || R.lt(line[i - 1]?.onset ?? rat(0), rat(2))),
    );
    const rises = steps.some((e, i) => {
      const seventh = steps[i + 1];
      const home = steps[i + 2];
      return (
        mod12(e.midi) === 6 &&
        seventh &&
        R.floor(seventh.onset) === 2 &&
        seventh.midi === e.midi + 2 &&
        home &&
        R.floor(home.onset) === 3 &&
        home.midi === e.midi + 3
      );
    });
    if (!rises)
      return fail(
        ctx,
        track,
        rat(2),
        "Climb F♯ to G♯ in bar 3, then step up a half step to A in bar 4. Check the octave too",
      );
  }
  return yes("The tune moves against the chords and bass in the song");
};

// A diminished seventh's symmetrical spelling may change with its inversion.
// Listen for all four pitches. The target seventh can leave out its fifth.
function seventh(s: ChordSlot, symbol: string) {
  const c = parseChordSymbol(symbol);
  if (!c) return false;
  const pitches = new Set(s.midis.map(mod12));
  if (c.quality === "m7b5" || c.quality === "dim7")
    return pitches.size === 4 && chordPcs(c).every((pc) => pitches.has(pc));
  const guide = guideTones(c).seventh;
  return !!guide && pitches.has(guide.pc) && soundsAsTriad(s, symbol);
}

export const minorTurn: CorrectionRule = (n, ctx, p) => {
  const dark = p.seventh === true;
  const bars = dark ? 4 : 8;
  const slots = chordSlots(part(n, "chords", bars))
    .map(unclustered)
    .filter((s) => s.chord && new Set(s.midis.map(mod12)).size >= 3);
  const bass = part(n, "bass", bars);
  for (let b = 0; b < bars; b++) {
    if (!slots.some((s) => active(s, rat(b), rat(b + 1))))
      return fail(ctx, "chords", rat(b), `Give bar ${b + 1} a chord on the chords line`);
    if (!rootAt(bass, rat(b), rat(b + 1)))
      return fail(ctx, "bass", rat(b), `Keep a bass note under the chords in bar ${b + 1}`);
  }
  const issue = tuneIssue(melodyLine(part(n, "mel", bars)), bars, ctx, "mel");
  if (issue) return issue;
  // Duplicated attacks don't break the cadence. The final change can
  // resolve on the loop's return to bar 1.
  const sequence = slots.filter((s, i) => {
    const prev = slots[i - 1]?.chord;
    return !prev || s.chord?.rootPc !== prev.rootPc || s.chord.quality !== prev.quality;
  });
  let wrongBass: Rat | undefined;
  for (const [i, s] of sequence.entries()) {
    const next = sequence[(i + 1) % sequence.length];
    if (!next) continue;
    if (dark) {
      if (
        (seventh(s, "Bm7b5") && seventh(next, "E7")) ||
        (seventh(s, "G#o7") && (seventh(next, "Am7") || soundsAsTriad(next, "Am")))
      )
        return yes("The dark seventh leads to its target in the four-bar loop");
    } else if (soundsAsTriad(s, "E") && soundsAsTriad(next, "Am")) {
      const first = rootAt(bass, s.span[0], s.span[1]);
      const home = rootAt(bass, next.span[0], next.span[1]);
      if (first && home && mod12(first.midi) === 4 && mod12(home.midi) === 9)
        return yes("The chords and bass pull home to A minor");
      wrongBass = first && mod12(first.midi) === 4 ? next.span[0] : s.span[0];
    }
  }
  if (wrongBass)
    return fail(
      ctx,
      "bass",
      wrongBass,
      "Follow the change home in the bass too. Play E under E major, then A under A minor",
    );
  return fail(
    ctx,
    "chords",
    rat(2),
    dark
      ? "In the first four bars, lead Bm7♭5 to E7 or G♯°7 to Am7. The loop can resolve as it returns to bar 1"
      : "Let E major lead straight to A minor. Try E in bar 4 before the loop comes back to Am",
  );
};

// J4.L03. Hear each pair of bridge dominants as well as
// the two opening turns, the third A with its own ending and a bass that
// travels with the band. Leave passing notes, fills and voicing to the player.
export const rhythmForm =
  (
    deps: CorrectionDeps,
    sameSeventh: (a: ChordSlot["chord"], b: ChordSlot["chord"]) => boolean,
  ): CorrectionRule =>
  (n, ctx) => {
    const chart = rhythmChanges("Bb").bars;
    const bass = part(n, "bass", chart.length);
    const harmony = deps.pieceSlots(n, "chords");
    for (const [i, row] of chart.entries()) {
      const start = rat(i),
        end = rat(i + 1);
      const bar = i + 1;
      const bridge = i >= 16 && i < 24;
      const opening = !bridge && i % 8 === 0;
      const closing = !bridge && i % 8 === 7;
      const section = bridge
        ? "the bridge"
        : i >= 24
          ? "the last A"
          : i >= 8
            ? "the second A"
            : "the first A";
      const low = rootAt(bass, start, end);
      if (!low)
        return fail(
          ctx,
          "bass",
          start,
          `Bring the bass into bar ${bar} of the piece. Listen to ${section} with the chords and bass together.`,
        );
      const hits = harmony.filter((s) => s.chord && active(s, start, end));
      if (!hits.length)
        return fail(
          ctx,
          "chords",
          start,
          `Play the chords in bar ${bar}. Can you follow ${section} above the bass?`,
        );
      const root = row[0] && parseChordSymbol(row[0]);
      if (root && (opening || closing || (bridge && i % 2 === 0)) && mod12(low.midi) !== root.rootPc)
        return fail(
          ctx,
          "bass",
          start,
          `Start bar ${bar} on the root of ${toLeadSheet(root)}. Check the bass in ${section}.`,
        );
      if (!opening && !closing && !bridge) continue;
      // The supplied A turns round on Cm7–F7. A3 holds the home chord.
      // Require a sounding chord within each half, allowing an offbeat entrance.
      for (const [j, symbol] of row.entries()) {
        const expected = parseChordSymbol(symbol);
        if (!expected) continue;
        const at = R.add(start, rat(j, row.length)),
          until = R.add(start, rat(j + 1, row.length));
        const matches = (s: ChordSlot) => sameSeventh(s.chord, expected);
        const onTime = hits.some((s) => R.lt(s.span[0], until) && R.lt(at, s.span[1]) && matches(s));
        if (!onTime || ((i === 31 || bridge) && hits.some((s) => R.lte(at, s.span[0]) && !matches(s)))) {
          const job = bridge
            ? `Give ${toLeadSheet(expected)} both bars ${bar - (i % 2)}–${bar + 1 - (i % 2)} of the bridge.`
            : i === 31
              ? "Let A3 settle on B♭maj7 for the last bar."
              : opening
                ? "Open the A with B♭maj7 then Gm7."
                : "Use Cm7 then F7 to lead into the next section.";
          return fail(ctx, "chords", at, `Bar ${bar} needs ${toLeadSheet(expected)}. ${job}`);
        }
      }
    }
    return yes("The two turns lead to the bridge. The bass moves with it and the last A comes home to B♭.");
  };
