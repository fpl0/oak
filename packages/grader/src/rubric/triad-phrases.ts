// U05–U06. Judge the bars that actually play in the song. A repeated attack is not a new
// harmony, and a single passing stack does not supply the missing bars of a phrase.
import type { NEvent, Rat } from "@oak/content-kit";
import { R, rat } from "@oak/content-kit";
import { identifyChord, triadCore } from "@oak/theory";
import { inCycles, locAt, mod12, onsets, pitched } from "../analyze/events.ts";
import { soundingNotes } from "../analyze/instrument-pitch.ts";
import { selectTrack, tracksOfRole } from "../analyze/tracks.ts";
import type { CorrectionEval, CorrectionRule } from "./corrections-rules.ts";
import { usesMethodOnTracks } from "./oak2-pitch.ts";

type Note = NEvent & { midi: number };
interface Change {
  at: Rat;
  bar: number;
  symbol: string;
  low: number;
  inversion: boolean;
}
const names: Record<string, string> = {
  "0:maj": "C",
  "2:min": "Dm",
  "4:min": "Em",
  "5:maj": "F",
  "7:maj": "G",
  "9:min": "Am",
  "11:dim": "Bo",
};
const soundingAt = (notes: Note[], at: Rat) =>
  notes.filter((e) => R.lte(e.onset, at) && R.lt(at, R.add(e.onset, e.clipDur ?? e.dur)));
const show = (n: string) => (n === "Bo" ? "B°" : n);
const yes = (detail: string): CorrectionEval => ({ ok: true, value: 1, target: 1, detail });

function change(notes: Note[], all: Note[], at: Rat, triadsOnly: boolean): Change | null {
  const midis = [...new Set(notes.map((e) => e.midi))].sort((a, b) => a - b);
  const pcs = new Set(midis.map(mod12));
  if (pcs.size < 3 || (triadsOnly && pcs.size !== 3)) return null;
  const played = identifyChord(midis)[0];
  if (!played || (triadsOnly && !["maj", "min", "dim", "aug"].includes(played.quality))) return null;
  const { rootPc, quality } = triadCore(played);
  const heard = soundingAt(all, at);
  if (!heard.length) return null;
  const low = Math.min(...heard.map((e) => e.midi));
  // The augmented triad divides the octave evenly. C+, E+ and G♯+ have the same sound.
  const augmented = quality === "aug" && pcs.size === 3 && pcs.has(0);
  return {
    bar: R.floor(at) + 1,
    at,
    low,
    // Out-of-key chords still differ from one another. Folding all of them
    // into “other” can ask for a change that the listener already heard.
    symbol: augmented ? "C+" : (names[`${rootPc}:${quality}`] ?? `${rootPc}:${quality}`),
    inversion: pcs.has(mod12(low)) && mod12(low) !== rootPc,
  };
}

export const triadPhrase: CorrectionRule = (n, ctx, p) => {
  const fail = (at: Rat, detail: string): CorrectionEval => ({
    ok: false,
    value: 0,
    target: 1,
    detail,
    where: locAt(at, ctx, { track: "chords" }),
  });
  const part = p.part;
  const length = part === "cadence" ? 8 : 4;
  const piece = p.soundingNotes ? soundingNotes(n) : n;
  const hasDur = (e: NEvent) => R.lt(rat(0), e.clipDur ?? e.dur);
  const all = pitched(piece.all).filter((e) => !e.drum && !e.track.startsWith("band.") && hasDur(e));
  const chords = pitched(selectTrack(piece, "@chords")).filter((e) => !e.drum && hasDur(e));
  const phrase: Change[] = [];
  const bars: Change[][] = [];
  const strict = part !== "functions" && part !== "cadence";
  const broken = !strict && usesMethodOnTracks(ctx.code, new Set(tracksOfRole(piece, "chords")), ["arp"]);
  for (let b = 0; b < length; b++) {
    const notes = inCycles(chords, b, b + 1);
    const hits = onsets(notes);
    // A chord carried through the downbeat can supply the whole bar.
    if (!hits.length && soundingAt(chords, rat(b)).length) hits.push(rat(b));
    const missing = `Play a complete chord on \`chords\` in bar ${b + 1}`;
    if (!hits.length) return fail(rat(b), missing);
    const bar: Change[] = [];
    for (const at of broken ? hits.slice(0, 1) : hits) {
      const current = change(broken ? notes : soundingAt(chords, at), all, at, strict);
      if (!current) return fail(at, missing);
      bar.push(current);
      if (phrase.at(-1)?.symbol !== current.symbol) phrase.push(current);
    }
    bars.push(bar);
  }
  const opening = phrase[0] as Change;
  const last = phrase.at(-1) as Change;
  const from = (b: number) => bars[b - 1] as Change[];
  const ends = (b: number) => from(b).at(-1) as Change;
  if (part === "major-lift") {
    const minor = phrase.some((c) => ["Am", "Dm", "Em"].includes(c.symbol));
    if (!minor) return fail(rat(0), "Keep a minor chord so the lift can be heard. Try starting with Am");
    const majors = new Set(phrase.filter((c) => ["C", "F", "G"].includes(c.symbol)).map((c) => c.symbol));
    if (majors.size < 2)
      return fail(
        rat(2),
        "Use two different major chords in bars 1–4. Try C, F or G in place of a repeated chord",
      );
    return yes("Two different major chords lift the minor loop");
  }
  if (part === "chart") {
    for (const [b, allowed] of [["C"], ["F"], ["Dm", "Em", "G", "Am"], ["Dm", "Em", "G", "Am"]].entries()) {
      const wrong = from(b + 1).find((c) => !allowed.includes(c.symbol));
      if (new Set(from(b + 1).map((c) => c.symbol)).size > 1)
        return fail(rat(b), `Choose just one chord for bar ${b + 1} and repeat it in any rhythm`);
      if (wrong) return fail(wrong.at, `Choose ${allowed.join(" or ")} for bar ${b + 1}`);
    }
    if (!phrase.some((c) => ["Dm", "Em", "Am"].includes(c.symbol)))
      return fail(rat(2), "Make bar 3 or 4 minor with Dm, Em or Am");
    return yes("C and F lead into your two chords, including a minor one");
  }
  if (part === "inversion") {
    const firsts: Change[] = [];
    for (const [b, want] of ["C", "G", "Am", "F"].entries()) {
      const wrong = from(b + 1).find((c) => c.symbol !== want);
      if (wrong)
        return fail(wrong.at, `Keep the notes of ${want} in bar ${b + 1} and change which one sits lowest`);
      firsts.push(from(b + 1)[0] as Change);
    }
    if (!firsts.some((c) => c.inversion))
      return fail(
        rat(1),
        "Try putting B below the other notes of G in bar 2 and listen for a lower bass line covering it",
      );
    // At a join the ear moves from the last low note of one bar to the
    // first low note of the next. A later revoicing can change that path.
    const bass = pitched(selectTrack(piece, "@bass")).filter(hasDur);
    const walk = firsts.some((next, b) => {
      const last = ends(b || length);
      const start = firsts[last.bar - 1];
      const lateBass = inCycles(bass, last.bar - 1, last.bar).at(-1);
      const low =
        lateBass && R.lt(last.at, lateBass.onset)
          ? Math.min(...soundingAt(all, lateBass.onset).map((e) => e.midi))
          : last.low;
      return (
        (next.inversion || (start?.inversion && start.low === low)) &&
        [1, 2].includes(Math.abs(low - next.low))
      );
    });
    if (!walk)
      return fail(
        rat(1),
        "Bring two neighbouring low notes a step apart, for example C3 down to B2 in bar 2",
      );
    return yes("The lowest notes move by step into or out of an inversion");
  }
  if (part === "restless") {
    if (phrase.length < 2) return fail(rat(2), "Set up a change in bar 3 and let another chord answer it");
    for (const [i, c] of phrase.entries()) {
      if (!["Bo", "C+"].includes(c.symbol)) continue;
      const target = c.symbol === "Bo" ? "C" : "F";
      // The first loud part supplies C directly after this four-bar build.
      if ((phrase[i + 1]?.symbol ?? "C") === target)
        return yes(`${show(c.symbol)} finds its answer in ${target}`);
    }
    const open = phrase.find((c) => ["Bo", "C+"].includes(c.symbol));
    return open
      ? fail(
          open.at,
          `After ${show(open.symbol)} in bar ${open.bar}, move straight to ${open.symbol === "Bo" ? "C" : "F"}`,
        )
      : fail(rat(2), "Try the diminished stack on degree 7 in bar 3, then let it rise to C");
  }
  if (part === "minor" || part === "new") {
    if (phrase.length < 2)
      return fail(rat(1), "Change the stack in bar 2 so the ear hears at least two different chords");
    const allowed = part === "minor" ? ["Dm", "Em", "Am"] : ["Dm", "Em", "Bo"];
    if (!phrase.some((c) => allowed.includes(c.symbol)))
      return fail(rat(1), `Try a stack on degree ${part === "minor" ? "2, 3 or 6" : "2, 3 or 7"} in bar 2`);
    return yes(
      part === "minor" ? "A minor triad changes the colour of the loop" : "A new chord joins the loop",
    );
  }
  if (part === "functions") {
    if (!["C", "Am", "Em"].includes(opening.symbol))
      return fail(opening.at, "Start bar 1 in the home family with I, vi or iii");
    if (last.symbol !== "C") return fail(ends(4).at, "End bar 4 on I, the C major chord");
    if (phrase.at(-2)?.symbol !== "G")
      return fail(ends(3).at, "Put V just before the last I so G pulls toward C");
    if (!phrase.slice(1, -2).some((c) => c.symbol === "F" || c.symbol === "Dm"))
      return fail(rat(1), "Give the phrase an away chord before V, for example IV or ii in bar 2");
    return yes("The phrase leaves home, builds tension and lands on I");
  }
  if (part === "cadence") {
    if (
      bars
        .slice(0, 4)
        .flat()
        .every((c) => c.symbol === "G")
    )
      return fail(rat(0), "Begin away from V so the move to G in bar 4 can ask a question");
    if (ends(4).symbol !== "G") return fail(ends(4).at, "Leave bar 4 waiting on V, the G chord");
    if (ends(7).symbol !== "G")
      return fail(ends(7).at, "End bar 7 on V so the answer can come home in bar 8");
    if (from(8).some((c) => c.symbol !== "C"))
      return fail(ends(8).at, "Bring bar 8 home to I, the C major chord");
    if (![0, 4].includes(mod12(ends(8).low)))
      return fail(ends(8).at, "Put C or E under the final chord in bar 8 to let the G bass release");
    return yes("Bar 4 waits on V and bar 8 answers on I");
  }
  return fail(rat(0), "Choose a phrase to check");
};
