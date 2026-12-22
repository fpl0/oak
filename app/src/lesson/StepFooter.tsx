// The prompt column's sticky footer (ux §3.1, §3.7, §3.8, contracts §11.8): the hint ladder (4 rungs, the server
// keeps the rung; Reveal after 2 graded attempts, 3 for sing and tap), Ask Claude, "Report a grading problem",
// "Try a new one", Wrap up, and the result row (docs/design/retry.md §2): Check before a result, then "Try again"
// and Continue, through the kit's `useResultActions` (result-row.tsx). Hints are free; the copy never shames.

import type { Exercise, HintLadder, HintRung, StepDef } from "@oak/api";
import { ArrowRight, Lightbulb, MessageCircle } from "lucide-react";
import { createContext, type ReactNode, type Ref, useEffect, useRef, useState } from "react";
import { useTutorName } from "../tutor/context.ts";
import { Button } from "../ui/kit/Button.tsx";
import { Kbd } from "../ui/kit/basics.tsx";
import { InlineMd } from "./frame.tsx";
import { type earProgress, hintText } from "./model.ts";
import { ResultRow } from "./result-row.tsx";

/**
 * Where a Check button says why it is not open yet ("Bar 3 is still empty."): the footer draws the line above its
 * row, so the button itself can sit in the row's primary place (`ResultActions` keeps that pair on one line).
 */
export const CheckReasonContext = createContext<((why: string | null) => void) | null>(null);

/** Draws a Check button's reason line (with `id`, the button's `aria-describedby`) above the row it wraps. */
export function CheckReasonSlot({ id, children }: { id: string; children: ReactNode }) {
  const [reason, setReason] = useState<string | null>(null);
  return (
    <>
      {reason ? (
        <p id={id} className="text-right text-xs text-text-2" data-testid="check-reason">
          {reason}
        </p>
      ) : null}
      <CheckReasonContext value={setReason}>{children}</CheckReasonContext>
    </>
  );
}

const DEFAULT_NOTE = "Pass the check, or show the answer, to go on.";

const RUNG_LABEL: readonly string[] = ["Nudge", "Pointer", "Partial", "Reveal"];

export interface StepFooterProps {
  step: StepDef;
  exercise: Exercise | undefined;
  ladder: HintLadder | null;
  listeningTip?: { text: string; toggle: Ref<HTMLElement> } | null;
  rung: HintRung;
  revealAvailable: boolean;
  attempts: number;
  failed: boolean;
  passed: boolean;
  busy: boolean;
  hintBusy: boolean;
  notice: string | null;
  canContinue: boolean;
  ear?: ReturnType<typeof earProgress>;
  earTiming?: { label: string; halfway: boolean; inSession: boolean } | null;
  continueLabel: string;
  /** The renderer's own buttons (Check): the primary place before a result, hidden while one is shown. */
  actions: ReactNode;
  /** The result on screen (a new value per verdict), or null: Try again shows with a result. */
  resultKey: string | null;
  /** Try again (null where nothing can be tried again: a Make, a step without an exercise). */
  onRetry: (() => void) | null;
  /** Where the focus goes after Try again (the pad, the editor, the take). */
  retryFocus?: () => HTMLElement | null;
  /** Move the focus to the row when a result appears in this visit (not when a step is revisited). */
  focusOnResult: boolean;
  /** The practice or reveal line (lib/retry.ts `retryLine`). */
  line: string | null;
  /** The id the Check button's reason line gets (its `aria-describedby`). */
  reasonId: string;
  onHint(reveal: boolean): void;
  onContinue(): void;
  onAsk(): void;
  onNudge: (() => void) | null;
  onReport: (() => void) | null;
  onNewSeries: (() => void) | null;
  /** The new-series link's words ("Try a new one"; a revealed gate check: "Start a fresh try"). */
  newSeriesLabel?: string;
  /** The line under a held Continue (default: pass the check or show the answer). */
  continueNote?: string;
  onWrapUp: (() => void) | null;
  /** This is the lesson's `wrapAt` step and it is passed: what the learner made already stands on its own. */
  stopPoint?: boolean;
  onDismissNotice(): void;
  tutorAvailable: boolean;
  tutorBusy?: boolean;
}

export function StepFooter(p: StepFooterProps) {
  const tutor = useTutorName();
  const [breakDismissed, setBreakDismissed] = useState(false);
  const texts: { rung: number; text: string }[] = [];
  if (p.ladder)
    for (let r = 1 as HintRung; r <= Math.min(p.rung, 3); r = (r + 1) as HintRung) {
      const t = hintText(p.ladder, r);
      if (t) texts.push({ rung: r, text: t });
    }
  const hints = useRef<HTMLOListElement>(null);
  useEffect(() => {
    // The latest tip used to land below the sticky footer's scroll window.
    if (p.rung && hints.current) hints.current.scrollTop = hints.current.scrollHeight;
  }, [p.rung]);
  const nextLabel = p.rung < 3 ? RUNG_LABEL[p.rung] : null;
  const showNewSeries = Boolean(p.onNewSeries && (!p.ear?.next || !p.resultKey));
  const hasSecondaryUtils = showNewSeries || Boolean(p.onReport) || Boolean(p.onWrapUp);
  const utilLink =
    "inline-flex items-center py-0.5 text-xs font-medium text-link hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50";
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1.5">
      <div className="flex min-h-0 flex-1 flex-col gap-1.5 min-[760px]:overflow-y-auto">
        {p.ear && (
          <p
            role="status"
            className="text-sm text-text-2"
            data-testid="ear-progress"
            data-number={p.ear.number}
            data-total={p.ear.total}
          >
            <strong className="text-text">
              {p.ear.complete
                ? p.ear.number > p.ear.total
                  ? "Extra practice"
                  : "Set complete"
                : `Question ${p.ear.number} of ${p.ear.total}`}
            </strong>
            {p.ear.answered > 0 && ` · ${p.ear.firstCorrect} of ${p.ear.answered} right on the first try`}
            {p.ear.answered > p.ear.total && " across the set and extra practice"}
            {p.earTiming && (
              <span className="block" data-testid="ear-time">
                {p.earTiming.label}
              </span>
            )}
          </p>
        )}
        {p.earTiming?.halfway && p.ear?.next && p.onWrapUp && !p.busy && !p.hintBusy && !breakDismissed && (
          <div
            className="flex items-center justify-between gap-2 rounded-control bg-surface-2 px-3 text-sm"
            data-testid="ear-break"
          >
            <span role="status">
              {p.earTiming.inSession
                ? "Halfway. Use Pause above, then Resume when you’re ready."
                : "Halfway. You can wrap up with a quick sketch and return here later."}
            </span>
            <button
              type="button"
              aria-label="Dismiss break reminder"
              className="size-8 shrink-0 text-text-2 hover:text-text"
              onClick={() => {
                setBreakDismissed(true);
                document.querySelector<HTMLElement>('[data-testid="ear-next"]')?.focus();
              }}
            >
              ×
            </button>
          </div>
        )}
        {p.notice && (
          <p
            role="status"
            className="flex items-start justify-between gap-2 rounded-control bg-surface-2 px-3 py-2 text-sm"
            data-testid="step-notice"
          >
            <span>{p.notice}</span>
            <button
              type="button"
              className="text-text-3 hover:text-text"
              onClick={p.onDismissNotice}
              aria-label="Dismiss"
            >
              ×
            </button>
          </p>
        )}
        {texts.length > 0 && (
          <ol
            className="flex max-h-28 flex-col gap-1 overflow-y-auto text-sm"
            ref={hints}
            aria-live="polite"
            aria-label="Hints so far"
            data-testid="hint-texts"
          >
            {texts.map((t) => (
              <li key={t.rung} data-rung={t.rung}>
                <span className="text-text-3">{RUNG_LABEL[t.rung - 1]}: </span>
                <InlineMd text={t.text} />
              </li>
            ))}
          </ol>
        )}
        {p.stopPoint && p.onWrapUp && (
          <p className="text-sm text-text-2" data-testid="stop-point">
            Ready for a break? Choose Wrap up to save a quick sketch and keep your place.
          </p>
        )}
        {p.failed && p.attempts >= 3 && !p.passed && p.tutorAvailable && (
          <p className="text-sm text-text-2" data-testid="stuck-line">
            Stuck here? Talk it through with {tutor}.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {p.listeningTip && (
            <details key={p.step.id} className="text-sm">
              <summary ref={p.listeningTip.toggle} className="cursor-pointer text-link">
                Listening tip <Kbd>H</Kbd>
              </summary>
              <p className="mt-1 text-text-2">{p.listeningTip.text}</p>
            </details>
          )}
          {p.ladder && !p.passed ? (
            <>
              <span
                className="inline-flex items-center gap-1.5 text-xs text-text-3"
                role="img"
                aria-label={`Hints used: ${p.rung} of 4`}
                title={`Hints used: ${p.rung} of 4`}
                data-testid="hint-dots"
              >
                <span aria-hidden>Hints</span>
                <span aria-hidden className="flex items-center gap-1">
                  {[1, 2, 3, 4].map((r) => (
                    <span
                      key={r}
                      className={`size-2 rounded-full border ${r <= p.rung ? "border-accent-2 bg-accent-2" : "border-text-3"}`}
                    />
                  ))}
                </span>
              </span>
              {nextLabel && (
                <Button
                  size="sm"
                  variant={p.failed ? "secondary" : "ghost"}
                  icon={<Lightbulb aria-hidden className="size-3.5" />}
                  onClick={() => p.onHint(false)}
                  loading={p.hintBusy}
                  disabled={p.busy}
                  data-testid="hint"
                  title="Use a hint whenever you need one. Oak will bring this skill back sooner for practice."
                >
                  Hint: {nextLabel} {p.exercise?.kind !== "keyboard" && <Kbd>H</Kbd>}
                </Button>
              )}
              {p.revealAvailable && p.rung < 4 && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => p.onHint(true)}
                  disabled={p.busy || p.hintBusy}
                  data-testid="reveal-button"
                >
                  Show the answer
                </Button>
              )}
            </>
          ) : null}
          {p.tutorAvailable && p.onNudge && (
            <Button
              size="sm"
              variant="ghost"
              icon={<MessageCircle aria-hidden className="size-3.5" />}
              disabled={p.busy || p.hintBusy || p.tutorBusy}
              onClick={p.onNudge}
              data-testid="ask-nudge"
            >
              {tutor} · {p.rung >= 3 ? "Hint 3 again" : `Hint ${p.rung + 1} of 4`}
            </Button>
          )}
          {p.tutorAvailable && (
            <Button size="sm" variant="ghost" onClick={p.onAsk} data-testid="ask-claude">
              Ask {tutor}
            </Button>
          )}
        </div>
        {hasSecondaryUtils && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5" data-testid="footer-utilities">
            {showNewSeries && p.onNewSeries && (
              <button
                type="button"
                className={utilLink}
                onClick={p.onNewSeries}
                disabled={p.busy || p.hintBusy}
                data-testid={p.ear?.next ? "ear-next" : "new-series"}
              >
                {p.ear?.next ? "Next question" : (p.newSeriesLabel ?? "Try a new one")}
              </button>
            )}
            {p.onReport && (
              <button type="button" className={utilLink} onClick={p.onReport} data-testid="report-problem">
                Report a grading problem
              </button>
            )}
            {p.onWrapUp && (
              <button type="button" className={utilLink} onClick={p.onWrapUp} data-testid="wrap-up">
                Wrap up
              </button>
            )}
          </div>
        )}
      </div>
      <div className="flex shrink-0 flex-col gap-1.5">
        <CheckReasonSlot id={p.reasonId}>
          <StepActions p={p} />
        </CheckReasonSlot>
      </div>
    </div>
  );
}

/**
 * The row (docs/design/retry.md §2.2). Before a result the renderer's Check holds the primary place and an open
 * Continue (an ungraded step, a passed step looked back at, "Skip" on a sung step) waits at the left as a
 * secondary, so one green button shows at a time. With a result: "Try again" and Continue, Continue last and
 * focused when it is open (Enter goes on), Try again focused when it is held or would skip a question.
 */
function StepActions({ p }: { p: StepFooterProps }) {
  const make = p.step.kind === "make";
  const shown = p.resultKey !== null;
  const nextDraw = shown && p.ear?.next ? p.onNewSeries : null;
  const checkHere = !shown && p.actions !== null && p.actions !== undefined && p.actions !== false;
  const continueOpen = p.canContinue && !p.busy;
  // Continue waits at the left while Check is the primary, or when it only skips.
  const continueAside = !make && (checkHere || nextDraw || p.continueLabel === "Skip") && p.canContinue;
  const aside = continueAside ? (
    <Button
      variant="secondary"
      onClick={p.onContinue}
      disabled={!continueOpen}
      data-testid="continue"
      icon={<ArrowRight aria-hidden className="size-4" />}
    >
      {p.continueLabel}
    </Button>
  ) : null;
  return (
    <ResultRow
      testId="step-actions"
      continueTestId={nextDraw ? "ear-next" : "continue"}
      resultKey={p.resultKey}
      onRetry={p.onRetry}
      retryDisabled={p.busy}
      {...(p.retryFocus ? { retryFocus: p.retryFocus } : {})}
      focusOnResult={p.focusOnResult}
      onContinue={nextDraw ?? (make || continueAside ? null : p.onContinue)}
      continueDisabled={nextDraw ? p.busy || p.hintBusy : !continueOpen}
      continueLabel={nextDraw ? "Next question" : p.continueLabel}
      continueKeys="Enter"
      continueNote={
        p.ear?.required ? "Check each question to finish the set." : (p.continueNote ?? DEFAULT_NOTE)
      }
      line={p.line}
      action={checkHere || make ? p.actions : null}
    >
      {aside}
    </ResultRow>
  );
}
