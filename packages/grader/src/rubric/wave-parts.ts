import type { NEvent } from "@oak/content-kit";
import { selectTrack } from "../analyze/tracks.ts";
import { SILENT_GAIN } from "../normalize/nevent.ts";
import type { Normalized } from "../types.ts";
import type { RubricContext } from "./context.ts";
import type { CorrectionEval } from "./corrections-rules.ts";

const aliases: Record<string, string> = { tri: "triangle", sqr: "square", saw: "sawtooth", sin: "sine" };
export function oscillatorOf(e: NEvent): string {
  return aliases[e.s ?? ""] ?? e.s ?? "triangle";
}

// Toolbox-free grading (e.g. isolated previews) still rejects unknown tables.
const tables = new Set(
  "wt_basic wt_organ wt_epiano wt_bass wt_fm wt_chip wt_voice wt_clav wt_morph wt_pwm wt_drawbar wt_fmsweep".split(
    " ",
  ),
);

/** Superdough waveformN multiplies the stock harmonics by the list. The
 * PeriodicWave is normalized, so test the relative level of each component. */
function waveOf(e: NEvent, ctx: RubricContext) {
  const wave = oscillatorOf(e);
  if (wave.startsWith("wt_") && (ctx.pitchedSounds ?? tables).has(wave))
    return { full: true, chosen: false, issue: "" };
  if (wave !== "sawtooth" && wave !== "square" && wave !== "triangle")
    return { full: false, chosen: false, issue: "choose a sawtooth, square, triangle or wavetable" };
  const raw = e.controls?.partials ?? e.sampleN;
  if (!raw) return { full: true, chosen: false, issue: "" };
  // The evaluator preserves a numeric count as a number and a list as comma-separated levels.
  const list = typeof raw === "string";
  const levels = list ? raw.split(",").map(Number) : Array.from({ length: Math.min(64, raw) }, () => 1);
  const odd = wave !== "sawtooth";
  const strengths = levels.map((level, i) => {
    const harmonic = i + 1;
    if (!Number.isFinite(level) || (odd && harmonic % 2 === 0)) return 0;
    return Math.abs(level) / harmonic ** (wave === "triangle" ? 2 : 1);
  });
  const floor = Math.max(...strengths) * SILENT_GAIN;
  const full = strengths.filter((x) => x > floor).length >= 2;
  const issue = odd
    ? `a ${wave} uses only odd harmonics. Try raising slots 1 and 3 of the list`
    : "raise at least two levels in the sawtooth list so both harmonics come through";
  return { full, chosen: full && list, issue };
}

/** One required Make rule, two separately visible goals. Extra parts cannot
 * supply a missing wave or a partials list for either of the requested lines. */
export function waveParts(n: Normalized, ctx: RubricContext): CorrectionEval {
  const lines = [
    { track: "bass", role: "@bass", name: "bass" },
    { track: "mel", role: "@melody", name: "riff" },
  ].map(({ track, role, name }) => {
    const events = n.byTrack[track] ?? selectTrack(n, role);
    const notes = events.filter((e) => e.midi !== null && !e.drum && (e.clipDur ?? e.dur)[0] > 0);
    const waves = notes.map((e) => waveOf(e, ctx));
    const problem = waves.find((w) => !w.full);
    return {
      name,
      track: events[0]?.track ?? track,
      issue: notes.length ? problem?.issue : "play some notes and make sure the line is audible",
      chosen: waves.some((w) => w.chosen),
    };
  });
  const problem = lines.find((line) => line.issue);
  const list = lines.some((line) => line.chosen);
  const matches = [...(!problem ? ["waves"] : []), ...(list ? ["partials"] : [])];
  return {
    ok: !problem && list,
    value: matches.length,
    target: 2,
    matches,
    ...(problem ? { where: { track: problem.track } } : {}),
    detail: problem
      ? `On the ${problem.name}, ${problem.issue}.`
      : !list
        ? "Add a .partials() list to the bass or riff on a sawtooth, square or triangle. Keep at least two harmonics audible."
        : "Both lines use waves with harmonics and you chose the levels on at least one.",
  };
}
