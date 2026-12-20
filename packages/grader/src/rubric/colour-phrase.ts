// U14 and U16. F on its own cannot establish a flat seventh. F minor alone
// cannot establish a chord borrowed into C major. Check what makes each colour audible.
import { R, type Rat, rat } from "@oak/content-kit";
import { guideTones, parseChordSymbol, pcOf, SEVENTH_CORE, toLeadSheet, triadCore } from "@oak/theory";
import { type ChordSlot, chordSlots, unclustered } from "../analyze/chords.ts";
import { inCycles, locAt, mod12, pitched } from "../analyze/events.ts";
import { melodyLine, type Note } from "../analyze/melody.ts";
import { selectTrack } from "../analyze/tracks.ts";
import type { CorrectionEval, CorrectionRule } from "./corrections-rules.ts";
import { isStructural } from "./wave7-custom.ts";

export function soundsAsTriad(s: ChordSlot | undefined, symbol: string): boolean {
  const c = parseChordSymbol(symbol);
  if (!s?.chord || !c) return false;
  const heard = triadCore(s.chord);
  const target = triadCore(c);
  if (heard.rootPc !== target.rootPc || heard.quality !== target.quality) return false;
  // A symbol attached to a lone root is not its chord. Inversions are fine.
  // A seventh voicing (e.g. the piano's Dm7) may omit the fifth.
  const pitches = new Set(s.midis.map(mod12));
  const hasRoot =
    pitches.has(target.rootPc) || (s.bassMidi !== undefined && mod12(s.bassMidi) === target.rootPc);
  const seventh = guideTones(s.chord).seventh;
  return (
    hasRoot &&
    pitches.has(mod12(target.rootPc + (target.quality === "min" ? 3 : 4))) &&
    (pitches.has(mod12(target.rootPc + 7)) || (!!seventh && pitches.has(seventh.pc)))
  );
}
function label(symbol: string): string {
  const c = parseChordSymbol(symbol);
  return c ? toLeadSheet(c) : symbol;
}
const isNeighbour = (line: Note[], pc: number, root: number) =>
  line.some((note, i) => {
    const next = line[(i + 1) % line.length];
    if (!next || Math.abs(note.midi - next.midi) !== 1) return false;
    const pair = new Set([mod12(note.midi), mod12(next.midi)]);
    return pair.has(pc) && pair.has(root);
  });

export const colourPhrase: CorrectionRule = (n, ctx, p) => {
  const bars = p.bars === 4 ? 4 : 8;
  const track = typeof p.track === "string" ? p.track : "mel";
  const home = typeof p.home === "string" ? p.home : "C";
  const root = parseChordSymbol(home)?.rootPc;
  const miss = (part: string, detail: string, at: Rat = rat(0)): CorrectionEval => ({
    ok: false,
    value: 0,
    target: 1,
    detail,
    where: locAt(at, ctx, { track: part }),
  });
  const part = (name: string) =>
    pitched(inCycles(selectTrack(n, name), 0, bars)).filter(
      (e) => !e.drum && e.gain > 0 && R.lt(rat(0), e.clipDur ?? e.dur),
    );
  const line = melodyLine(part(track));
  const bass = part("bass");
  const harmony = p.pad ? "pad" : "chords";
  const slots = chordSlots(part(harmony), { bass })
    .map(unclustered)
    .filter((s) => s.chord);
  if (new Set(line.map((e) => mod12(e.midi))).size < 2)
    return miss(
      track,
      `Move between at least two note names on ${track} so the colour has something to lean against`,
    );
  for (const b of [0, bars / 2]) {
    const end = rat(b + bars / 2);
    const start = rat(b);
    const span = `bars ${b + 1}–${b + bars / 2}`;
    if (!line.some((e) => R.lt(e.onset, end) && R.lt(start, R.add(e.onset, e.dur))))
      return miss(track, `Play part of the tune in ${span} too`, start);
    const low = bass.filter((e) => R.lt(e.onset, end) && R.lt(start, R.add(e.onset, e.clipDur ?? e.dur)));
    if (!low.length) return miss("bass", `Keep a bass line under the tune in ${span}`, start);
    if ((p.pad || p.bassHome) && !low.some((e) => mod12(e.midi) === root))
      return miss("bass", `Bring out ${label(home)} in the bass in ${span}`, start);
    if (
      !p.bassHome &&
      !slots.some(
        (s) => R.lt(s.span[0], end) && R.lt(start, s.span[1]) && new Set(s.midis.map(mod12)).size >= 3,
      )
    )
      return miss(harmony, `Keep the chords sounding on ${harmony} in ${span}`, start);
  }
  const inHome = slots.find((s) => soundsAsTriad(s, home));
  if (!p.bassHome && !inHome)
    return miss(
      harmony,
      `Give the colour a home chord. Play ${label(home)} on ${harmony} within the first ${bars} bars`,
    );
  if (typeof p.tone === "string") {
    const tone = pcOf(p.tone);
    const hits = line.filter((e) => mod12(e.midi) === tone);
    if (!hits.length)
      return miss(
        track,
        `Work ${p.tone} into the line on ${track} so we can hear its colour over ${label(home)}`,
      );
    if (p.accent && !hits.some((e) => isStructural(e.event, ctx.meter, false)))
      return miss(track, `Let ${p.tone} land on a beat or hold it for a beat on ${track}`, hits[0]?.onset);
    if (p.neighbour && root !== undefined && !isNeighbour(line, tone, root))
      return miss(
        track,
        "Put F right next to E in the riff. Listen for a half step up or down",
        hits[0]?.onset,
      );
  }
  if (typeof p.colour === "string") {
    const colour = p.colour;
    if (!slots.some((s) => soundsAsTriad(s, colour)))
      return miss(
        harmony,
        `Let ${label(colour)} sound with ${label(home)} in the first ${bars} bars. Try replacing a repeated chord`,
        rat(1),
      );
  }
  if (p.climb) {
    // Comping or changing an inversion can reattack the same harmony. Read
    // the space between changes so short attacks can still carry the climb.
    const distinct = slots.filter((s, i) => {
      const prev = slots[i - 1];
      return (
        !prev?.chord ||
        !s.chord ||
        prev.chord.rootPc !== s.chord.rootPc ||
        triadCore(prev.chord).quality !== triadCore(s.chord).quality
      );
    });
    const [flatSix, flatSeven, tonic] = distinct.slice(-3);
    const end = slots.at(-1)?.span[1] ?? rat(0);
    if (
      !flatSix ||
      !flatSeven ||
      !tonic ||
      !soundsAsTriad(flatSix, "Ab") ||
      !soundsAsTriad(flatSeven, "Bb") ||
      !soundsAsTriad(tonic, "C")
    )
      return miss(
        harmony,
        "Finish with A♭, B♭, C in order. Fit the first two chords into bar 7 or give each its own bar",
        rat(6),
      );
    if (R.lt(flatSeven.span[0], rat(4)) || !R.lt(rat(7), end))
      return miss(harmony, "Save the climb for the second half and let C ring in bar 8", rat(4));
    for (const [from, to] of [
      [flatSix.span[0], flatSeven.span[0]],
      [flatSeven.span[0], tonic.span[0]],
      [tonic.span[0], R.min(end, rat(8))],
    ] as const) {
      if (R.lt(R.sub(to, from), rat(1, 4)))
        return miss(
          harmony,
          "Give each step of the climb at least one beat. Try two beats each on A♭ and B♭, then land on C in bar 8",
          from,
        );
    }
  }
  if (p.picardy) {
    const last = slots.at(-1);
    if (
      !last?.chord ||
      !soundsAsTriad(last, "A") ||
      !R.lt(rat(7), last.span[1]) ||
      !R.lt(inHome?.span[0] ?? rat(8), rat(7))
    )
      return miss(harmony, "Let A minor establish home first, then end bar 8 on A major", rat(7));
    if (SEVENTH_CORE[last.chord.quality] === "7")
      return miss(
        harmony,
        "The seventh pulls towards D. Let the ending rest on A major without it",
        last.span[0],
      );
    if (R.lt(R.sub(R.min(last.span[1], rat(8)), R.max(last.span[0], rat(7))), rat(1, 4)))
      return miss(harmony, "Give the last A major chord at least one full beat in bar 8", last.span[0]);
  }
  return {
    ok: true,
    value: 1,
    target: 1,
    detail: `The tune and bass make the colour clear against ${label(home)}`,
  };
};
