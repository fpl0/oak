// Motion helpers (ux §7.6). Durations live in CSS (--oak-dur-*); script-driven motion asks these helpers.
import { useSyncExternalStore } from "react";

function subscribe(cb: () => void): () => void {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
  return () => obs.disconnect();
}

export function isReducedMotion(): boolean {
  return typeof document !== "undefined" && document.documentElement.dataset.motion === "reduced";
}

/** True while reduced motion is in effect (system setting or the in-app override). */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, isReducedMotion, () => false);
}

/**
 * Beat-synced ceremony: when audio is playing, ceremonial motion (unlock flips, milestone banners) starts on
 * the next downbeat. `clock` gives the current cycle and seconds per cycle; without one it runs now.
 */
export function onNextDownbeat(
  run: () => void,
  clock?: { cycle(): number; cps(): number; playing: boolean } | null,
): () => void {
  if (!clock?.playing || clock.cps() <= 0) {
    run();
    return () => {};
  }
  const cycle = clock.cycle();
  const waitMs = Math.max(0, ((Math.floor(cycle) + 1 - cycle) / clock.cps()) * 1000);
  const t = setTimeout(run, waitMs);
  return () => clearTimeout(t);
}
