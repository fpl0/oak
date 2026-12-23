// The pinned superdough schedules whole voices ahead of time. A private
// orbit lets Stop fade the preview (including delay and reverb) independently
// of the main sketch. No controller swap, second AudioContext or master mute.
import type { AudioPlan } from "@oak/drills";
import * as webaudio from "@strudel/webaudio";
import { PREPARED_LEAD_S, playEvents } from "./playback.ts";
import type { Runtime } from "./runtime.ts";

interface Orbit {
  output: GainNode;
  disconnect(): void;
}
let serial = 0;
export function playPreview(rt: Runtime, plan: AudioPlan) {
  const controller = webaudio.getSuperdoughAudioController() as { nodes: Record<string, Orbit> };
  const id = ++serial;
  const orbits = new Map<unknown, string>();
  const cuts = new Map<unknown, string>();
  const events = plan.events.map((event) => {
    const value = { ...event.value };
    const original = value.orbit ?? 1;
    const orbit = orbits.get(original) ?? `oak-preview-${id}-${orbits.size}`;
    orbits.set(original, orbit);
    value.orbit = orbit;
    // A scratch listen must neither duck nor feed the player's mix.
    delete value.duckorbit;
    delete value.bus;
    if (value.cut !== undefined) {
      const cut = cuts.get(value.cut) ?? `oak-preview-cut-${cuts.size}`;
      cuts.set(value.cut, cut);
      value.cut = cut;
    }
    return { ...event, value };
  });
  // Stretch processing advances the source by 40 ms.
  const lead = events.some((e) => e.value.stretch != null) ? PREPARED_LEAD_S + 0.04 : PREPARED_LEAD_S;
  const handle = playEvents(rt, { ...plan, events }, { exclusive: false, at: rt.ctx.currentTime + lead });
  let closed = false;
  let tail: ReturnType<typeof setTimeout> | undefined;
  const close = () => {
    if (closed) return;
    closed = true;
    clearTimeout(tail);
    const now = rt.ctx.currentTime;
    for (const key of orbits.values()) {
      const orbit = controller.nodes[key];
      if (!orbit) continue;
      delete controller.nodes[key];
      const gain = orbit.output.gain;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(gain.value, now);
      gain.linearRampToValueAtTime(0, now + 0.006);
      setTimeout(() => orbit.disconnect(), 45);
    }
  };
  void handle.done.then(() => {
    if (handle.interrupted) close();
    // A completed phrase can decay naturally until the next gesture.
    else if (!closed) tail = setTimeout(close, 1800);
  });
  return {
    startTime: handle.startTime,
    done: handle.done,
    stop() {
      handle.stop();
      close();
    },
  };
}
