// Loop-Slice & Tempo-Ramp Speed Builder with live Microtiming Pocket Scatter SVG (Milestone 3.2).
// Strictly unrated while tempo < 100% or while bar-sliced: never fires rated SRS review calls.
import type { FamilyDef, MeterId, Trial } from "@oak/api";
import {
  barsOfTrial,
  bpmOfTrial,
  createSpeedBuilderState,
  generateTrial,
  gradeTrial,
  type MicrotimingPass,
  type MicrotimingSummary,
  microtimingSummary,
  type SpeedBuilderState,
  scaleTrialForSpeedBuilder,
  stepSpeedBuilder,
  trialAudio,
} from "@oak/drills";
import { METERS } from "@oak/theory";
import { Play, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../ui/kit/Button.tsx";
import { Card, Chip, Kbd } from "../ui/kit/basics.tsx";
import { PocketScatter } from "./PocketScatter.tsx";
import type { DrillData } from "./use-drill-data.ts";
import { useListenSequence } from "./use-listen-sequence.ts";

export interface SpeedBuilderProps {
  def: FamilyDef;
  data: DrillData;
  level: number;
  startPct?: number;
  onBack?(): void;
  onTargetMastered?(): void;
}

const TEMPO_PRESETS = [0.6, 0.7, 0.8, 0.9, 1.0] as const;

export function SpeedBuilder({
  def,
  data,
  level,
  startPct = 0.7,
  onBack,
  onTargetMastered,
}: SpeedBuilderProps) {
  const runtime = useMemo(() => {
    try {
      return data.registry.family(def.id);
    } catch {
      return null;
    }
  }, [data.registry, def.id]);
  const st = data.states.get(def.id);
  const openCategories = useMemo(
    () => st?.openCategories ?? def.levels[Math.max(0, level - 1)]?.categories ?? [],
    [st?.openCategories, def.levels, level],
  );

  const [seed, setSeed] = useState(1);
  const [stepUpPct, setStepUpPct] = useState<0.05 | 0.1>(0.05);
  const [barSlice, setBarSlice] = useState<[number, number] | null>(null);
  const [sbState, setSbState] = useState<SpeedBuilderState>(() =>
    createSpeedBuilderState({ startPct, stepUpPct: 0.05, barSlice: null }),
  );
  const [passes, setPasses] = useState<MicrotimingPass[]>([]);
  const [lastSummary, setLastSummary] = useState<MicrotimingSummary | null>(null);
  const [lastFeedback, setLastFeedback] = useState<string | null>(null);
  const [tapping, setTapping] = useState(false);
  const [liveTaps, setLiveTaps] = useState<number[]>([]);
  const [activeBeat, setActiveBeat] = useState<number>(0);
  const [clickOn, setClickOn] = useState(true);
  const takeStartRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(
    () => () => {
      const ctx = audioCtxRef.current;
      audioCtxRef.current = null;
      if (ctx && ctx.state !== "closed") void ctx.close().catch(() => {});
    },
    [],
  );

  const baseTrial: Trial | null = useMemo(() => {
    if (!runtime) return null;
    const cat = openCategories[0] ?? def.levels[Math.max(0, level - 1)]?.categories[0] ?? "";
    return generateTrial(
      runtime,
      { index: seed, family: def.id, level, category: cat, seed: seed * 1009 + level },
      data.profile,
      openCategories,
    );
  }, [runtime, openCategories, def.levels, def.id, level, seed, data.profile]);

  const rawBars = baseTrial ? barsOfTrial(baseTrial) : 1;

  const scaledTrial: Trial | null = useMemo(() => {
    if (!baseTrial) return null;
    return scaleTrialForSpeedBuilder(baseTrial, {
      tempoPct: sbState.tempoPct,
      barSlice,
    });
  }, [baseTrial, sbState.tempoPct, barSlice]);

  const effectiveBpm = scaledTrial ? bpmOfTrial(scaledTrial) : null;

  const targets = useMemo(
    () => (Array.isArray(scaledTrial?.params.tapTargets) ? (scaledTrial.params.tapTargets as number[]) : []),
    [scaledTrial],
  );

  const meter = (scaledTrial?.params.meter as MeterId | undefined) ?? "4/4";
  const unitsPerBar = (METERS[meter] ?? METERS["4/4"]).unitsPerBar;
  const player = useListenSequence([]);

  const isUnrated = sbState.tempoPct < sbState.targetPct - 1e-6 || barSlice !== null;

  const playClick = useCallback(
    (accent: boolean) => {
      if (!clickOn || typeof window === "undefined") return;
      try {
        const Ctx = window.AudioContext;
        if (!Ctx) return;
        const ctx = audioCtxRef.current ?? new Ctx();
        audioCtxRef.current = ctx;
        if (ctx.state === "suspended") void ctx.resume().catch(() => {});
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = accent ? 1040 : 720;
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.045);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.05);
      } catch {
        // Ignore unavailable audio contexts (e.g., headless browsers without audio hardware).
      }
    },
    [clickOn],
  );

  useEffect(() => {
    if (!tapping || !scaledTrial || scaledTrial.cps <= 0) return;
    const beatMs = Math.max(150, 1000 / scaledTrial.cps / unitsPerBar);
    let beatIdx = 1;
    setActiveBeat(1);
    playClick(true);
    const id = window.setInterval(() => {
      beatIdx = (beatIdx % unitsPerBar) + 1;
      setActiveBeat(beatIdx);
      playClick(beatIdx === 1);
    }, beatMs);
    return () => {
      window.clearInterval(id);
      setActiveBeat(0);
    };
  }, [tapping, scaledTrial, unitsPerBar, playClick]);

  const listen = () => {
    if (!scaledTrial) return;
    const audio = trialAudio(scaledTrial);
    const clips = [];
    if (audio.cue) clips.push({ example: audio.cue, gapSec: 0.35 });
    clips.push({ example: audio.stimulus, gapSec: 0 });
    void player.playSequence(clips);
  };

  const cancelActiveTake = () => {
    setTapping(false);
    player.stop();
  };

  const selectTempoPct = (pct: number) => {
    cancelActiveTake();
    setSbState((cur) => ({ ...cur, tempoPct: pct, cleanStreak: 0, missStreak: 0 }));
    setPasses([]);
    setLastFeedback(`Tempo set to ${Math.round(pct * 100)}%.`);
  };

  const startTake = () => {
    player.stop();
    takeStartRef.current = performance.now();
    setLiveTaps([]);
    setTapping(true);
    setLastFeedback(null);
  };

  const recordTap = useCallback(() => {
    if (!tapping) return;
    const sec = (performance.now() - takeStartRef.current) / 1000;
    setLiveTaps((cur) => [...cur, sec]);
  }, [tapping]);

  useEffect(() => {
    if (!tapping) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        recordTap();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tapping, recordTap]);

  const finishTake = () => {
    if (!runtime || !scaledTrial) return;
    setTapping(false);
    const graded = gradeTrial(
      runtime,
      scaledTrial,
      { taps: liveTaps, rtMs: Math.max(0, Math.round(performance.now() - takeStartRef.current)), replays: 0 },
      data.profile,
    );

    // Compute pocket summary at the exact CPS this pass was tapped on so beat buckets never mix tempos.
    if (targets.length > 0 && liveTaps.length > 0) {
      const nextPasses = [...passes.slice(-5), { targets, taps: liveTaps }];
      setLastSummary(microtimingSummary(nextPasses, { meter, cps: scaledTrial.cps }));
      setPasses(nextPasses);
    }

    const res = stepSpeedBuilder({ ...sbState, stepUpPct, barSlice }, graded.credit);
    setSbState(res.state);
    // Clear accumulated passes whenever tempo changes so future passes never compute against a mismatched CPS.
    if (Math.abs(res.state.tempoPct - sbState.tempoPct) > 1e-6) {
      setPasses([]);
    }

    const pct = Math.round(graded.credit * 100);
    if (res.action === "promote") {
      setLastFeedback(
        `${pct}% — two clean passes. Tempo stepped up to ${Math.round(res.state.tempoPct * 100)}%.`,
      );
    } else if (res.action === "demote") {
      setLastFeedback(
        `${pct}% — stepped back to ${Math.round(res.state.tempoPct * 100)}% to rebuild the pocket.`,
      );
    } else if (res.action === "target-complete") {
      setLastFeedback(`${pct}% at 100% on the full phrase. Ready to count toward mastery.`);
      onTargetMastered?.();
    } else {
      setLastFeedback(`${pct}% — holding at ${Math.round(res.state.tempoPct * 100)}%.`);
    }
  };

  if (!runtime || !scaledTrial || def.answer !== "tap") {
    return (
      <Card className="p-6" data-testid="speed-builder-unavailable">
        <p className="text-text-2">Speed Builder is not available for {def.title}.</p>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-5 p-6" data-testid="speed-builder">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-text-2">Speed Builder · {def.title}</p>
          <h2 className="text-h2" data-testid="speed-builder-pct">
            {Math.round(sbState.tempoPct * 100)}% tempo
          </h2>
          {effectiveBpm !== null && (
            <p className="text-sm text-text-2" data-testid="speed-builder-bpm">
              {effectiveBpm} BPM · {meter}
            </p>
          )}
        </div>
        <Chip tone={isUnrated ? "amber" : "accent"} data-testid="speed-builder-unrated">
          {isUnrated ? "Practice ramp — counts toward mastery at 100%" : "At 100% full phrase"}
        </Chip>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <fieldset className="flex flex-wrap items-center gap-1.5" aria-label="Tempo">
          <span className="text-text-3">Tempo:</span>
          {TEMPO_PRESETS.map((t) => (
            <Button
              key={t}
              size="sm"
              variant={Math.abs(sbState.tempoPct - t) < 0.01 ? "primary" : "secondary"}
              onClick={() => selectTempoPct(t)}
              data-testid={`speed-tempo-${Math.round(t * 100)}`}
            >
              {Math.round(t * 100)}%
            </Button>
          ))}
        </fieldset>
        <fieldset className="flex items-center gap-1.5" aria-label="Tempo step">
          <span className="text-text-3">Step:</span>
          {([0.05, 0.1] as const).map((s) => (
            <Button
              key={s}
              size="sm"
              variant={stepUpPct === s ? "primary" : "secondary"}
              onClick={() => {
                setStepUpPct(s);
                setSbState((cur) => ({ ...cur, stepUpPct: s }));
              }}
            >
              +{Math.round(s * 100)}%
            </Button>
          ))}
        </fieldset>
        {rawBars > 1 && (
          <fieldset className="flex flex-wrap items-center gap-1.5" aria-label="Bar slice">
            <span className="text-text-3">Slice:</span>
            <Button
              size="sm"
              variant={barSlice === null ? "primary" : "secondary"}
              onClick={() => {
                cancelActiveTake();
                setBarSlice(null);
                setSbState((cur) => ({ ...cur, barSlice: null }));
                setPasses([]);
                setLastSummary(null);
              }}
              data-testid="speed-slice-all"
            >
              All bars
            </Button>
            {Array.from({ length: rawBars }, (_, i) => i + 1).map((b) => {
              const active = barSlice?.[0] === b && barSlice?.[1] === b;
              return (
                <Button
                  key={b}
                  size="sm"
                  variant={active ? "primary" : "secondary"}
                  onClick={() => {
                    cancelActiveTake();
                    const next: [number, number] = [b, b];
                    setBarSlice(next);
                    setSbState((cur) => ({ ...cur, barSlice: next }));
                    setPasses([]);
                    setLastSummary(null);
                  }}
                  data-testid={`speed-slice-${b}`}
                >
                  Bar {b}
                </Button>
              );
            })}
          </fieldset>
        )}
      </div>

      {tapping && (
        <div className="flex items-center gap-2" aria-hidden data-testid="speed-beat-pulse">
          {Array.from({ length: unitsPerBar }, (_, i) => i + 1).map((b) => (
            <span
              key={b}
              className={
                b === activeBeat
                  ? "flex size-7 items-center justify-center rounded-full bg-accent text-xs font-semibold text-on-accent"
                  : "flex size-7 items-center justify-center rounded-full border border-border bg-surface-2 text-xs text-text-3"
              }
            >
              {b}
            </span>
          ))}
          <label className="ml-2 flex items-center gap-1 text-xs text-text-3">
            <input type="checkbox" checked={clickOn} onChange={(e) => setClickOn(e.target.checked)} />
            Click
          </label>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" icon={<Play className="size-4" aria-hidden />} onClick={listen}>
          Listen
        </Button>
        {!tapping ? (
          <Button variant="primary" onClick={startTake} data-testid="speed-builder-start-take">
            Start take
          </Button>
        ) : (
          <>
            <Button variant="primary" onPointerDown={recordTap} data-testid="speed-builder-tap">
              Tap <Kbd tone="inverse">Space</Kbd> ({liveTaps.length})
            </Button>
            <Button variant="secondary" onClick={finishTake} data-testid="speed-builder-finish-take">
              Finish take
            </Button>
          </>
        )}
        <Button
          size="sm"
          variant="ghost"
          icon={<RotateCcw className="size-4" aria-hidden />}
          onClick={() => {
            cancelActiveTake();
            setSeed((s) => s + 1);
            setPasses([]);
            setLastSummary(null);
            setLastFeedback(null);
          }}
        >
          New phrase
        </Button>
        {onBack && (
          <Button size="sm" variant="ghost" onClick={onBack}>
            Back to setup
          </Button>
        )}
      </div>

      <p className="text-sm text-text-2" aria-live="polite" data-testid="speed-builder-feedback">
        {lastFeedback ??
          `Clean passes at this tempo: ${sbState.cleanStreak} of 2 before stepping up +${Math.round(stepUpPct * 100)}%.`}
      </p>

      {lastSummary && <PocketScatter summary={lastSummary} />}
    </Card>
  );
}
