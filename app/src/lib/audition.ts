// One audition at a time. Stop also cancels a card that is still loading so an
// earlier choice cannot start playing after the learner switches to another.
import type { OakStrudel, PatternPlayer, ScopePanel } from "@oak/strudel";
import { interruptListeningPlan, stopListeningPlan } from "./listening-plan.ts";
import { getOak, onAudioStop } from "./oak.ts";
import { playingPhrase } from "./playing-phrase.ts";

let stopCurrent: (() => void) | null = null;

export function auditionCode(
  code: string,
  bars = 2,
  onEnd?: (ok: boolean) => void,
  mode: "card" | "example" = "card",
  onScope?: (oak: OakStrudel, panels: ScopePanel[]) => void,
): () => void {
  stopCurrent?.();
  let player: PatternPlayer | null = null;
  let phrase: ReturnType<typeof playingPhrase> | undefined;
  let closed = false;
  const request = new AbortController();
  const finish = (ok: boolean, manual = false) => {
    if (closed) return;
    closed = true;
    request.abort();
    phrase?.close(manual);
    player?.dispose();
    if (stopCurrent === stop) stopCurrent = null;
    onEnd?.(ok);
  };
  const stop = () => finish(true, true);
  stopCurrent = stop;
  onAudioStop(request, stop);
  void (async () => {
    const oak = await getOak();
    if (closed) return;
    if (!(await oak.unlock())) return finish(false);
    if (closed) return;
    player = oak.createPatternPlayer();
    // MDX examples play their written excerpt twice. Cards play just once.
    if (mode === "example") player.setLoop({ fromBar: 0, bars, untilBar: 2 * bars });
    else player.setEnd(bars);
    const out = await player.load(code, {
      bars,
      cps: 0,
      ...(mode === "card" && {
        lint: { profile: "studio", unlocked: new Set<never>(), allowPreview: true, meter: "4/4", key: null },
      }),
    });
    if (closed) return;
    if (!out.ok) return finish(false);
    // Let a completed card ring naturally until the next audition claims the bus.
    interruptListeningPlan(oak);
    await player.play();
    if (closed) return;
    const source = oak.transport.activeEditorId;
    if (player.playing && source && oak.coordinator.get().activeId === source)
      stopListeningPlan(oak, player, { kind: "pattern-player", trackRelease: true });
    phrase = playingPhrase(oak, player, mode === "example" ? 2 * bars : bars, () => finish(true));
    if (out.panels?.length) onScope?.(oak, out.panels);
  })().catch(() => finish(false));
  return stop;
}
