// Oak 2.0 W3 (PLAN §4 S6, "Choosing a Tempo"): tempo try. The learner's loop plays at its own tempo, 8 BPM slower and
// 8 BPM faster (PLAN S6's −8 / 0 / +8), as A, B and C in a shuffled order with the BPM hidden; the learner picks one by
// feel, and only then does Oak name its BPM ("B was 104 BPM."). "Use it" writes that tempo line (one undoable change);
// "Keep mine" changes nothing. Never a recommendation. Pure: tested in tempo-try.test.ts.
import { tempoLineOf } from "@oak/api";
import type { MeterId, MeterSpec } from "@oak/content-kit";
import { cpmToBpm, METERS, tempoLine, tempoOfCode } from "@oak/theory";
import { tokenizer } from "acorn";
import { OAK_DEFAULTS } from "./model.ts";

/** PLAN S6's step: the loop is also played this many BPM slower and faster. */
export const TEMPO_TRY_STEP = 8;
/** The tempos the New sketch dialog offers (its tempo field): a variant outside them is left out. */
export const TEMPO_TRY_MIN = 40;
export const TEMPO_TRY_MAX = 240;
/** Bars each option plays. Oak's call: long enough to feel the groove, short enough to compare three. */
export const TEMPO_TRY_BARS = 2;

export type TempoOffset = -8 | 0 | 8;
export const TEMPO_OFFSETS: readonly TempoOffset[] = [-TEMPO_TRY_STEP, 0, TEMPO_TRY_STEP] as TempoOffset[];
export type TempoOptionName = "A" | "B" | "C";
export interface TempoOption {
  name: TempoOptionName;
  bpm: number;
  code: string;
}

const round1 = (x: number): number => Math.round(x * 10) / 10;

export { tempoOfCode };

/** The tempo line wins, then the sketch's own pulse, then Oak's default. */
export function bpmOfCode(code: string, meter: MeterId, defaultBpm: number = OAK_DEFAULTS.bpm): number {
  return tempoOfCode(code, meter) ?? defaultBpm;
}

/** The same bytes may appear in comments and strings. For a meter switch,
 * also rule out a second tempo, even on a shared line or inside a function. */
function tempoStart(code: string, statement: string, requireSingle = false): number {
  let at = -1;
  try {
    for (const { type, start, end } of tokenizer(code, { ecmaVersion: "latest" })) {
      if (type.label !== "name" || !/^set[Cc]p[ms]$/.test(code.slice(start, end))) continue;
      const matches = code.startsWith(statement, start);
      if (requireSingle) {
        if (at >= 0 || !matches) return -1;
        at = start;
      } else if (matches && tempoLineOf(code.slice(0, start + statement.length)) === statement) return start;
    }
  } catch {
    return -1;
  }
  return at;
}

/**
 * The code at `bpm`: its first tempo statement replaced by `tempoLine(bpm, meter)`, every other byte unchanged; with
 * no tempo statement the tempo line and a blank line go first.
 */
export function withTempo(code: string, bpm: number, meter: MeterId): string {
  const line = tempoLine(bpm, meter);
  const statement = tempoLineOf(code);
  const at = statement === null ? -1 : tempoStart(code, statement);
  if (statement === null || at < 0) return `${line}\n\n${code}`;
  return code.slice(0, at) + line + code.slice(at + statement.length);
}

/** One cycle for every example. In compound time the hi-hat names the
 * written eighths while the metronome marks the larger beats. */
export function meterWritingCue(meter: MeterSpec) {
  const count = meter.num;
  const unit = meter.den === 8 ? "eighths" : "quarters";
  const guide =
    meter.tempoUnit === "dottedQuarter"
      ? `The metronome clicks ${meter.unitsPerBar} dotted quarters per bar, one click every three hits.`
      : meter.grouping.length < meter.num
        ? `Count ${meter.grouping.join("+")} with the metronome, one click per hit.`
        : "Each hit lands on a metronome click.";
  return `Try s("hh*${count}") for ${count} even ${unit}. ${guide}`;
}

/** Keep the true pulse in the code. The tenths used by the transport display
 * would change the bar duration on a switch like 100/3 → 133.3/4. Tidy up
 * floating point noise (e.g. 115/7 × 7), without rounding a repeating fraction. */
function pulseLine(cpm: number, pulse: MeterId, to: MeterId) {
  const bpm = cpmToBpm(cpm, pulse);
  const tidy = Number(bpm.toPrecision(12));
  return tempoLine(Math.abs(tidy - bpm) <= Number.EPSILON * bpm * 2 ? tidy : bpm, to);
}

/** Both choices show the new meter's divisor. Keep the cycle rate or the
 * former pulse, without changing code until the learner selects an edit. */
export function meterTempoChoice(code: string, from: MeterId, to: MeterId) {
  if (from === to) return null;
  const before = tempoOfCode(code, from);
  const now = tempoOfCode(code, to);
  if (!before || !now) return null;
  const statement = tempoLineOf(code);
  if (!statement) return null;
  const numeric = /^setCp([ms])\s*\(\s*([\d.]+)\s*(?:\/\s*([\d.]+)\s*)?\)\s*;?$/i.exec(statement);
  if (!numeric) return null;
  const seconds = numeric[1] === "s";
  const cpm = (Number(numeric[2]) / Number(numeric[3] ?? 1)) * (seconds ? 60 : 1);
  const fits = !seconds && Number(numeric[3]) === METERS[to].unitsPerBar;
  if (fits && before === now) return null;
  const at = tempoStart(code, statement, true);
  if (at < 0) return null;
  const end = statement.indexOf(")") + 1;
  const write = (value: string) => code.slice(0, at) + value + code.slice(at + end);
  const barLine = fits ? statement.slice(0, end) : pulseLine(cpm, to, to);
  const line = pulseLine(cpm, from, to);
  return { before, now, barLine, barCode: write(barLine), line, updated: write(line), code, meter: to };
}

/**
 * The options in `order` (offsets from the code's tempo), named A, B, C in that order. A variant below
 * TEMPO_TRY_MIN or above TEMPO_TRY_MAX is left out (the names stay consecutive).
 */
export function tempoTryOptions(
  code: string,
  meter: MeterId,
  order: readonly TempoOffset[],
  defaultBpm: number = OAK_DEFAULTS.bpm,
): TempoOption[] {
  const own = tempoOfCode(code, meter);
  const base = own ?? defaultBpm;
  const names: TempoOptionName[] = ["A", "B", "C"];
  const out: TempoOption[] = [];
  for (const offset of order) {
    const bpm = round1(base + offset);
    if (bpm < TEMPO_TRY_MIN || bpm > TEMPO_TRY_MAX) continue;
    const name = names[out.length];
    if (name === undefined) break;
    // The learner's own tempo plays their code as it is.
    out.push({ name, bpm, code: offset === 0 && own !== null ? code : withTempo(code, bpm, meter) });
  }
  return out;
}

/** A shuffled order of the three offsets (Fisher–Yates over `rng`, `Math.random` in the app). */
export function shuffledOffsets(rng: () => number): TempoOffset[] {
  const a = [...TEMPO_OFFSETS];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    const t = a[i] as TempoOffset;
    a[i] = a[j] as TempoOffset;
    a[j] = t;
  }
  return a;
}

/** Every string of the tempo try (descriptive: tempo-try.test.ts). No option label names a tempo before the pick. */
export const TEMPO_TRY_WORDS = {
  button: "Tempo try",
  intro: (count: number) =>
    `Your loop at ${count === 2 ? "two" : "three"} tempos in a shuffled order. Pick the one that feels right, then see the BPM.`,
  play: (count: number) => (count === 2 ? "Play A and B" : "Play A, B and C"),
  outside: `To compare tempos, set the loop between ${TEMPO_TRY_MIN} and ${TEMPO_TRY_MAX} BPM.`,
  option: (name: TempoOptionName) => `Option ${name}`,
  pick: (name: TempoOptionName) => `I pick ${name}`,
  reveal: (name: TempoOptionName, bpm: number) => `${name} was ${bpm} BPM.`,
  yours: (bpm: number) => `Your loop is at ${bpm} BPM.`,
  use: "Use it",
  keep: "Keep mine",
  again: "Try again",
  close: "Close",
  nothingToPlay: "Write a line and run it to hear your loop at different speeds.",
} as const;
