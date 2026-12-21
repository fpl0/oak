// 3-stage A/B contrast RehabRunner (Milestone 2.2):
//   Stage 1 (Listen & Compare, unscored): side-by-side A/B audio on the same root/tonic highlighting the
//     distinguishing note/interval.
//   Stage 2 (Binary Discrimination, 4 trials): draws only from [a, b].
//   Stage 3 (Re-entry, 2 trials): restores the full open level pool to confirm transfer.
import type { Answer, ChordQuality, Degree, DrillSession, FamilyDef, Trial } from "@oak/api";
import {
  generateRehabContrastTrials,
  gradeTrial,
  planRehabContrastSet,
  type RehabContrastPlan,
  trialAudio,
} from "@oak/drills";
import { clsx } from "clsx";
import { Play, Volume2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { callApi } from "../lib/api.ts";
import { Button } from "../ui/kit/Button.tsx";
import { Card, Chip, Progress } from "../ui/kit/basics.tsx";
import { toast } from "../ui/kit/Toast.tsx";
import { optionLabel } from "./model.ts";
import type { DrillData } from "./use-drill-data.ts";
import { useListenSequence } from "./use-listen-sequence.ts";

export interface RehabRunnerProps {
  def: FamilyDef;
  data: DrillData;
  level: number;
  pair: [string, string] | null;
  sessionId?: string | null;
  warmupItemId?: string | null;
  initialSession?: DrillSession | null;
  /** Optional server drill session ID created before navigation (`?drillId=...`). Reused so no orphan row is created. */
  initialSessionId?: string | null;
  continueLabel?: string;
  onDone(result: { drillSessionId: string | null; meanCredit: number; resolved: boolean }): void;
  onBack?(): void;
}

type Stage = "compare" | "trials" | "summary";

/** Builds the schema-valid `Answer` matching `trial.expected` for a rehab button choice. */
export function answerForRehabChoice(trial: Trial, chosen: string): Answer {
  const exp = trial.expected;
  if (exp.choice) return { choice: [chosen] };
  if (exp.qualities) return { qualities: [chosen as ChordQuality] };
  if (exp.degrees) return { degrees: [chosen as Degree] };
  if (exp.rn) return { rn: [chosen] };
  if (exp.text) return { text: [chosen] };
  if (exp.grouping) {
    const nums = chosen
      .split("+")
      .map((n) => Number(n.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);
    if (nums.length > 0) return { grouping: nums };
  }
  return { choice: [chosen] };
}

export function RehabRunner({
  def,
  data,
  level,
  pair,
  sessionId = null,
  warmupItemId = null,
  initialSession = null,
  initialSessionId = null,
  continueLabel = "Done",
  onDone,
  onBack,
}: RehabRunnerProps) {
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

  // Pin the fallback setId once per mount so React Query refetches never regenerate trials mid-session.
  const [fallbackSetId] = useState(() => `rehab:${def.id}:${Date.now()}`);
  const [drillSession, setDrillSession] = useState<DrillSession | null>(initialSession);
  const activeSetId = drillSession?.setId ?? initialSession?.setId ?? fallbackSetId;

  const plan: RehabContrastPlan | null = useMemo(() => {
    if (!runtime) return null;
    return planRehabContrastSet(runtime, {
      setId: activeSetId,
      categories: pair,
      level,
      openCategories,
      profile: data.profile,
    });
  }, [runtime, activeSetId, pair, level, openCategories, data.profile]);

  const trials: Trial[] = useMemo(() => {
    if (!runtime || !plan) return [];
    return generateRehabContrastTrials(runtime, plan, data.profile, openCategories);
  }, [runtime, plan, data.profile, openCategories]);

  const [stage, setStage] = useState<Stage>(() => (plan?.compare ? "compare" : "trials"));
  const [idx, setIdx] = useState(0);
  const [records, setRecords] = useState<{ credit: number; correct: boolean; category: string }[]>([]);
  const [feedback, setFeedback] = useState<{ correct: boolean; expected: string; chosen: string } | null>(
    null,
  );
  const [finishing, setFinishing] = useState(false);
  const [starting, setStarting] = useState(false);
  const [resolvedFromServer, setResolvedFromServer] = useState<boolean | null>(null);
  const trialStartedAt = useRef<number>(Date.now());
  const replayCount = useRef<number>(0);
  const pendingSavesRef = useRef<Promise<unknown>[]>([]);
  const sessionReqRef = useRef<Promise<DrillSession | null> | null>(null);

  const player = useListenSequence([]);

  const ensureSession = useCallback(async (): Promise<DrillSession | null> => {
    if (drillSession) return drillSession;
    if (sessionReqRef.current) return sessionReqRef.current;
    const req = (async () => {
      setStarting(true);
      try {
        if (initialSessionId) {
          const existing = await callApi("drills.get", { params: { id: initialSessionId } });
          setDrillSession(existing.session);
          return existing.session;
        }
        const created = await callApi("drills.start", {
          body: {
            sessionId,
            purpose: "repair",
            familyIds: [def.id],
            warmupItemId,
            rehab: true,
            ...(plan?.pair ? { rehabPair: plan.pair } : {}),
          },
        });
        setDrillSession(created);
        return created;
      } catch {
        toast.info("Could not start the saved contrast session. You can still practise here.");
        return null;
      } finally {
        setStarting(false);
        sessionReqRef.current = null;
      }
    })();
    sessionReqRef.current = req;
    return req;
  }, [drillSession, initialSessionId, sessionId, def.id, warmupItemId, plan?.pair]);

  // Hydrate an existing session or start one automatically when Stage 1 compare is skipped.
  useEffect(() => {
    if (initialSessionId && !drillSession) {
      void ensureSession();
    } else if (stage === "trials" && !drillSession && runtime && plan) {
      void ensureSession();
    }
  }, [initialSessionId, drillSession, stage, runtime, plan, ensureSession]);

  if (!runtime || !plan) {
    return (
      <Card className="p-6" data-testid="rehab-unavailable">
        <p className="text-text-2">Focused contrast is not available for {def.title} right now.</p>
        {onBack && (
          <Button className="mt-4" variant="secondary" onClick={onBack}>
            Back
          </Button>
        )}
      </Card>
    );
  }

  const compare = plan.compare;
  const trial = trials[idx];
  const trialSpec = plan.trials[idx];

  const playClip = (audioPlan: ReturnType<typeof trialAudio>["stimulus"]) => {
    void player.playSequence([{ example: audioPlan, gapSec: 0 }]);
  };

  const playBoth = () => {
    if (!compare) return;
    void player.playSequence([
      { example: compare.a.audioPlan, gapSec: 0.45 },
      { example: compare.b.audioPlan, gapSec: 0 },
    ]);
  };

  const playCurrentTrial = (t: Trial) => {
    const audio = trialAudio(t);
    const clips = [];
    if (audio.cue) clips.push({ example: audio.cue, gapSec: 0.35 });
    clips.push({ example: audio.stimulus, gapSec: 0 });
    void player.playSequence(clips);
  };

  const beginTrials = async () => {
    player.stop();
    await ensureSession();
    setStage("trials");
    setIdx(0);
    trialStartedAt.current = Date.now();
    replayCount.current = 0;
    if (trials[0]) playCurrentTrial(trials[0]);
  };

  const choicesForTrial = (t: Trial | undefined): string[] => {
    if (!t) return [];
    const avail = t.params.availableCategories;
    if (Array.isArray(avail) && avail.length > 0) return avail as string[];
    if (t.params.rehabStage === "binary" && plan.pair) return [...plan.pair];
    return openCategories.length > 0
      ? openCategories
      : (def.levels[Math.max(0, t.level - 1)]?.categories ?? []);
  };

  const chooseAnswer = async (chosen: string) => {
    if (!trial || !trialSpec || feedback) return;
    const rtMs = Math.max(100, Date.now() - trialStartedAt.current);
    const answerPayload = answerForRehabChoice(trial, chosen);
    const graded = gradeTrial(
      runtime,
      trial,
      { answer: answerPayload, rtMs, replays: replayCount.current },
      data.profile,
    );
    const expected = trial.category;
    const correct = graded.credit >= 0.8;
    const confusion: [string, string] | null = !correct ? [expected, chosen] : null;
    setFeedback({ correct, expected, chosen });
    setRecords((prev) => [...prev, { credit: graded.credit, correct, category: expected }]);

    const savePromise = (async () => {
      const active = drillSession ?? (await ensureSession());
      if (!active) return;
      try {
        await callApi("drills.trials", {
          params: { id: active.id },
          body: {
            trials: [
              {
                idx,
                familyId: def.id,
                seed: trial.seed,
                level: trial.level,
                category: trial.category,
                params: trial.params,
                response: { answer: answerPayload, taps: null, sung: null, skipped: false },
                credit: graded.credit,
                correct,
                rtMs,
                replays: replayCount.current,
                confusion,
                centsError: null,
                at: new Date().toISOString(),
              },
            ],
          },
        });
      } catch {
        toast.info("A contrast trial could not be saved. Your score will stay visible here.");
      }
    })();
    pendingSavesRef.current.push(savePromise);
  };

  const advanceTrial = async () => {
    player.stop();
    setFeedback(null);
    if (idx + 1 < trials.length) {
      const nextIdx = idx + 1;
      setIdx(nextIdx);
      trialStartedAt.current = Date.now();
      replayCount.current = 0;
      const nextT = trials[nextIdx];
      if (nextT) playCurrentTrial(nextT);
      return;
    }
    setFinishing(true);
    try {
      await Promise.allSettled(pendingSavesRef.current);
      pendingSavesRef.current = [];
      const active = drillSession ?? (await sessionReqRef.current);
      if (active) {
        const finished = await callApi("drills.finish", { params: { id: active.id } });
        const rev = finished.reviews.find((r) => r.cardId === def.id);
        if (rev?.leechStatus === "resolved") setResolvedFromServer(true);
        else if (rev?.leechStatus === "in_rehab") setResolvedFromServer(false);
      }
    } catch {
      toast.info("Could not finish saving this contrast set right now.");
    } finally {
      setFinishing(false);
      setStage("summary");
    }
  };

  const meanCredit = records.length === 0 ? 0 : records.reduce((s, r) => s + r.credit, 0) / records.length;
  const resolved = resolvedFromServer ?? meanCredit >= 0.8;

  if (stage === "compare" && compare) {
    return (
      <Card className="flex flex-col gap-5 p-6" data-testid="rehab-runner" data-stage="compare">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-text-2">90-second contrast · Stage 1 of 3 · Unscored</p>
            <h2 className="text-h2">{def.title}</h2>
            <p className="mt-1 text-text-2">
              Hear both on {compare.rootLabel}. Notice the single note that separates them.
            </p>
          </div>
          <Chip tone="accent">Same root: {compare.rootLabel}</Chip>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {[compare.a, compare.b].map((side, sideIdx) => (
            <div
              key={side.category}
              className="flex flex-col gap-3 rounded-card border border-border bg-surface-2 p-4"
              data-testid={`rehab-compare-${sideIdx === 0 ? "a" : "b"}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-text">
                  {sideIdx === 0 ? "A" : "B"} ·{" "}
                  {optionLabel(side.category, def.generator, [compare.a.category, compare.b.category])}
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Volume2 className="size-4" aria-hidden />}
                  onClick={() => playClip(side.audioPlan)}
                >
                  Play {sideIdx === 0 ? "A" : "B"}
                </Button>
              </div>
              {side.notes.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {side.notes.map((n, noteIdx) => {
                    const isDiff = side.diffIndices.includes(noteIdx);
                    return (
                      <span
                        key={`${n}-${noteIdx}`}
                        className={clsx(
                          "rounded-control border px-2 py-0.5 text-sm font-medium",
                          isDiff
                            ? "border-accent bg-accent/15 text-text underline decoration-accent decoration-2 underline-offset-2"
                            : "border-border bg-surface text-text-2",
                        )}
                      >
                        {n}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>

        <p
          className="rounded-control border border-border bg-surface-2 px-3 py-2 text-sm text-text-2"
          data-testid="rehab-diff-note"
        >
          {compare.distinguishingNote}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" icon={<Play className="size-4" aria-hidden />} onClick={playBoth}>
            Play both
          </Button>
          <Button
            variant="primary"
            size="lg"
            loading={starting}
            onClick={() => void beginTrials()}
            data-testid="rehab-begin"
          >
            Begin 6-trial contrast
          </Button>
          {onBack && (
            <Button variant="ghost" onClick={onBack}>
              Back
            </Button>
          )}
        </div>
      </Card>
    );
  }

  if (stage === "summary") {
    const pct = Math.round(meanCredit * 100);
    return (
      <Card className="flex flex-col gap-4 p-6" data-testid="rehab-runner" data-stage="summary">
        <div>
          <p className="text-sm text-text-2">90-second contrast complete</p>
          <h2 className="text-h2">
            {resolved ? "Back in regular rotation" : "Good ear work — keep it handy"}
          </h2>
          <p className="mt-1 text-text-2">
            {pct}% across {records.length} trials.{" "}
            {resolved
              ? "This card returns to normal spaced review with a clean Good rating."
              : "No extra lapse was added. You can revisit this short contrast anytime."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="lg"
            onClick={() => onDone({ drillSessionId: drillSession?.id ?? null, meanCredit, resolved })}
            data-testid="rehab-done"
          >
            {continueLabel}
          </Button>
        </div>
      </Card>
    );
  }

  const stageKind = trialSpec?.rehabStage ?? "focused";
  const choices = choicesForTrial(trial);
  const stageLabel =
    stageKind === "binary"
      ? "Stage 2 of 3 · Binary contrast"
      : stageKind === "reentry"
        ? "Stage 3 of 3 · Re-entry with full set"
        : "Focused contrast";

  return (
    <Card className="flex flex-col gap-5 p-6" data-testid="rehab-runner" data-stage={stageKind}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm text-text-2">{stageLabel}</p>
          <h2 className="text-h3">
            Trial {idx + 1} of {trials.length}
          </h2>
        </div>
        <Button
          size="sm"
          variant="secondary"
          icon={<Volume2 className="size-4" aria-hidden />}
          onClick={() => {
            replayCount.current++;
            if (trial) playCurrentTrial(trial);
          }}
        >
          Replay
        </Button>
      </div>
      <Progress
        value={((idx + (feedback ? 1 : 0)) / Math.max(1, trials.length)) * 100}
        label="Contrast progress"
      />
      <div className="grid gap-2 sm:grid-cols-2" data-testid="rehab-choices">
        {choices.map((c) => {
          const isChosen = feedback?.chosen === c;
          const isExpected = feedback?.expected === c;
          return (
            <Button
              key={c}
              size="lg"
              variant={feedback ? (isExpected ? "primary" : isChosen ? "secondary" : "ghost") : "secondary"}
              disabled={feedback !== null}
              onClick={() => void chooseAnswer(c)}
              data-choice={c}
            >
              {optionLabel(c, def.generator, choices)}
            </Button>
          );
        })}
      </div>
      {feedback && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-border bg-surface-2 px-4 py-3">
          <p className="text-sm text-text">
            {feedback.correct
              ? `Matched ${optionLabel(feedback.expected, def.generator, choices)}.`
              : `That was ${optionLabel(feedback.expected, def.generator, choices)}.`}
          </p>
          <Button
            variant="primary"
            size="sm"
            loading={finishing}
            onClick={() => void advanceTrial()}
            data-testid="rehab-next"
          >
            {idx + 1 < trials.length ? "Next trial" : "See summary"}
          </Button>
        </div>
      )}
    </Card>
  );
}
