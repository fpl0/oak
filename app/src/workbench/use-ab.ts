// "Hear the difference" (ux §3.6): A plays the learner's code in its editor, B plays the target as hidden
// code through the adapter's PatternPlayer (no editor, nothing in the DOM). A switch waits for the next
// downbeat of whatever plays now; Shift+A alternates yours/target every bar.
import type { BandSetup, EditorHandle, LessonCtx, OakStrudel, PatternPlayer } from "@oak/strudel";
import { useCallback, useEffect, useRef, useState } from "react";
import { onAudioStop } from "../lib/oak.ts";
import type { ABControls } from "./FeedbackPanel.tsx";
import { stopSource } from "./stop-source.ts";
import { msToNextDownbeat } from "./transport-math.ts";

export interface UseABOptions {
  oak: OakStrudel;
  handle: EditorHandle | null;
  /** Target code, already clean; null disables A/B. */
  target: string | null;
  bars: number;
  /** cps of the learner's code (the target plays at the same tempo unless it sets its own). */
  cps: number;
  /** Active practice tempo multiplier (1, 0.85, 0.7, 0.5). Default 1. */
  rate?: number;
  /** Optional Band setup for the target (e.g. accompaniment or unit song). */
  band?: BandSetup | null;
  /** Optional lesson context for the target's default tempo, key and meter. */
  lessonCtx?: LessonCtx;
}

const loadKey = (o: UseABOptions): string =>
  `${o.target ?? ""}\0${o.bars}\0${o.cps}\0${o.band?.band ?? ""}:${o.band?.flavour ?? ""}:${o.band?.code ?? ""}:${o.band?.tracks.join(",") ?? ""}:${o.band?.feel ?? ""}\0${o.lessonCtx?.meter ?? ""}:${o.lessonCtx?.defaultBpm ?? ""}:${o.lessonCtx?.key?.tonic ?? ""}:${o.lessonCtx?.key?.mode ?? ""}`;

export function useAB(opts: UseABOptions): (ABControls & { alternating: boolean; alternate(): void }) | null {
  const [active, setActive] = useState<"A" | "B" | null>(null);
  const [pendingSide, setPending] = useState<"A" | "B" | null>(null);
  const [alternating, setAlternating] = useState(false);
  const player = useRef<PatternPlayer | null>(null);
  const request = useRef<AbortController | null>(null);
  const loadedFor = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const altTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const switchingRef = useRef(false);
  const paired = useRef(false);
  const ownerRef = useRef<string | null>(null);
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const activeRef = useRef(active);
  activeRef.current = active;

  const cancel = useCallback(() => {
    request.current?.abort();
    request.current = null;
    if (timer.current) clearTimeout(timer.current);
    if (altTimer.current) clearTimeout(altTimer.current);
    timer.current = null;
    altTimer.current = null;
    paired.current = false;
  }, []);

  const abandon = useCallback(() => {
    cancel();
    ownerRef.current = null;
    activeRef.current = null;
    setAlternating(false);
    setActive(null);
    setPending(null);
  }, [cancel]);

  const stop = useCallback(() => {
    cancel();
    ownerRef.current = null;
    activeRef.current = null;
    setAlternating(false);
    stopSource(optsRef.current.oak, player.current);
    optsRef.current.handle?.stop();
    setActive(null);
    setPending(null);
  }, [cancel]);

  // A downbeat, the first load and the start itself can all outlive Stop or an external takeover.
  const begin = useCallback(() => {
    cancel();
    const next = new AbortController();
    request.current = next;
    onAudioStop(next, stop);
    const unsubscribe = optsRef.current.oak.coordinator.subscribe((state) => {
      if (switchingRef.current || next.signal.aborted) return;
      const o = optsRef.current;
      const side = paired.current && activeRef.current ? "B" : activeRef.current;
      const owned =
        side === "A"
          ? Boolean(o.handle?.playing) && (ownerRef.current === null || state.activeId === ownerRef.current)
          : side === "B"
            ? Boolean(player.current?.playing) &&
              (ownerRef.current === null || state.activeId === ownerRef.current)
            : state.activeId === null;
      if (!owned) abandon();
    });
    next.signal.addEventListener("abort", unsubscribe, { once: true });
    return next.signal;
  }, [abandon, cancel, stop]);

  /** ms until the next bar line of whatever plays now. */
  const untilDownbeat = useCallback((): number => {
    const o = optsRef.current;
    if (activeRef.current === "B" && player.current?.playing) {
      const pos = player.current.position();
      const transportCps = typeof o.oak.transport.cps === "function" ? o.oak.transport.cps() : 0;
      const liveCps =
        transportCps > 0 && Number.isFinite(transportCps) ? transportCps : o.cps * (o.rate ?? 1);
      return msToNextDownbeat(pos, liveCps);
    }
    if (activeRef.current === "A" && o.handle?.playing)
      return msToNextDownbeat(o.oak.transport.cycle(), o.oak.transport.cps());
    return 0;
  }, []);

  const startB = useCallback(async (signal: AbortSignal, compare = false): Promise<boolean> => {
    const o = optsRef.current;
    if (!o.target || signal.aborted) {
      setPending(null);
      return false;
    }
    player.current ??= o.oak.createPatternPlayer();
    const key = loadKey(o);
    if (compare || loadedFor.current !== key) {
      // Evaluate the draft under its own lint and Band settings. Only the
      // hidden player combines both patterns. No answer code enters a save.
      loadedFor.current = null;
      const draft = compare ? await o.handle?.evaluate({ autostart: false, audition: true }) : null;
      if (signal.aborted || (compare && !draft?.ok)) return false;
      const out = await player.current.load(o.target, {
        bars: o.bars,
        defaultCps: o.cps,
        ...(compare && o.handle ? { alternateWith: o.handle, cps: draft?.cps ?? o.cps } : {}),
        ...(o.band !== undefined ? { band: o.band } : {}),
        ...(o.lessonCtx !== undefined ? { lessonCtx: o.lessonCtx } : {}),
      });
      if (signal.aborted) return false;
      if (!out.ok) {
        setPending(null);
        return false;
      }
      if (!compare) loadedFor.current = key;
    }
    player.current.setRate?.(optsRef.current.rate ?? 1);
    switchingRef.current = true;
    try {
      o.handle?.stop();
      await player.current.play();
    } finally {
      switchingRef.current = false;
    }
    if (signal.aborted || !player.current.playing) {
      setPending(null);
      return false;
    }
    ownerRef.current = o.oak.coordinator.get().activeId;
    activeRef.current = compare ? "A" : "B";
    setActive(activeRef.current);
    setPending(null);
    return true;
  }, []);

  const startA = useCallback(async (signal: AbortSignal): Promise<boolean> => {
    const o = optsRef.current;
    if (signal.aborted || !o.handle) {
      setPending(null);
      return false;
    }
    switchingRef.current = true;
    let out: Awaited<ReturnType<EditorHandle["play"]>> | undefined;
    try {
      stopSource(o.oak, player.current);
      out = await o.handle.play();
    } finally {
      switchingRef.current = false;
    }
    if (signal.aborted || (out && !out.ok) || !o.handle.playing) {
      setPending(null);
      return false;
    }
    ownerRef.current = o.oak.coordinator.get().activeId ?? o.handle.id;
    activeRef.current = "A";
    setActive("A");
    setPending(null);
    return true;
  }, []);

  const switchTo = useCallback(
    (side: "A" | "B") => {
      if (paired.current) stop();
      const signal = begin();
      setAlternating(false);
      setPending(side);
      const go = () => void (side === "A" ? startA(signal) : startB(signal));
      const wait = untilDownbeat();
      if (wait <= 0) go();
      else timer.current = setTimeout(go, wait);
    },
    [begin, startA, startB, stop, untilDownbeat],
  );

  const alternate = useCallback(() => {
    if (alternating) {
      stop();
      return;
    }
    stop();
    const signal = begin();
    paired.current = true;
    setAlternating(true);
    setPending("A");
    // Only the label is on a UI timer. The Strudel scheduler has both
    // patterns before the first beat and never restarts between bars.
    const follow = () => {
      if (signal.aborted) return;
      const cycle = Math.max(0, optsRef.current.oak.transport.audibleCycle());
      const side = Math.floor(cycle) % 2 ? "B" : "A";
      if (side !== activeRef.current) {
        activeRef.current = side;
        setActive(side);
      }
      altTimer.current = setTimeout(follow, 32);
    };
    void startB(signal, true).then((ok) => {
      if (signal.aborted) return;
      if (ok) follow();
      else stop();
    });
  }, [alternating, begin, startB, stop]);

  // Live practice tempo updates apply to Side B without needing a reload.
  useEffect(() => {
    player.current?.setRate?.(opts.rate ?? 1);
  }, [opts.rate]);

  // A new target, length, tempo, band or lessonCtx means a new load; leaving the page stops and frees the hidden player.
  const currentLoadKey = loadKey(opts);
  useEffect(() => {
    loadedFor.current = null;
  }, [currentLoadKey]);
  useEffect(
    () => () => {
      cancel();
      stopSource(optsRef.current.oak, player.current);
      player.current?.dispose();
      player.current = null;
    },
    [cancel],
  );

  if (!opts.target) return null;
  return {
    active,
    pendingSide,
    alternating,
    playA: () => switchTo("A"),
    playB: () => switchTo("B"),
    stop,
    alternate,
  };
}
