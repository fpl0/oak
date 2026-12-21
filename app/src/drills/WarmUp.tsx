// <WarmUp>: the session's warm-up block, and the body of /practice/review (contracts §7.4, ux §1.3). It runs
// the planned items in order — an easy win first (the anchor), then the interleaved family sets, composite
// reviews, listen blocks and fact mini-sets. The session host receives a report as each of its sets ends.
// A quarter past the planned time, offer a stopping point
// between sets. Unstarted sets stay due. A set in flight survives a reload at its next trial.
//
//   <WarmUp batch={plan.warmup} sessionId={session.id} index={warmupIndex} />
import type { DueBatch, WarmupItem } from "@oak/api";
import { useEffect, useId, useRef, useState } from "react";
import { reportBlockDone } from "../session/store.ts";
import { Button } from "../ui/kit/Button.tsx";
import { Card, EmptyState, Kbd, Progress } from "../ui/kit/basics.tsx";
import { ErrorState, LoadingState } from "../ui/kit/QueryState.tsx";
import { DrillRunner, type SetResult } from "./DrillRunner.tsx";
import { FactSet } from "./FactSet.tsx";
import { clearWarmupSummary, loadWarmupSummary, markItemDone, saveWarmupSummary } from "./inflight.ts";
import { ListenBlock } from "./ListenBlock.tsx";
import { RehabRunner } from "./RehabRunner.tsx";
import { useAfterSet, useDrillData } from "./use-drill-data.ts";
import { budgetSpent, dayOfItem, itemKey, stepOf, warmupOrder, warmupPosition } from "./warmup-model.ts";

export interface WarmupItemReport {
  item: WarmupItem;
  drillSessionId: string | null;
  meanCredit: number | null;
  skipped: boolean;
}

export type WarmupEnd = "complete" | "deferred";

export interface WarmUpProps {
  /** The planned warm-up: `SessionPlan.warmup`, or `GET /srs/due` on the review page. */
  batch: DueBatch;
  /** The session these sets count for (`currentSessionId()`), or null outside a session. */
  sessionId: string | null;
  lesson?: boolean;
  /** The item to run (the session store's `warmupIndex`). Omit to let the warm-up keep its own place. */
  index?: number;
  /** After each item, including in independent practice. */
  onItemDone?(report: WarmupItemReport, index: number): void;
  /** Independent Practice can resume a fact set after the due list has changed. */
  onFactReview?(item: WarmupItem | null): void;
  /** The block ended, either at the last item or at a stopping point the learner accepted. */
  onDone?(reason: WarmupEnd): void;
  /** The last set's button ("On to the lesson", "Done"). */
  doneLabel?: string;
  /** Shows the "Warm-up · set n of N" header (default true). */
  header?: boolean;
}

export function WarmUp(props: WarmUpProps) {
  const state = useDrillData();
  const afterSet = useAfterSet();
  const [items] = useState(() => warmupOrder(props.batch.items));
  const [own, setOwn] = useState(0);
  const index = props.index ?? own;
  const slot = items[index];
  // An independent Practice review can run with a lesson still open. Only
  // recover a summary for the exact planned item under session control.
  const key =
    props.index !== undefined && props.sessionId && slot
      ? JSON.stringify([props.sessionId, index, slot.id, itemKey(slot)])
      : null;
  const [restored] = useState(() => (key ? { key, summary: loadWarmupSummary(key) } : null));
  const summary = restored?.key === key ? restored?.summary : null;
  const [listened, setListened] = useState<{
    id: string;
    started: boolean;
    sightLines: readonly string[];
  } | null>(null);
  const [status, setStatus] = useState<"running" | "offer" | "extended" | WarmupEnd>("running");
  const fetFirst = useRef<string | null>(null);
  const startedAt = useRef(Date.now());
  const hiddenMs = useRef(0);
  const quietRef = useRef(false);

  // Elapsed time with the tab visible (a hidden tab is not practising).
  useEffect(() => {
    let hiddenAt: number | null = document.hidden ? Date.now() : null;
    const onVis = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt !== null) {
        hiddenMs.current += Date.now() - hiddenAt;
        hiddenAt = null;
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  if (state.status === "loading") return <LoadingState rows={3} label="Loading the warm-up" />;
  if (state.status === "error") return <ErrorState error={state.error} onRetry={state.retry} />;
  const data = state.data;
  quietRef.current = data.profile.quiet;

  const finish = (reason: WarmupEnd) => {
    setStatus(reason);
    props.onDone?.(reason);
  };
  const report = (i: number, r: Omit<WarmupItemReport, "item">) => {
    const item = items[i] as WarmupItem;
    // Only the session host controls the index. Independent review can run with a lesson still open.
    if (props.index !== undefined) {
      reportBlockDone({
        block: "warmup",
        source: "drills",
        warmupItemId: item.id,
        drillSessionId: r.drillSessionId,
        meanCredit: r.meanCredit,
        ...(r.skipped ? { skipped: true } : {}),
      });
    }
    if (!r.skipped) markItemDone(dayOfItem(item.id), itemKey(item));
    props.onItemDone?.({ item, ...r }, i);
  };
  const advance = (i: number, r: Omit<WarmupItemReport, "item">) => {
    report(i, r);
    if (slot?.kind === "fact-set") props.onFactReview?.(null);
    if (key) clearWarmupSummary(key);
    setListened(null);
    const elapsed = (Date.now() - startedAt.current - hiddenMs.current) / 1000;
    const next = i + 1;
    setOwn(next);
    if (next >= items.length) finish("complete");
    else if (status === "running" && budgetSpent(elapsed, props.batch.budgetSec)) setStatus("offer");
  };

  if (items.length === 0)
    return (
      <EmptyState title="Nothing to warm up today">
        Your review is clear. Practise any family for fun from the Practice page.
      </EmptyState>
    );
  if (status === "complete" || status === "deferred" || index >= items.length)
    return (
      <Card className="p-6" data-testid="warmup-done">
        <h2 className="text-h3">{status === "deferred" ? "Finished for now" : "Warm-up done"}</h2>
        <p className="mt-1 text-text-2">
          {status === "deferred"
            ? "Unfinished reviews stay due."
            : "Ears are open. What comes next builds on them."}
        </p>
      </Card>
    );

  const item = items[index] as WarmupItem;
  const step = stepOf(item, data.defs, summary?.quiet ?? data.profile.quiet);
  const { position, total, completed } = warmupPosition(items, index);
  const next = items.slice(index + 1).find((i) => stepOf(i, data.defs, data.profile.quiet).kind !== "skip");
  const continueLabel = !next
    ? (props.doneLabel ?? "Done")
    : next.kind === "listen"
      ? "Continue to listening break"
      : next.kind === "blocked-intro"
        ? "Next set · Listen first"
        : "Next set";
  const skip = () => advance(index, { drillSessionId: null, meanCredit: null, skipped: true });

  // Items this build cannot run (a generator still pending, a family gone from the course) are passed over.
  if (step.kind === "skip") {
    return <AutoSkip key={item.id} onSkip={skip} />;
  }

  // A break can be heard or passed over immediately. Only pause before
  // another set, since a listening break cannot be deferred as a due review.
  if (status === "offer" && step.kind !== "listen") {
    const remaining = items
      .slice(index)
      .filter((i) => stepOf(i, data.defs, data.profile.quiet).kind !== "skip");
    const sets = warmupPosition(remaining, 0).total;
    return (
      <BudgetChoice
        count={sets}
        breaks={remaining.length - sets}
        seconds={remaining.reduce((total, i) => total + i.estSec, 0)}
        nextTitle={step.kind === "set" ? step.title : "Card review"}
        lesson={props.lesson === true}
        onContinue={() => setStatus("extended")}
        // The session host advances the block. No skip reports or done markers for unstarted items.
        onFinish={() => finish("deferred")}
      />
    );
  }

  let sungResolutions = 2;
  if (step.kind === "set") {
    const fet = step.familyIds.some((f) => data.defs.get(f)?.generator === "degree-id");
    if (fet && fetFirst.current === null) fetFirst.current = item.id;
    sungResolutions = fet && fetFirst.current === item.id ? 3 : 2;
  }

  return (
    <div className="flex flex-col gap-4" data-testid="warmup">
      {props.header !== false && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <p className="whitespace-nowrap text-sm text-text-2" data-testid="warmup-position">
              Warm-up · {position === null ? "Listening break" : `${position} of ${total}`}
            </p>
            {total > 0 && (
              <Progress value={completed} max={total} label="Warm-up progress" className="max-w-56" />
            )}
          </div>
          <Button variant="ghost" size="sm" onClick={skip}>
            Skip this one
          </Button>
        </div>
      )}
      {step.kind === "listen" && (
        <ListenBlock
          key={item.id}
          purpose="break"
          data={data}
          familyId={step.familyId as never}
          level={step.level}
          seed={hash(item.id)}
          doneLabel={continueLabel}
          onDone={() => advance(index, { drillSessionId: null, meanCredit: null, skipped: false })}
        />
      )}
      {step.kind === "facts" && (
        <FactSet
          key={`${item.id}:${index}`}
          data={data}
          cardIds={step.cardIds}
          sittingId={item.id}
          onFirst={() => props.onFactReview?.(item)}
          lessonSession={props.lesson ? props.sessionId : null}
          doneLabel={continueLabel}
          onDone={(results) => {
            advance(index, {
              drillSessionId: null,
              meanCredit:
                results.length === 0
                  ? null
                  : results.filter((r) => r.correct && !r.revealed).length / results.length,
              skipped: false,
            });
          }}
        />
      )}
      {step.kind === "rehab" &&
        (() => {
          const rehabDef = data.defs.get(step.familyId);
          return rehabDef ? (
            <RehabRunner
              key={`${item.id}-rehab`}
              def={rehabDef}
              data={data}
              level={step.level}
              pair={step.pair}
              sessionId={props.sessionId}
              warmupItemId={item.id}
              continueLabel={continueLabel}
              onDone={(r) => {
                afterSet();
                advance(index, {
                  drillSessionId: r.drillSessionId,
                  meanCredit: r.meanCredit,
                  skipped: false,
                });
              }}
            />
          ) : null;
        })()}
      {step.kind === "set" && step.listenFirst && !summary && listened?.id !== item.id && (
        <ListenBlock
          key={`${item.id}-listen`}
          purpose="preview"
          data={data}
          familyId={step.familyIds[0] as never}
          level={item.level ?? 1}
          seed={hash(item.id)}
          doneLabel="Start the set"
          onDone={(started, sightLines) => setListened({ id: item.id, started, sightLines })}
        />
      )}
      {step.kind === "set" && (summary || !step.listenFirst || listened?.id === item.id) && (
        <DrillRunner
          key={`${item.id}|${step.familyIds.join(",")}`}
          data={data}
          purpose={step.purpose}
          familyIds={step.familyIds as never}
          title={step.title}
          warmupItemId={item.id}
          sightLines={listened?.id === item.id ? listened.sightLines : []}
          tapStarted={listened?.id === item.id && listened.started}
          inSession={props.index !== undefined}
          {...(summary ? { summary, summaryKey: key } : {})}
          sessionId={props.sessionId}
          easyFirst={index === 0}
          sungResolutions={sungResolutions}
          position={null}
          continueLabel={continueLabel}
          onFinished={(finish) => {
            if (key) {
              const before = step.familyIds.flatMap((id) => data.states.get(id) ?? []);
              saveWarmupSummary(key, { finish, before, quiet: quietRef.current });
            }
            afterSet();
          }}
          onContinue={(r: SetResult) =>
            advance(index, { drillSessionId: r.drillSessionId, meanCredit: r.meanCredit, skipped: false })
          }
        />
      )}
      {step.kind === "set" && (
        <p className="text-sm text-text-3">
          Mixed practice feels harder; that is why it sticks. <Kbd>?</Kbd> lists the keys.
        </p>
      )}
    </div>
  );
}

function BudgetChoice({
  count,
  breaks,
  seconds,
  nextTitle,
  lesson,
  onContinue,
  onFinish,
}: {
  count: number;
  breaks: number;
  seconds: number;
  nextTitle: string;
  lesson: boolean;
  onContinue(): void;
  onFinish(): void;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  const description = useId();
  useEffect(() => title.current?.focus(), []);
  const minutes = Math.round(seconds / 60);
  const estimate =
    seconds < 60 ? "under a minute" : `about ${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  return (
    <Card className="flex flex-col gap-4 p-6" data-testid="warmup-budget">
      <div>
        <h2 className="text-h2" ref={title} tabIndex={-1} aria-describedby={description}>
          {count} {count === 1 ? "set" : "sets"} left in this warm-up
        </h2>
        <div id={description} className="mt-2 flex max-w-[60ch] flex-col gap-2 text-text-2">
          <p>
            You’ve reached the planned time. Next up is <strong>{nextTitle}</strong>.
            {seconds > 0 && ` Allow ${estimate} to finish.`}
            {breaks > 0 && ` That includes ${breaks} listening ${breaks === 1 ? "break" : "breaks"}.`}
          </p>
          <p>
            {lesson && "Finish now to start the lesson. "}Unfinished reviews stay due. In Practice, choose{" "}
            <strong>Start today’s review</strong> to come back to them.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="lg" variant="primary" onClick={onContinue}>
          Keep practising
        </Button>
        <Button size="lg" onClick={onFinish}>
          Finish for now
        </Button>
      </div>
    </Card>
  );
}

/** Passes over an item once, after commit (never during render, so a double render cannot skip twice). */
function AutoSkip({ onSkip }: { onSkip(): void }) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    onSkip();
  });
  return <LoadingState rows={2} />;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
