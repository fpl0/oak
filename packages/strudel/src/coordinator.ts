// PlaybackCoordinator (ux §2.1): only one source plays at a time. Pure bookkeeping; the adapter supplies
// what "panic" does to the audio graph.
import { createStore, shallowEqual } from "./store.ts";
import type { CoordinatorState, PlaybackCoordinator, PlaybackSource } from "./types.ts";

export interface CoordinatorInternals extends PlaybackCoordinator {
  /** Stops and forgets every source (panic and dispose). */
  stopAll(): void;
  /** Capture at Play, before the source has a claim. Stop All invalidates those starts too. */
  readonly stopSignal: AbortSignal;
  /** Reserve a pending exclusive start. Passive loads and cues don't compete. */
  requestStart(id: string): AbortSignal;
  readonly sources: ReadonlyMap<string, PlaybackSource>;
}

export function createCoordinator(onPanic: () => void = () => {}): CoordinatorInternals {
  const store = createStore<CoordinatorState>({ activeId: null, kind: null }, shallowEqual);
  /** Everything that claimed and has not released: normally one, briefly two while a claim stops the others. */
  const sources = new Map<string, PlaybackSource>();
  let stops = new AbortController();
  let pending: { id: string; controller: AbortController } | null = null;

  const publish = (): void => {
    const last = [...sources.values()].at(-1);
    store.set(last ? { activeId: last.id, kind: last.kind } : { activeId: null, kind: null });
  };
  const safeStop = (source: PlaybackSource): void => {
    try {
      source.stop();
    } catch (err) {
      console.warn(`[oak] stopping ${source.id} failed`, err);
    }
  };

  const release = (id: string): void => {
    if (sources.delete(id)) publish();
  };
  const stopAll = (): void => {
    const all = [...sources.values()];
    sources.clear();
    const previous = stops;
    stops = new AbortController();
    pending?.controller.abort();
    pending = null;
    previous.abort();
    for (const s of all) safeStop(s);
    publish();
  };

  return {
    get: store.get,
    subscribe: store.subscribe,
    sources,
    get stopSignal() {
      return stops.signal;
    },
    requestStart(id) {
      pending?.controller.abort();
      pending = { id, controller: new AbortController() };
      return pending.controller.signal;
    },
    claim(source) {
      // An immediate plan can win while an earlier editor is still decoding.
      if (pending?.id !== source.id) pending?.controller.abort();
      pending = null;
      const others = [...sources.values()].filter((s) => s.id !== source.id);
      // Register first: a stop() below may synchronously release, and must not clear the new claim.
      sources.delete(source.id);
      sources.set(source.id, source);
      for (const other of others) {
        sources.delete(other.id);
        safeStop(other);
      }
      publish();
      return () => release(source.id);
    },
    release,
    stopAll,
    panic() {
      stopAll();
      onPanic();
    },
  };
}
