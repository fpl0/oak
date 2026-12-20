// A device chosen during setup takes effect before the quiet check persists it.
// Outside setup, use the same choice for lessons, drills and humming.
let readSaved = (): string | null => null;
let pending: { id: string | null; previous: string | null } | null = null;
let readSingLatency = (): number => 0;

/** Read the profile already loaded for this screen. Selecting a device never requests permission. */
export function bindMicDevice(read: () => string | null) {
  readSaved = read;
  pending = null;
}

export function bindSingLatency(read: () => number | null | undefined) {
  readSingLatency = () => {
    const v = read();
    return typeof v === "number" && Number.isFinite(v) ? v : 0;
  };
}

export function singLatencyMs(): number {
  return readSingLatency();
}

export function setInputDevice(id: string | null) {
  pending = { id, previous: readSaved() };
}

export function inputDevice(): string | null {
  const saved = readSaved();
  if (pending && saved !== pending.previous) pending = null;
  return pending ? pending.id : saved;
}
