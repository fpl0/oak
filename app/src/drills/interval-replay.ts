import type { Degree, KeySpec } from "@oak/api";
import type { AudioPlan } from "@oak/drills";
import { degreeSemitones, pcOf } from "@oak/theory";

/** In-key trials are ordered pairs up to an octave. A degree names a pitch
 * class. In these pairs repeated degrees mean an octave, including 1 → 1.
 * Keep the direction. Pick the nearest register for the pair as a unit,
 * so a correct first or second note stays put across the tonic. */
export function intervalAnswer(target: AudioPlan, key: KeySpec, answer: readonly Degree[]): AudioPlan | null {
  const [a, b] = answer;
  if (answer.length !== 2 || !a || !b || target.events.length !== 2) return null;
  const [low, high] = [...target.events].sort((x, y) => Number(x.value.note) - Number(y.value.note));
  const lo = low?.value.note;
  const hi = high?.value.note;
  if (!low || !high || typeof lo !== "number" || typeof hi !== "number" || hi <= lo || hi - lo > 12)
    return null;
  const down = low.at > high.at;
  const root = lo - ((lo - pcOf(key.tonic) + 12) % 12);
  const x = degreeSemitones(down ? b : a);
  const y = degreeSemitones(down ? a : b);
  const first = root + x;
  const second = root + y + (y <= x ? 12 : 0);
  const shift = 12 * Math.round((lo - first + (hi - second)) / 24);
  const lower = first + shift;
  const upper = second + shift;
  if (lower === lo && upper === hi) return null;
  const one = { ...low, value: { ...low.value, note: lower } };
  const two = { ...high, value: { ...high.value, note: upper } };
  return { ...target, events: down ? [two, one] : [one, two] };
}
