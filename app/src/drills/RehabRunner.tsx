// 3-stage A/B contrast RehabRunner (Milestone 2.2):
//   Stage 1 (Listen & Compare, unscored): side-by-side A/B audio on the same root/tonic highlighting the
//     distinguishing note/interval.
//   Stage 2 (Binary Discrimination, 4 trials): draws only from [a, b].
//   Stage 3 (Re-entry, 2 trials): restores the full open level pool to confirm transfer.
import type {
  Answer,
  ChordQuality,
  Degree,
  DrillSession,
  DrillTrialRecord,
  FamilyDef,
  LearnerProfile,
  Trial,
} from "@oak/api";
import {
  type DrillFamilyRuntime,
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
import { DrillRunner } from "./DrillRunner.tsx";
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
  if (exp.choice) {
    const val =
      chosen.includes(":") && !String(exp.choice[0] ?? "").includes(":")
        ? chosen.slice(chosen.indexOf(":") + 1)
        : chosen;
    return { choice: [val] };
  }
  if (exp.qualities) return { qualities: [chosen as ChordQuality] };
  if (exp.degrees) {
    const deg = chosen.replace(/^deg\./, "").replace(/^s/, "#") as Degree;
    return { degrees: [deg] };
  }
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

/** Button choices presented for one trial of a button-mode rehab micro-set. */
export function rehabChoicesForTrial(
  def: FamilyDef,
  plan: RehabContrastPlan,
  openCategories: readonly string[],
  t: Trial | undefined,
): string[] {
  if (!t) return [];
  const avail = t.params.availableCategories;
  if (Array.isArray(avail) && avail.length > 0) return avail as string[];
  if (t.params.rehabStage === "binary" && plan.pair) return [...plan.pair];
  return openCategories.length > 0
    ? [...openCategories]
    : (def.levels[Math.max(0, t.level - 1)]?.categories ?? []);
}

/** True only when every generated rehab trial can be answered cleanly with category buttons. */
export function canRunRehabButtons(
  runtime: DrillFamilyRuntime,
  plan: RehabContrastPlan,
  trials: readonly Trial[],
  openCategories: readonly string[],
  profile: LearnerProfile,
): boolean {
  if (trials.length === 0) return false;
  for (const trial of trials) {
    const choices = rehabChoicesForTrial(runtime.def, plan, openCategories, trial);
    if (choices.length < 2) return false;
    let hasPassing = false;
    let hasFailing = false;
    for (const choice of choices) {
      const graded = gradeTrial(
        runtime,
        trial,
        { answer: answerForRehabChoice(trial, choice), rtMs: 500, replays: 0 },
        profile,
      );
      if (graded.credit >= 0.8) hasPassing = true;
      else hasFailing = true;
      if (hasPassing && hasFailing) break;
    }
    if (!hasPassing || !hasFailing) return false;
  }
  return true;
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
  const compareSetId =
    initialSession?.setId ?? (initialSessionId ? `rehab:${initialSessionId}` : fallbackSetId);
  const [trialsSetId, setTrialsSetId] = useState<string | null>(() => initialSession?.setId ?? null);
  const activeSetId = trialsSetId ?? compareSetId;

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

  const canUseButtons = useMemo(() => {
    if (!runtime || !plan) return false;
    return canRunRehabButtons(runtime, plan, trials, openCategories, data.profile);
  }, [runtime, plan, trials, openCategories, data.profile]);

  const [stage, setStage] = useState<Stage>(() => (plan?.compare ? "compare" : "trials"));
  const [idx, setIdx] = useState(0);
  const [records, setRecords] = useState<Pick<DrillTrialRecord, "idx" | "credit">[]>([]);
  const [feedback, setFeedback] = useState<{ correct: boolean; expected: string; chosen: string } | null>(
    null,
  );
  const [finishing, setFinishing] = useState(false);
  const [starting, setStarting] = useState(false);
  const [saveState, setSaveState] = useState<"unsaved" | "saved" | "resolved">("unsaved");
  const trialStartedAt = useRef<number>(Date.now());
  const replayCount = useRef<number>(0);
  const pendingSavesRef = useRef<Promise<void>[]>([]);
  const unconfirmed = useRef(new Set<DrillTrialRecord>());
  const sessionReqRef = useRef<Promise<DrillSession | null> | null>(null);
  const lastPlayedKeyRef = useRef<string | null>(null);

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
          if (!unconfirmed.current.size && (existing.trials.length || existing.session.finishedAt)) {
            // A reload can leave gaps between confirmed answers. Resume just the gaps,
            // or show the saved score without submitting another set.
            setRecords(existing.trials);
            const answered = new Set(existing.trials.map((t) => t.idx));
            let first = 0;
            while (answered.has(first)) first++;
            if (existing.session.finishedAt || first >= existing.session.trialsPlanned) {
              setSaveState(existing.session.finishedAt ? "saved" : "unsaved");
              setStage("summary");
            } else {
              setTrialsSetId(existing.session.setId);
              setIdx(first);
              trialStartedAt.current = Date.now();
              setStage("trials");
            }
          }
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

  const playCurrentTrial = useCallback(
    (t: Trial) => {
      const audio = trialAudio(t);
      const clips = [];
      if (audio.cue) clips.push({ example: audio.cue, gapSec: 0.35 });
      clips.push({ example: audio.stimulus, gapSec: 0 });
      void player.playSequence(clips);
    },
    [player],
  );

  // Hydrate an existing session or start one automatically when Stage 1 compare is skipped.
  useEffect(() => {
    if (!canUseButtons) return;
    if (initialSessionId && !drillSession) {
      void ensureSession().then((active) => {
        if (stage === "trials") setTrialsSetId(active?.setId ?? compareSetId);
      });
    } else if (stage === "trials" && !trialsSetId && runtime && plan) {
      void ensureSession().then((active) => {
        setTrialsSetId(active?.setId ?? compareSetId);
      });
    }
  }, [
    canUseButtons,
    initialSessionId,
    drillSession,
    stage,
    trialsSetId,
    compareSetId,
    runtime,
    plan,
    ensureSession,
  ]);

  // Play each trial once after trialsSetId locks to the server session's setId.
  const currentTrial = trials[idx];
  useEffect(() => {
    if (!canUseButtons || stage !== "trials" || !trialsSetId || !currentTrial) return;
    const playKey = `${trialsSetId}:${idx}`;
    if (lastPlayedKeyRef.current === playKey) return;
    lastPlayedKeyRef.current = playKey;
    playCurrentTrial(currentTrial);
  }, [canUseButtons, stage, trialsSetId, idx, currentTrial, playCurrentTrial]);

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

  if (!canUseButtons) {
    return (
      <DrillRunner
        data={data}
        purpose="repair"
        rehab
        rehabPair={pair}
        familyIds={[def.id]}
        title={def.title}
        sessionId={sessionId}
        warmupItemId={warmupItemId}
        initialSession={initialSession}
        initialSessionId={initialSessionId}
        continueLabel={continueLabel}
        onContinue={(r) =>
          onDone({
            drillSessionId: r.drillSessionId,
            meanCredit: r.meanCredit ?? 0,
            resolved:
              r.finish?.reviews.some((rev) => rev.cardId === def.id && rev.leechStatus === "resolved") ===
              true,
          })
        }
        {...(onBack
          ? {
              extraActions: () => (
                <Button variant="ghost" onClick={onBack}>
                  Back
                </Button>
              ),
            }
          : {})}
      />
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

  const beginTrials = async () => {
    player.stop();
    const active = await ensureSession();
    lastPlayedKeyRef.current = null;
    setTrialsSetId(active?.setId ?? compareSetId);
    setStage("trials");
    setIdx(0);
    trialStartedAt.current = Date.now();
    replayCount.current = 0;
  };

  const choicesForTrial = (t: Trial | undefined): string[] =>
    rehabChoicesForTrial(def, plan, openCategories, t);

  const chooseAnswer = (chosen: string) => {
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
    setRecords((prev) => [...prev, { idx, credit: graded.credit }]);

    const record: DrillTrialRecord = {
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
    };
    unconfirmed.current.add(record);
    const save = async () => {
      const active = drillSession ?? (await ensureSession());
      if (!active) return;
      await callApi("drills.trials", { params: { id: active.id }, body: { trials: [record] } });
      unconfirmed.current.delete(record);
    };
    pendingSavesRef.current.push(
      save().catch(() => {
        // Keep the original answer for a retry, including its response time and replay count.
      }),
    );
  };

  const finish = async (retry: boolean) => {
    setFinishing(true);
    try {
      await Promise.all(pendingSavesRef.current);
      pendingSavesRef.current = [];
      const active = drillSession ?? (retry ? await ensureSession() : await sessionReqRef.current);
      if (!active) return;
      const params = { id: active.id };
      if (unconfirmed.current.size > 0) {
        if (!retry) return;
        // The server keeps the first answer at each index, even if only
        // the reply was lost. Don't close a set with a hole in it.
        await callApi("drills.trials", { params, body: { trials: [...unconfirmed.current] } });
        unconfirmed.current.clear();
      }
      const finished = await callApi("drills.finish", { params });
      const rev = finished.reviews.find((r) => r.cardId === def.id);
      setSaveState(rev?.leechStatus === "resolved" ? "resolved" : "saved");
    } catch {
      setSaveState("unsaved");
    } finally {
      setFinishing(false);
      setStage("summary");
    }
  };

  const nextIdx = trials.findIndex((_, i) => !records.some((r) => r.idx === i));
  const advanceTrial = () => {
    player.stop();
    if (nextIdx === -1) return void finish(false);
    setFeedback(null);
    setIdx(nextIdx);
    trialStartedAt.current = Date.now();
    replayCount.current = 0;
  };

  const meanCredit = records.length === 0 ? 0 : records.reduce((s, r) => s + r.credit, 0) / records.length;
  const resolved = saveState === "resolved";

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
          <h2 className="text-h2" aria-live="polite">
            {resolved
              ? "Back in regular rotation"
              : saveState === "saved"
                ? "Contrast saved"
                : "Save pending"}
          </h2>
          <p className="mt-1 text-text-2">
            {pct}% across {records.length} trials.{" "}
            {resolved
              ? "This card returns to normal spaced review with a clean Good rating."
              : saveState === "saved"
                ? "You can revisit this short contrast anytime."
                : "Oak couldn’t confirm the whole set. Retry before leaving to keep your answers."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {saveState === "unsaved" && (
            <Button variant="primary" size="lg" loading={finishing} onClick={() => void finish(true)}>
              Retry save
            </Button>
          )}
          <Button
            variant={saveState === "unsaved" ? "secondary" : "primary"}
            disabled={finishing}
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
      <Progress value={(records.length / Math.max(1, trials.length)) * 100} label="Contrast progress" />
      <div className="grid gap-2 sm:grid-cols-2" data-testid="rehab-choices">
        {choices.map((c) => {
          const isChosen = feedback?.chosen === c;
          const isExpected = feedback?.expected === c;
          return (
            <Button
              key={c}
              size="lg"
              variant={feedback ? (isExpected ? "primary" : isChosen ? "secondary" : "ghost") : "secondary"}
              disabled={feedback !== null || starting}
              onClick={() => chooseAnswer(c)}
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
            onClick={advanceTrial}
            data-testid="rehab-next"
          >
            {nextIdx === -1 ? "See summary" : "Next trial"}
          </Button>
        </div>
      )}
    </Card>
  );
}
