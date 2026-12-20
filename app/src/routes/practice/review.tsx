// Today's review (d22): the warm-up followed by up to 12 extra minutes. Each block is the planner's
// batch, frozen when it starts, run by <WarmUp>. Raw due counts are never shown.
import type { DueBatch } from "@oak/api";
import { REVIEW_DAY_MAX_SEC } from "@oak/srs";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { rememberFactReview, resumeFactReview } from "../../drills/fact-review.ts";
import { doneItems } from "../../drills/inflight.ts";
import { WarmUp, type WarmupEnd } from "../../drills/WarmUp.tsx";
import { dayOfItem, itemKey } from "../../drills/warmup-model.ts";
import { callApi } from "../../lib/api.ts";
import { usePageTitle } from "../../lib/nav.ts";
import { useBootstrap, useDue } from "../../lib/queries.ts";
import { currentSessionId } from "../../session/store.ts";
import { Button, buttonClass } from "../../ui/kit/Button.tsx";
import { Card, EmptyState, Page } from "../../ui/kit/basics.tsx";
import { ErrorState, LoadingState } from "../../ui/kit/QueryState.tsx";
import { useFocusHeaderContent } from "../../ui/shell/focus-header.ts";

export const Route = createFileRoute("/practice/review")({ component: Review });

/** Drops items already finished today (a reload re-plans; the anchor would otherwise come back). */
export function withoutDone(batch: DueBatch): DueBatch {
  const first = batch.items[0];
  if (!first) return batch;
  const done = doneItems(dayOfItem(first.id));
  return { ...batch, items: batch.items.filter((i) => !done.has(itemKey(i))) };
}

function Review() {
  usePageTitle("Today's review");
  useFocusHeaderContent("Today's review");
  const due = useDue();
  const boot = useBootstrap();
  return (
    <Page width="narrow">
      {due.isPending || boot.isPending ? (
        <LoadingState rows={3} label="Planning today's review" />
      ) : due.isError ? (
        <ErrorState error={due.error} onRetry={() => void due.refetch()} />
      ) : boot.isError ? (
        <ErrorState error={boot.error} onRetry={() => void boot.refetch()} />
      ) : (
        <Blocks first={withoutDone(due.data)} day={boot.data?.day ?? ""} />
      )}
    </Page>
  );
}

function Blocks({ first, day }: { first: DueBatch; day: string }) {
  const [blocks, setBlocks] = useState<DueBatch[]>(() => [resumeFactReview(first, day)]);
  const [done, setDone] = useState<WarmupEnd | null>(null);
  const [more, setMore] = useState<"idle" | "loading" | "empty" | "error">("idle");
  const current = blocks[blocks.length - 1] as DueBatch;
  // The server counts completed extras across tabs and reloads. A last block can be
  // shorter than this one, so its availability cannot be inferred from this budget.
  const canMore = done === "complete" && current.moreAvailable && more !== "empty";

  const littleMore = async () => {
    setMore("loading");
    try {
      const next = withoutDone(await callApi("srs.due", { query: { more: "1" } }));
      if (next.items.length === 0) {
        setMore("empty");
        return;
      }
      setBlocks((b) => [...b, next]);
      setDone(null);
      setMore("idle");
    } catch {
      setMore("error");
    }
  };

  // Finishing the last due set refreshes useDue before the learner has seen
  // its result. Only the frozen batch can tell us whether we began empty.
  if (blocks.length === 1 && current.items.length === 0)
    return (
      <EmptyState
        title="No review planned right now"
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Link to="/practice" search={{}} className={buttonClass("primary")}>
              Practise a family
            </Link>
            <Link to="/" className={buttonClass("secondary")}>
              Back to Today
            </Link>
          </div>
        }
      >
        Check back later or pick a drill to practise now.
      </EmptyState>
    );

  if (done)
    return (
      <Card className="flex flex-col gap-4 p-6" data-testid="review-done">
        <div>
          <p className="text-sm text-text-2">Today's review</p>
          <h1 className="text-h2">{done === "deferred" ? "Finished for now" : "Review done"}</h1>
          <p className="mt-1 text-text-2">
            {done === "deferred"
              ? "Unfinished reviews stay due. In Practice, choose Start today’s review when you’re ready."
              : "Stopping here is good practice. Spacing out reviews helps them stick."}
          </p>
          {canMore && (
            <p className="mt-1 text-sm text-text-2">
              You can add up to {REVIEW_DAY_MAX_SEC / 60} minutes of extra review each day.
            </p>
          )}
        </div>
        {more === "empty" && <p role="status">That was everything for today.</p>}
        {more === "error" && <p role="alert">The next block could not be planned. Try again in a moment.</p>}
        <div className="flex flex-wrap gap-2">
          <Link to="/" className={buttonClass("primary", "lg")}>
            Back to Today
          </Link>
          {canMore && (
            <Button size="lg" loading={more === "loading"} onClick={() => void littleMore()}>
              A little more
            </Button>
          )}
          <Link to="/practice" search={{}} className={buttonClass("ghost", "lg")}>
            Practice
          </Link>
        </div>
      </Card>
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-h3">{blocks.length === 1 ? current.label : "A little more"}</h1>
      </div>
      <WarmUp
        key={blocks.length}
        batch={current}
        sessionId={currentSessionId()}
        doneLabel="Finish the review"
        onFactReview={rememberFactReview}
        onDone={setDone}
      />
    </div>
  );
}
