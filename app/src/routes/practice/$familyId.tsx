// One family, free practice (focus mode; contracts §7.4 "Free practice of a card that is not due never changes
// its schedule"): choose a starting level up to the highest open one, then sets that adapt trial by trial
// toward about 85% right (Kaernbach staircase). Only a drill already due can count as a review.
// A set in flight resumes after a reload.
import type { FamilyDef, FamilyId } from "@oak/api";
import { isSkillId, practiceWeight } from "@oak/content-kit";
import { isContextCategory, lessonFocus, type SkillFocus } from "@oak/drills";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Hourglass, Lock, MicOff } from "lucide-react";
import { useId, useState } from "react";
import { DegreeAnchor } from "../../drills/DegreeAnchor.tsx";
import { DrillRunner } from "../../drills/DrillRunner.tsx";
import { type MajorPreview, majorPreview } from "../../drills/degree-anchor.ts";
import { devOpenAll } from "../../drills/dev.ts";
import { IntervalPreview } from "../../drills/IntervalPreview.tsx";
import { inflightKey, loadInflight } from "../../drills/inflight.ts";
import { type IntervalPreviewSetup, intervalPreview } from "../../drills/interval-preview.ts";
import { ListenBlock } from "../../drills/ListenBlock.tsx";
import {
  categoryLabel,
  familyAccuracy,
  familyStatus,
  isResting,
  levelLine,
  nextDueText,
  optionLabel,
  pctText,
  pendingText,
  RESTING_LINE,
  titlesOf,
  unitOf,
  unitPhrase,
} from "../../drills/model.ts";
import { PassiveListen } from "../../drills/PassiveListen.tsx";
import { PASSIVE_GENERATORS } from "../../drills/passive.ts";
import { RehabRunner } from "../../drills/RehabRunner.tsx";
import { SpeedBuilder } from "../../drills/SpeedBuilder.tsx";
import { StepPreview } from "../../drills/StepPreview.tsx";
import { TriadPreview } from "../../drills/TriadPreview.tsx";
import { triadPreview } from "../../drills/triad-preview.ts";
import { type DrillData, useAfterSet, useDrillData } from "../../drills/use-drill-data.ts";
import { quietPracticeOf, TRACK_TITLES, trackOfFamily } from "../../drills/wave7.ts";
import { usePageTitle } from "../../lib/nav.ts";
import { keyScope, useHotkeys } from "../../ui/keys/KeymapProvider.tsx";
import { Button, buttonClass } from "../../ui/kit/Button.tsx";
import { Card, Chip, EmptyState, Kbd, Page } from "../../ui/kit/basics.tsx";
import { Callout, Stepper } from "../../ui/kit/Controls.tsx";
import { ErrorState, LoadingState } from "../../ui/kit/QueryState.tsx";
import { useFocusHeaderContent } from "../../ui/shell/focus-header.ts";

export const Route = createFileRoute("/practice/$familyId")({
  validateSearch: (
    q: Record<string, unknown>,
  ): {
    skill?: string;
    level?: number;
    rehab?: boolean;
    speed?: boolean;
    a?: string;
    b?: string;
    drillId?: string;
  } => {
    const out: {
      skill?: string;
      level?: number;
      rehab?: boolean;
      speed?: boolean;
      a?: string;
      b?: string;
      drillId?: string;
    } = {};
    if (isSkillId(q.skill)) out.skill = q.skill;
    if (typeof q.level === "number" && Number.isSafeInteger(q.level) && q.level > 0) out.level = q.level;
    if (q.rehab === true || q.rehab === "1" || q.rehab === "true") out.rehab = true;
    if (q.speed === true || q.speed === "1" || q.speed === "true") out.speed = true;
    if (typeof q.a === "string" && q.a.length > 0 && q.a.length < 40) out.a = q.a;
    if (typeof q.b === "string" && q.b.length > 0 && q.b.length < 40) out.b = q.b;
    if (typeof q.drillId === "string" && q.drillId.length > 0 && q.drillId.length < 80)
      out.drillId = q.drillId;
    return out;
  },
  component: FamilyPractice,
});

function FamilyPractice() {
  const { familyId } = Route.useParams();
  const { skill, level, rehab, speed, a, b, drillId } = Route.useSearch();
  const state = useDrillData();
  const def = state.status === "ready" ? state.data.defs.get(familyId) : undefined;
  const title = def?.title ?? "Practice";
  usePageTitle(title);
  useFocusHeaderContent(title);

  return (
    <Page width="narrow">
      {state.status === "loading" ? (
        <LoadingState rows={3} label="Loading the family" />
      ) : state.status === "error" ? (
        <ErrorState error={state.error} onRetry={state.retry} />
      ) : !def ? (
        <EmptyState
          title="Unknown drill family"
          action={
            <Link to="/practice" search={{}} className={buttonClass("secondary")}>
              Back to Practice
            </Link>
          }
        >
          There is no family called {familyId}.
        </EmptyState>
      ) : (
        <Family
          key={`${familyId}|${skill ?? ""}|${level ?? ""}|${rehab ? "r" : ""}|${speed ? "s" : ""}|${drillId ?? ""}`}
          def={def}
          data={state.data}
          skillId={skill}
          requestedLevel={level}
          initialMode={rehab ? "rehab" : speed ? "speed" : null}
          initialPair={a && b ? [a, b] : null}
          initialDrillId={drillId ?? null}
        />
      )}
    </Page>
  );
}

function Family({
  def,
  data,
  skillId,
  requestedLevel,
  initialMode,
  initialPair,
  initialDrillId,
}: {
  def: FamilyDef;
  data: DrillData;
  skillId: string | undefined;
  requestedLevel: number | undefined;
  initialMode: "rehab" | "speed" | null;
  initialPair: [string, string] | null;
  initialDrillId: string | null;
}) {
  const st = data.states.get(def.id);
  // Dev only (drills/dev.ts): a browser spec may open a family whose lessons are not authored yet.
  const open = devOpenAll();
  const real = familyStatus(def, st, data.completed);
  const status = open && real === "locked" ? "unlocked" : real;
  const maxLevel = open ? def.levels.length : Math.max(1, Math.min(def.levels.length, st?.maxOpenLevel ?? 1));
  const skill = data.content.skills.nodes.find((s) => s.id === skillId);
  const focus =
    skill?.introducedBy &&
    data.completed.has(skill.introducedBy) &&
    practiceWeight(skill, def) &&
    !(def.mic && data.profile.quiet && skill.kind === "production")
      ? lessonFocus(def, skill.id, (id) => data.completed.has(id), st?.level ?? 1)
      : null;
  const key = inflightKey({
    warmupItemId: null,
    familyIds: [def.id],
    purpose: "practice",
    practiceSkill: focus?.skill ?? null,
  });
  const [resumed] = useState(() => loadInflight(key));
  const target = requestedLevel && requestedLevel <= maxLevel ? requestedLevel : null;
  const [generalLevel, setLevel] = useState(() => target ?? Math.min(maxLevel, st?.level ?? 1));
  const level = focus?.level ?? generalLevel;
  // The running set: its start level and a counter that remounts the runner for "Another set".
  const [listening, setListening] = useState<"regular" | "anchor" | null>(null);
  const [adaptiveMode, setAdaptiveMode] = useState<"rehab" | "speed" | null>(initialMode);
  const [adaptivePair, setAdaptivePair] = useState<[string, string] | null>(initialPair);
  const [listenSeed, setListenSeed] = useState(0);
  const triads = triadPreview(def, level, st, data.completed);
  const shortPreview =
    !!triads ||
    ["rhythm-pulse", "rhythm-echo", "rhythm-read", "pitch-compare", "pitch-steps", "pitch-match"].includes(
      def.generator,
    );
  const [run, setRun] = useState<{ n: number; level: number } | null>(() => {
    if (!resumed) return null;
    const saved = resumed.practiceLevel;
    const level =
      saved && Number.isInteger(saved) && saved > 0 && saved <= maxLevel
        ? saved
        : (resumed.records[0]?.level ?? resumed.session.levels[def.id] ?? 1);
    return { n: 0, level };
  });
  const afterSet = useAfterSet();
  const back = (
    <Link to="/practice" search={{}} className={buttonClass("secondary")}>
      Back to Practice
    </Link>
  );

  if (status === "pending")
    return (
      <EmptyState icon={<Hourglass aria-hidden />} title={def.title} action={back}>
        {pendingText(def, data.completed)}. Its lessons still teach it; the drills come with a later update.
      </EmptyState>
    );
  const track = trackOfFamily(def);
  if (status === "locked")
    return (
      <EmptyState icon={<Lock aria-hidden />} title={def.title} action={back}>
        {track
          ? `Opens with ${titlesOf(data).lessons.has(def.unlock.lesson) ? `the lesson “${titlesOf(data).lessons.get(def.unlock.lesson)}”` : "a later lesson"} in the ${TRACK_TITLES[track]} track, the lesson that introduces it.`
          : `Unlocks in ${unitPhrase(unitOf(def.unlock.lesson), titlesOf(data).units)}, with the lesson that introduces it.`}
      </EmptyState>
    );
  // A sung family with a listening half runs in Quiet mode (its sung trials heard in the head); one only sung waits.
  if (quietPracticeOf(def, data.profile.quiet) === "waits")
    return (
      <EmptyState
        icon={<MicOff aria-hidden />}
        title={def.title}
        action={
          <div className="flex gap-2">
            <Link to="/settings/voice" className={buttonClass("primary")}>
              Voice settings
            </Link>
            {back}
          </div>
        }
      >
        This family is sung, and Quiet mode is on. It waits, with no penalty, until the microphone is back.
      </EmptyState>
    );

  if (skillId && !focus)
    return (
      <EmptyState title={def.title} action={back}>
        This topic isn’t open here. Choose an available drill in Practice.
      </EmptyState>
    );
  const major = majorPreview(def, level, st, data.completed);
  const intervals = intervalPreview(def, level, st);
  if (listening && !run && (shortPreview || (listening === "anchor" && (major?.compare || intervals)))) {
    const finishPreview = (start: boolean) => {
      setListening(null);
      if (start) setRun({ n: 0, level });
    };
    return (
      <div className="flex flex-col items-start gap-4">
        {listening === "anchor" && intervals ? (
          <IntervalPreview
            key={`${level}:${intervals.categories.join("|")}`}
            preview={intervals}
            onDone={finishPreview}
          />
        ) : listening === "anchor" && major ? (
          <DegreeAnchor key={major.categories.join("|")} def={def} preview={major} onDone={finishPreview} />
        ) : def.generator === "pitch-steps" ? (
          <StepPreview descending={def.levels[level - 1]?.descending === true} onDone={finishPreview} />
        ) : triads ? (
          <TriadPreview
            key={`${level}:${triads.pairs.map((p) => p.title).join("|")}`}
            preview={triads}
            onDone={finishPreview}
          />
        ) : (
          <ListenBlock
            data={data}
            familyId={def.id}
            level={level}
            seed={listenSeed}
            doneLabel="Start the set"
            onDone={finishPreview}
          />
        )}
        {back}
      </div>
    );
  }
  if (listening === "regular" && !run && (!major || major.compare))
    return (
      <PassiveListen
        spec={{ family: def.id as FamilyId, level, items: 8, reveal: "with", gapBeats: 2 }}
        data={data}
        majorPreview={major}
        title={`${def.title} · level ${level}`}
        doneLabel="Start the set"
        onDone={() => {
          setListening(null);
          setRun({ n: 0, level });
        }}
      />
    );
  if (adaptiveMode === "rehab") {
    return (
      <RehabRunner
        def={def}
        data={data}
        level={level}
        pair={adaptivePair}
        initialSessionId={initialDrillId}
        onBack={() => setAdaptiveMode(null)}
        onDone={() => {
          afterSet();
          setAdaptiveMode(null);
        }}
      />
    );
  }
  if (adaptiveMode === "speed") {
    return <SpeedBuilder def={def} data={data} level={level} onBack={() => setAdaptiveMode(null)} />;
  }
  if (run) {
    // A Coda suggestion can change the next set, never a set already in progress.
    const pending = resumed && run.n === 0 && target !== run.level ? target : null;
    return (
      <>
        {pending && (
          <p role="status" className="mb-2 text-sm text-text-2" data-testid="ear-practice-resume">
            You’re back in your saved set. You can start at level {pending} next.
          </p>
        )}
        <DrillRunner
          key={run.n}
          data={data}
          purpose="practice"
          tapStarted={run.n === 0 && !resumed}
          familyIds={[def.id as FamilyId]}
          title={focus && skill ? skill.name : def.title}
          practiceLevel={run.level}
          practiceSkill={focus?.skill ?? null}
          continueLabel={pending ? `Start at level ${pending}` : "Another set"}
          onFinished={afterSet}
          onContinue={(r) =>
            setRun((cur) => ({ n: (cur?.n ?? 0) + 1, level: pending ?? r.lastLevel ?? level }))
          }
          extraActions={() =>
            focus ? (
              <Link
                to="/oak"
                search={{ view: "tree", leaf: focus.skill }}
                className={buttonClass("secondary", "lg")}
              >
                Back to the Oak
              </Link>
            ) : (
              back
            )
          }
        />
      </>
    );
  }
  return (
    <Setup
      def={def}
      focus={focus && skill ? { ...focus, name: skill.name } : null}
      data={data}
      level={level}
      maxLevel={maxLevel}
      setLevel={setLevel}
      onStart={() => setRun({ n: 0, level })}
      onSpeedBuilder={
        def.answer === "tap" || def.id.startsWith("fam.rhy.") ? () => setAdaptiveMode("speed") : undefined
      }
      onRehabContrast={(pair) => {
        setAdaptivePair(pair);
        setAdaptiveMode("rehab");
      }}
      major={major}
      intervals={intervals}
      {...(!focus && (major?.compare || intervals) ? { onCompare: () => setListening("anchor") } : {})}
      {...(!focus && (!major || major.compare) && (shortPreview || PASSIVE_GENERATORS.includes(def.generator))
        ? {
            onListen: () => {
              setListenSeed(Date.now() >>> 0);
              setListening("regular");
            },
          }
        : {})}
    />
  );
}

function Setup({
  def,
  focus,
  data,
  level,
  maxLevel,
  setLevel,
  onStart,
  onSpeedBuilder,
  onRehabContrast,
  onListen,
  onCompare,
  major,
  intervals,
}: {
  def: FamilyDef;
  data: DrillData;
  focus: (SkillFocus & { name: string }) | null;
  level: number;
  maxLevel: number;
  setLevel(n: number): void;
  onStart(): void;
  onSpeedBuilder?: (() => void) | undefined;
  onRehabContrast?(pair: [string, string] | null): void;
  /** A guided listening block at this level before the set (no answers), where the family has one. */
  onListen?(): void;
  major: MajorPreview | null;
  intervals: IntervalPreviewSetup | null;
  onCompare?(): void;
}) {
  const st = data.states.get(def.id);
  const card = data.cards.get(def.id);
  const id = useId();
  const { n, acc } = familyAccuracy(st);
  const confusions = Object.entries(st?.confusion ?? {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  // Context categories (sharp keys, flat keys, syllables) open with their lessons but are not things to hear.
  const cats =
    intervals?.available ??
    (major
      ? major.categories.filter((c) => !isContextCategory(c))
      : (def.levels[level - 1]?.categories ?? []).filter(
          (c) =>
            !isContextCategory(c) &&
            (devOpenAll() || def.categories.some((cat) => cat.id === c && data.completed.has(cat.unlockAt))),
        ));
  const sung = def.mic && !(def.id === "fam.jzz.guide" && level === 1);
  const mode = sung
    ? data.profile.quiet
      ? "listening"
      : "sung"
    : def.answer === "tap"
      ? "tapped"
      : def.answer === "text"
        ? "written"
        : def.answer === "code"
          ? "in code"
          : null;
  const resting = isResting(def, st);
  const listenLabel =
    def.id === "fam.chd.quality-triad"
      ? "Compare triads"
      : def.generator === "pitch-steps"
        ? "Compare steps first"
        : "Just listen first";
  useHotkeys([
    {
      id: "practice-start",
      keys: "Enter",
      scope: "answer-pad",
      group: "Drills",
      description: "Start the set",
      when: (k) => !k.onControl && !k.inEditable,
      run: onStart,
    },
    ...(onListen
      ? [
          {
            id: "practice-listen",
            keys: "L",
            scope: "answer-pad" as const,
            group: "Drills",
            description:
              def.generator === "pitch-steps"
                ? "Compare half and whole steps (unscored)"
                : `${listenLabel} (nothing to answer)`,
            when: (k: { inEditable: boolean }) => !k.inEditable,
            run: onListen,
          },
        ]
      : []),
  ]);
  return (
    <div {...keyScope("answer-pad")} className="flex flex-col gap-4">
      <Card className="flex flex-col gap-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-text-2">{focus ? def.title : "Free practice"}</p>
            <h1 className="text-h2">{focus?.name ?? def.title}</h1>
          </div>
          <Chip>
            {def.trialsPerSet} trials{mode ? ` · ${mode}` : ""}
          </Chip>
        </div>
        {focus ? (
          <div className="flex flex-col items-start gap-2">
            <p className="text-text-2">
              Practise this topic at level {focus.level}.
              {focus.contrasts.length > 0 && " It mixes in related questions so you can tell them apart."}
            </p>
            <Link
              to="/practice/$familyId"
              params={{ familyId: def.id }}
              search={{}}
              className="text-sm text-link hover:underline"
            >
              Choose a level for the whole drill
            </Link>
          </div>
        ) : (
          <>
            <p className="text-text-2">
              Each set adapts as you go: right answers nudge it up, misses ease it back, so it stays near 85%
              right.
            </p>
            <div className="flex flex-wrap items-end gap-6">
              <div className="flex flex-col gap-1">
                <span aria-hidden className="text-sm font-medium text-text-2">
                  Start at level
                </span>
                <Stepper
                  id={`${id}-level`}
                  label="Start at level"
                  value={level}
                  min={1}
                  max={maxLevel}
                  onChange={setLevel}
                  format={(v) => `${v} of ${def.levels.length}`}
                  describedBy={`${id}-cats`}
                />
              </div>
              <p id={`${id}-cats`} className="text-sm text-text-2">
                Level {level}: {intervals && `${intervals.direction} · `}
                {cats.map((c) => categoryLabel(c, def.generator)).join(", ")}
                {maxLevel < def.levels.length && (
                  <span className="block text-text-3">Higher levels open with later lessons.</span>
                )}
              </p>
            </div>
          </>
        )}
        {card?.status === "active" && (
          <p className="text-sm text-text-2">
            {card.lastReviewAt && `${nextDueText(card.dueAt, data.reviewTimeZone)} `}
            Once this drill is due, a set can count as its review.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" size="lg" autoFocus onClick={onStart} data-testid="start-set">
            Start the set <Kbd tone="inverse">Enter</Kbd>
          </Button>
          {onCompare && (
            <Button size="lg" onClick={onCompare}>
              {intervals ? "Separate the notes" : "Compare with home"}
            </Button>
          )}
          {onListen && (
            <Button size="lg" onClick={onListen} data-testid="listen-first">
              {listenLabel} <Kbd>L</Kbd>
            </Button>
          )}
          {onSpeedBuilder && (
            <Button size="lg" variant="secondary" onClick={onSpeedBuilder} data-testid="start-speed-builder">
              Slow it down (Speed Builder)
            </Button>
          )}
          {onRehabContrast && confusions.length > 0 && (
            <Button
              size="lg"
              variant="secondary"
              onClick={() => {
                const [exp, got] = confusions[0]![0].split("|");
                onRehabContrast(exp && got ? [exp, got] : null);
              }}
              data-testid="start-rehab-contrast"
            >
              Focused contrast
            </Button>
          )}
          <Link to="/practice" search={{}} className={buttonClass("ghost", "lg")}>
            Back to Practice
          </Link>
        </div>
      </Card>
      {(n > 0 || confusions.length > 0 || resting) && (
        <Card className="p-4">
          <h2 className="mb-1 text-h3">Where you are</h2>
          <p className="text-text-2">
            {levelLine(def, st, titlesOf(data).lessons)}
            {acc !== null && ` · ${pctText(acc)} over ${n} ${n === 1 ? "trial" : "trials"}`}
          </p>
          {resting && (
            <p className="mt-1 text-sm text-text-2" data-testid="family-resting">
              {RESTING_LINE}
            </p>
          )}
          {confusions.length > 0 && (
            <ul className="mt-2 text-sm text-text-2">
              {confusions.map(([pair, count]) => {
                const [expected, got] = pair.split("|");
                return (
                  <li key={pair}>
                    You chose {optionLabel(got ?? "", def.generator, [expected ?? "", got ?? ""])} when it was{" "}
                    {optionLabel(expected ?? "", def.generator, [expected ?? "", got ?? ""])} · {count}×
                    {def.confusionTips?.[pair] ? ` · ${def.confusionTips[pair]}` : ""}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}
      {def.mic && quietPracticeOf(def, data.profile.quiet) === "listening" ? (
        <Callout tone="info" title="Quiet mode is on">
          The sung trials are heard in your head while the chords play, then Space: the microphone stays
          closed and nothing is recorded for them. The listening trials count as usual.
        </Callout>
      ) : def.mic ? (
        <Callout tone="info" title="This one uses the microphone">
          Headphones on. The mic opens only while you sing, and your voice never leaves this computer.
        </Callout>
      ) : null}
    </div>
  );
}
