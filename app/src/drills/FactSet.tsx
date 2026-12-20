// A fact mini-set (contracts §7.4: up to 10 due fact cards): each card is answered by typing, or flipped to see
// the answer (a flip counts as revealed: Again). Each card is one `POST /srs/review`, at its FIRST answer; the
// server rates it (wrong → Again; right but slow → Hard; right within fastRtMs → Easy; else Good). After any
// answer "Try again" asks the same card again as practice: the verdict is shown, nothing is posted
// (docs/design/retry.md §3.3; the rule is `factStep` in retry.ts).
import {
  type Answer,
  type FactCardDef,
  type FactDeck,
  OakApiError,
  type QuickRecall,
  type SrsReviewRequest,
  SrsReviewRequestSchema,
} from "@oak/api";
import { gradeFactCard } from "@oak/drills";
import { clsx } from "clsx";
import { useEffect, useId, useRef, useState } from "react";
import { InlineMd } from "../answers/widgets/InlineMd.tsx";
import { callApi } from "../lib/api.ts";
import { idempotencyKey } from "../lib/idempotency.ts";
import { useHotkeys } from "../ui/keys/KeymapProvider.tsx";
import { Button } from "../ui/kit/Button.tsx";
import { Card, Kbd } from "../ui/kit/basics.tsx";
import { ProgressRing } from "../ui/kit/Meters.tsx";
import { ResultActions } from "../ui/kit/ResultActions.tsx";
import { FactMusic } from "./FactMusic.tsx";
import { type FactEvent, type FactFirst, factLine, factResume, factSitting, factStep } from "./retry.ts";
import type { DrillData } from "./use-drill-data.ts";

export interface FactResult {
  cardId: string;
  correct: boolean;
  revealed: boolean;
  rtMs: number;
}

/** The browser's storage, or null where it is blocked (a private window, a preview). */
function browserStorage(practice: boolean): Storage | null {
  try {
    return (practice ? globalThis.sessionStorage : globalThis.localStorage) ?? null;
  } catch {
    return null;
  }
}

export function findFactCard(
  decks: readonly FactDeck[],
  cardId: string,
): { deck: FactDeck; card: FactCardDef } | null {
  for (const deck of decks) {
    const card = deck.cards.find((c) => c.id === cardId);
    if (card) return { deck, card };
  }
  return null;
}

export function answerText(a: Answer): string {
  return (
    a.text ??
    a.choice ??
    (a.number !== undefined ? [String(a.number)] : null) ??
    a.rn ??
    a.degrees ??
    []
  )
    .join(" ")
    .replace(/\b([A-Ga-g]|\d+)b(?=$|\s|[^a-z])/g, "$1♭")
    .replace(/\b([A-G])b(?=(?:m|dim|aug|sus|maj|add|o)(?:$|[\s0-9/♭♯b#]))/g, "$1♭")
    .replace(/(?<![A-Za-z])b(?=\d|(?:I{1,3}|IV|V|VI{1,2}|i{1,3}|iv|v|vi{1,2})(?![a-z]))/g, "♭")
    .replace(/#/g, "♯");
}

export function FactSet({
  data,
  cardIds,
  onDone,
  doneLabel,
  practice = false,
  sittingId = null,
  onFirst,
  lessonSession = null,
  recalls,
}: {
  data: Pick<DrillData, "content">;
  lessonSession?: string | null;
  recalls?: QuickRecall["cards"];
  cardIds: readonly string[];
  onDone(results: FactResult[]): void;
  doneLabel: string;
  /** Voluntary cards outside the warm-up. Never read or post a scheduled review. */
  practice?: boolean;
  /** The sitting these cards belong to (the warm-up item's id): a card is rated once in it, reloads included. */
  sittingId?: string | null;
  onFirst?(): void;
}) {
  const cards = cardIds
    .map((id) => findFactCard(data.content.decks, id))
    .filter((c): c is { deck: FactDeck; card: FactCardDef } => c !== null);
  const [sitting] = useState(() => factSitting(sittingId, browserStorage(practice)));
  const resume = () =>
    factResume(
      sitting,
      cards.map(({ card }) => card.id),
    );
  const [progress, setProgress] = useState(resume);
  const { index, results, unconfirmed } = progress;
  const [typed, setTyped] = useState("");
  const [fact, setFact] = useState(progress.fact);
  const state = fact.phase;
  const [saving, setSaving] = useState(false);
  const shownAt = useRef(performance.now());
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const cur = cards[index];

  // The answer field has the focus while asking; once answered, the result row moves it (to Next card).
  useEffect(() => {
    if (state === "asking") input.current?.focus();
  }, [state]);

  useHotkeys([
    {
      id: "fact-summary-done",
      keys: "Enter",
      scope: "global",
      group: "Drills",
      description: doneLabel,
      when: (k) => cards.length > 0 && index >= cards.length && !k.onControl,
      run: () => onDone(results),
    },
  ]);

  if (cards.length === 0)
    return (
      <Card className="p-6">
        <p className="text-text-2">These fact cards are not in this version of the course any more.</p>
        <Button className="mt-3" variant="primary" onClick={() => onDone([])}>
          {doneLabel}
        </Button>
      </Card>
    );
  if (index >= cards.length) {
    const right = results.filter((r) => r.correct && !r.revealed).length;
    return (
      <Card className="flex flex-col gap-4 p-6" data-testid="fact-summary">
        <div className="flex items-center gap-4">
          <ProgressRing
            value={right}
            max={results.length}
            size={72}
            label={`${right} of ${results.length} right`}
          >
            <span className="font-semibold tabular-nums">
              {right}/{results.length}
            </span>
          </ProgressRing>
          <div>
            <p className="text-sm text-text-2">
              {practice ? "Card practice" : recalls ? "Quick recall" : "Facts done"}
            </p>
            <h2 className="text-h3">
              {practice || recalls || unconfirmed > 0
                ? `${right} of ${results.length} from memory on the first try`
                : right === results.length
                  ? "All of them, from memory."
                  : "Cards you missed or flipped come back sooner."}
            </h2>
            {unconfirmed > 0 && (
              <p className="text-sm text-issue">
                Oak could not confirm {unconfirmed === 1 ? "one answer" : `${unconfirmed} answers`}.
              </p>
            )}
          </div>
        </div>
        <Button variant="primary" size="lg" className="self-start" autoFocus onClick={() => onDone(results)}>
          {doneLabel} <Kbd tone="inverse">Enter</Kbd>
        </Button>
      </Card>
    );
  }
  const { deck, card } = cur as { deck: FactDeck; card: FactCardDef };

  const recallOf = recalls?.find((c) => c.cardId === card.id)?.reviewId;
  const error = (() => {
    if (saving || practice || state === "asking") return null;
    const first = sitting.first(card.id);
    if (!first?.pending && !first?.closed) return null;
    const parsed = SrsReviewRequestSchema.safeParse(first.pending);
    const body = parsed.success ? parsed.data : null;
    const retryable =
      !first.closed &&
      body?.idempotencyKey &&
      body.cardId === card.id &&
      body.drillSessionId === null &&
      (body.factSession?.id ?? null) === lessonSession &&
      body.factSession?.recallOf === recallOf &&
      body.outcome.revealed === first.revealed &&
      body.outcome.meanCredit === (first.correct ? 1 : 0);
    return {
      message: retryable
        ? `${fact.tries ? "This try is practice. " : ""}Oak couldn’t confirm your first answer. Retry save to check it.`
        : "This review has closed or the card was already answered.",
      body: retryable ? body : null,
    };
  })();

  /**
   * Applies an event; the card's first answer in the sitting is its one review (posted), every later one is
   * practice. A card answered before a reload (or in another tab) keeps that first answer in the summary.
   */
  const apply = (e: FactEvent) => {
    const r = factStep(fact, e);
    setFact(r.state);
    // A second tab may have answered since this card opened.
    const original = sitting.first(card.id);
    const position = { phase: r.state.phase, tries: r.state.tries };
    if (original) {
      if (original.position !== "done") sitting.record(card.id, { ...original, position });
    } else if (r.post) {
      onFirst?.();
      const rtMs = Math.round(performance.now() - shownAt.current);
      const attempt = { ...r.post, rtMs, position };
      if (practice) sitting.record(card.id, attempt);
      else void save(requestFor(attempt.correct, attempt.revealed, rtMs), attempt);
    }
  };
  const save = async (body: SrsReviewRequest, saved: FactFirst | null = sitting.first(body.cardId)) => {
    if (!saved) return;
    setSaving(true);
    // Persist before the request can race a navigation. Only an acknowledged
    // save clears the recovery details. No typed text goes into storage.
    sitting.record(body.cardId, { ...saved, pending: body });
    const confirm = (closed: boolean) => {
      const current = sitting.first(body.cardId);
      if (!current || current.pending?.idempotencyKey !== body.idempotencyKey) return;
      const { pending: _pending, ...rest } = current;
      sitting.record(body.cardId, closed ? { ...rest, closed: true } : rest);
    };
    try {
      await callApi("srs.review", { body });
      confirm(false);
    } catch (e) {
      // Retrying a lost reply uses precisely the same key *and* elapsed time, so it
      // cannot schedule the card twice even if the request reached the server.
      if (e instanceof OakApiError && e.status === 409) confirm(true);
    } finally {
      setSaving(false);
    }
  };
  const requestFor = (correct: boolean, revealed: boolean, rtMs: number): SrsReviewRequest => ({
    idempotencyKey: idempotencyKey(),
    cardId: card.id,
    drillSessionId: null,
    ...(lessonSession
      ? { factSession: { id: lessonSession, ...(recallOf !== undefined ? { recallOf } : {}) } }
      : {}),
    outcome: {
      meanCredit: correct && !revealed ? 1 : 0,
      medianRtMs: rtMs,
      extraReplays: 0,
      hintRung: 0,
      revealed,
      playedLevel: null,
      meanAbsCents: null,
    },
  });
  const check = () => {
    if (!typed.trim()) return;
    const r = gradeFactCard(card, { text: [typed.trim()] }, performance.now() - shownAt.current);
    apply({ type: "answer", correct: r.correct });
  };
  const flip = () => apply({ type: "flip" });
  const retry = () => {
    apply({ type: "retry" });
    setTyped("");
    shownAt.current = performance.now();
  };
  const advance = () => {
    if (saving) return;
    const original = sitting.first(card.id);
    if (original) sitting.record(card.id, { ...original, position: "done" });
    const next = resume();
    setProgress(next);
    setTyped("");
    setFact(next.fact);
    shownAt.current = performance.now();
  };

  return (
    <Card className="flex flex-col gap-4 p-6" data-testid="fact-card">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-text-2">
          {deck.title} · card {index + 1} of {cards.length}
        </p>
      </div>
      <div className="flex min-h-28 flex-col items-center justify-center gap-2 text-center">
        {card.prompt.text && (
          <p className="text-h3">
            <InlineMd text={card.prompt.text} />
          </p>
        )}
        {(card.prompt.staff || card.example) && (
          <FactMusic key={card.id} card={card} showAnswer={state !== "asking"} />
        )}
      </div>
      {state === "asking" && fact.tries > 0 && !practice && (
        <p className="text-sm text-text-2">Practice try. Your first answer stays the same.</p>
      )}
      {state === "asking" ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            check();
          }}
        >
          <label htmlFor={id} className="flex flex-col gap-1 text-sm text-text-2">
            Your answer
            <input
              ref={input}
              data-autofocus
              id={id}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              className="h-10 w-56 rounded-control border border-border bg-surface px-3 text-base text-text"
            />
          </label>
          <Button type="submit" variant="primary" disabled={!typed.trim()}>
            Check <Kbd tone="inverse">Enter</Kbd>
          </Button>
          <Button type="button" variant="ghost" onClick={flip} data-testid="fact-flip">
            Flip the card
          </Button>
        </form>
      ) : null}
      {/* One live region for the card, on the page before its verdict and filled by it (docs/design/retry.md
          §2.3): a region added together with its content is not announced before the focus reaches Next card. */}
      <div className={state === "asking" ? "sr-only" : "flex flex-col gap-3"}>
        <div
          role="status"
          data-testid="fact-verdict"
          data-state={state}
          className={
            state === "asking"
              ? undefined
              : clsx(
                  "flex flex-col gap-1 rounded-control border px-4 py-3",
                  state === "right"
                    ? "border-accent/40 bg-lane-in"
                    : state === "wrong"
                      ? "border-issue/40 bg-surface-2"
                      : "border-border bg-surface-2",
                )
          }
        >
          {state !== "asking" && (
            <>
              <p className="font-medium">
                {state === "right" ? (
                  `That's it: ${answerText(card.answer)}.`
                ) : state === "wrong" ? (
                  <>
                    <span className="text-issue">Not quite.</span>{" "}
                    {`It is ${answerText(card.answer)}.${practice ? "" : " It comes back soon."}`}
                  </>
                ) : (
                  `Answer: ${answerText(card.answer)}.${practice ? "" : " It comes back soon."}`
                )}
              </p>
              {state === "wrong" && typed.trim() && (
                <p className="text-sm text-text-2" data-testid="fact-student-answer">
                  You answered: <span className="font-medium text-text">{typed.trim()}</span>
                </p>
              )}
            </>
          )}
        </div>
        {error && state !== "asking" && (
          <div role="alert" className="text-sm text-issue">
            {error.message}
            {error.body && (
              <Button
                size="sm"
                className="ml-1"
                onClick={() => {
                  if (error.body) void save(error.body);
                }}
              >
                Retry save
              </Button>
            )}
          </div>
        )}
      </div>
      {/* Mounted for the whole card (not with the verdict), so the row sees each new result arrive and moves the
          focus to Next card; while asking it is empty. */}
      <ResultActions
        resultKey={state === "asking" || saving ? null : `${index}:${fact.tries}`}
        onRetry={state === "asking" ? null : retry}
        retryFocus={() => input.current}
        onContinue={state === "asking" ? null : advance}
        continueDisabled={saving}
        retryDisabled={saving}
        continueLabel={saving ? "Saving…" : index + 1 < cards.length ? "Next card" : "Finish"}
        continueKeys="Enter"
        line={practice || error || saving ? null : factLine(fact)}
      />
    </Card>
  );
}
