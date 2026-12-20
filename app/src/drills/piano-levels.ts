import type { AudioPlan } from "@oak/drills";

// v5 piano.json maps to the nearest recorded key (lower on ties).
// On the final mix at gain 0.8 the first 100 ms of these three samples
// measured −26.6, −28.4 and −31.4 dBFS against about −23.5 on either side.
// Keep natural decay, but remove the sudden dip as a line crosses a sample.
function soloTrim(note: number) {
  if (note > 52.5 && note <= 55.5) return 1.4; // F♯3
  if (note > 55.5 && note <= 58.5) return 1.75; // A3
  if (note > 70.5 && note <= 75) return 2.2; // C5 (no D♯5 sample)
  return 1;
}

/** Match plain piano notes across drill questions, previews, and feedback.
 * The adjustment depends only on the sample. Keep chord voicings, sound
 * controls and non-piano layers intact, and never modify a reusable plan. */
export function practicePiano(plan: AudioPlan): AudioPlan {
  if (
    !plan.events.some(
      ({ value }) => value.s === "piano" && typeof value.note === "number" && soloTrim(value.note) !== 1,
    )
  )
    return plan;
  const starts = new Map<number, number>();
  for (const { at, value } of plan.events)
    if (value.note !== undefined) starts.set(at, (starts.get(at) ?? 0) + 1);
  const events = plan.events.map((e) => {
    const v = e.value;
    if (
      v.s !== "piano" ||
      typeof v.note !== "number" ||
      starts.get(e.at) !== 1 ||
      Object.keys(v).some((k) => !["s", "note", "gain", "release", "cut"].includes(k))
    )
      return e;
    const trim = soloTrim(v.note);
    return trim === 1 ? e : { ...e, value: { ...v, gain: (v.gain ?? 1) * trim } };
  });
  return { ...plan, events };
}
