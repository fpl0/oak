// Loop-Slice & Tempo-Ramp Speed Builder with live Microtiming Pocket Scatter SVG (Milestone 3.2).
// Strictly unrated while tempo < 100% or while bar-sliced: never fires rated SRS review calls.
import type { FamilyDef, MeterId, Trial } from "@oak/api";
import {
  createSpeedBuilderState,
  generateTrial,
  gradeTrial,
  type MicrotimingPass,
  microtimingSummary,
  type SpeedBuilderState,
  scaleTrialForSpeedBuilder,
  stepSpeedBuilder,
  trialAudio,
} from "@oak/drills";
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
  const [lastFeedback, setLastFeedback] = useState<string | null>(null);
  const [tapping, setTapping] = useState(false);
  const [liveTaps, setLiveTaps] = useState<number[]>([]);
  const takeStartRef = useRef<number>(0);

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

  const rawBars =
    typeof baseTrial?.params.bars === "number" ? Math.max(1, Math.round(baseTrial.params.bars)) : 1;

  const scaledTrial: Trial | null = useMemo(() => {
    if (!baseTrial) return null;
    return scaleTrialForSpeedBuilder(baseTrial, {
      tempoPct: sbState.tempoPct,
      barSlice,
    });
  }, [baseTrial, sbState.tempoPct, barSlice]);

  const targets = useMemo(
    () => (Array.isArray(scaledTrial?.params.tapTargets) ? (scaledTrial.params.tapTargets as number[]) : []),
    [scaledTrial],
  );

  const meter = (scaledTrial?.params.meter as MeterId | undefined) ?? "4/4";
  const player = useListenSequence([]);

  const summary = useMemo(() => {
    if (!scaledTrial || passes.length === 0) return null;
    return microtimingSummary(passes, { meter, cps: scaledTrial.cps });
  }, [scaledTrial, passes, meter]);

  const isUnrated = sbState.tempoPct < sbState.targetPct - 1e-6 || barSlice !== null;

  const listen = () => {
    if (!scaledTrial) return;
    const audio = trialAudio(scaledTrial);
    const clips = [];
    if (audio.cue) clips.push({ example: audio.cue, gapSec: 0.35 });
    clips.push({ example: audio.stimulus, gapSec: 0 });
    void player.playSequence(clips);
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
    const res = stepSpeedBuilder({ ...sbState, stepUpPct, barSlice }, graded.credit);
    setSbState(res.state);
    if (targets.length > 0 && liveTaps.length > 0) {
      setPasses((cur) => [...cur.slice(-5), { targets, taps: liveTaps }]);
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

  if (!runtime || !scaledTrial) {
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
          {typeof scaledTrial.params.bpm === "number" && (
            <p className="text-sm text-text-2">
              {scaledTrial.params.bpm} BPM · {meter}
            </p>
          )}
        </div>
        <Chip tone={isUnrated ? "amber" : "accent"} data-testid="speed-builder-unrated">
          {isUnrated ? "Practice ramp — counts toward mastery at 100%" : "At 100% full phrase"}
        </Chip>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm">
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
                setBarSlice(null);
                setSbState((cur) => ({ ...cur, barSlice: null }));
                setPasses([]);
              }}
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
                    const next: [number, number] = [b, b];
                    setBarSlice(next);
                    setSbState((cur) => ({ ...cur, barSlice: next }));
                    setPasses([]);
                  }}
                >
                  Bar {b}
                </Button>
              );
            })}
          </fieldset>
        )}
      </div>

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
            setSeed((s) => s + 1);
            setPasses([]);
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

      {summary && <PocketScatter summary={summary} />}
    </Card>
  );
}
