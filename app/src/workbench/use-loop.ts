// Loop-region playback (ux §3.4 "Loop ⟲ bars 1–2"). The adapter's editor has no loop of its own, so a looping
// region plays through the hidden PatternPlayer (`.ribbon(fromBar, bars)`, no editor, nothing in the DOM):
// the code text is never touched, the region, the mutes and the practice tempo change live, and the
// coordinator stops the editor (and anything else) when the loop starts. The playhead is driven from the
// transport clock mapped into the region, so the roll, the staff and the bar counter follow the loop. The Band, or
// a unit song (spec §5.2), plays as the player's own Band layer, prepared exactly as under the editor
// (`prepareBandFor`): the Band's text is never glued into the learner's, and its tracks mute as `band.<label>`.
import type { LintContext } from "@oak/content-kit";
import type { BandSetup, EditorHandle, EvalOutcome, MuteMap, OakStrudel, PatternPlayer } from "@oak/strudel";
import { useCallback, useEffect, useRef, useState } from "react";
import { onAudioStop } from "../lib/oak.ts";
import type { WorkbenchClock } from "./clock.ts";
import { type LoopRegion, loopPosition } from "./loop-math.ts";
import { stopSource } from "./stop-source.ts";

export interface UseLoopOptions {
  oak: OakStrudel;
  handle: EditorHandle | null;
  clock: WorkbenchClock;
  /** Called every frame with the bar position while the loop plays (roll and staff highlights). */
  onPosition(position: number): void;
  onStopped(): void;
  lint: LintContext;
  loopBars: number;
  band: BandSetup | null;
  mutes: MuteMap;
  region: LoopRegion;
  /** Practice tempo (1, 0.85, 0.7, 0.5): the player's rate. */
  rate: number;
}

export interface LoopPlayback {
  playing: boolean;
  /** Loads `code` (and the Band) and plays the region. Resolves with the load outcome. */
  start(code: string): Promise<EvalOutcome | null>;
  stop(): void;
}

export function useLoopPlayback(opts: UseLoopOptions): LoopPlayback {
  const [playing, setPlaying] = useState(false);
  const player = useRef<PatternPlayer | null>(null);
  const raf = useRef(0);
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const playingRef = useRef(false);
  const request = useRef<AbortController | null>(null);

  const halt = useCallback(() => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = 0;
    if (playingRef.current) {
      playingRef.current = false;
      setPlaying(false);
      optsRef.current.clock.stop();
      optsRef.current.onStopped();
    }
  }, []);

  const frame = useCallback(() => {
    raf.current = 0;
    const o = optsRef.current;
    const p = player.current;
    if (!p?.playing) {
      // Stopped from elsewhere: another source claimed the coordinator, or the panic key.
      halt();
      return;
    }
    const position = loopPosition(Math.max(0, o.oak.transport.audibleCycle()), o.region);
    o.clock.tick(position);
    o.onPosition(position);
    raf.current = requestAnimationFrame(frame);
  }, [halt]);

  const stop = useCallback(() => {
    request.current?.abort();
    stopSource(optsRef.current.oak, player.current);
    halt();
  }, [halt]);

  const start = useCallback(
    async (code: string): Promise<EvalOutcome | null> => {
      const o = optsRef.current;
      request.current?.abort();
      const next = new AbortController();
      request.current = next;
      onAudioStop(next, stop);
      await o.oak.unlock();
      if (next.signal.aborted) return null;
      player.current ??= o.oak.createPatternPlayer();
      const p = player.current;
      // A Band that cannot join is dropped by the player with a warning: it never silences the learner.
      // Code without a tempo line inherits its editor's pulse and meter, including
      // when the learner turns on a region loop after the first Run.
      const lessonCtx = o.handle?.recordingSource().lessonCtx;
      const outcome = await p.load(code, {
        bars: o.loopBars,
        cps: 0,
        loop: { fromBar: o.region.from, bars: o.region.bars },
        lint: o.lint,
        band: o.band,
        ...(lessonCtx && { lessonCtx }),
      });
      if (next.signal.aborted) return null;
      if (!outcome.ok) return outcome;
      const now = optsRef.current;
      p.setLoop({ fromBar: now.region.from, bars: now.region.bars });
      p.setMutes(now.mutes);
      p.setRate(now.rate);
      now.handle?.stop();
      await p.play();
      if (next.signal.aborted || !p.playing) return null;
      playingRef.current = true;
      setPlaying(true);
      if (!raf.current) raf.current = requestAnimationFrame(frame);
      return outcome;
    },
    [frame, stop],
  );

  // Live changes while looping: the region, the mutes and the practice tempo.
  useEffect(() => {
    player.current?.setLoop({ fromBar: opts.region.from, bars: opts.region.bars });
  }, [opts.region.from, opts.region.bars]);
  useEffect(() => {
    player.current?.setMutes(opts.mutes);
  }, [opts.mutes]);
  useEffect(() => {
    player.current?.setRate(opts.rate);
  }, [opts.rate]);

  useEffect(
    () => () => {
      request.current?.abort();
      if (raf.current) cancelAnimationFrame(raf.current);
      raf.current = 0;
      stopSource(optsRef.current.oak, player.current);
      player.current?.dispose();
      player.current = null;
    },
    [],
  );

  return { playing, start, stop };
}
