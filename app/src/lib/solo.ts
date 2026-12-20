/** The first S isolates a part. The next adds a partner, so a learner can
 * follow a bass against the kick without muting every other instrument.
 * Muted parts keep their mute for the return to the original mix. */
export interface SoloSelection<T extends string = string> {
  solo: T | null;
  alsoSolo?: readonly T[];
}

export function soloLabels<T extends string>(mix: SoloSelection<T>): T[] {
  return mix.solo === null ? [] : [mix.solo, ...(mix.alsoSolo ?? [])];
}

export function soloSelection<T extends string>(labels: readonly T[]): SoloSelection<T> {
  const [solo, ...alsoSolo] = labels;
  return { solo: solo ?? null, ...(alsoSolo.length > 0 && { alsoSolo }) };
}

export function changeSolo<T extends string>(mix: SoloSelection<T>, label: T): SoloSelection<T> {
  const selected = new Set(soloLabels(mix));
  if (!selected.delete(label)) selected.add(label);
  return soloSelection([...selected]);
}
