// The check flow every renderer shares (lesson and checkpoint): grade in the browser through the host, report
// with `onCheck`, the Check button (Mod+Shift+Enter; "Save answer" in a checkpoint) and the step's own feedback
// line, redacted to the rung. A by-ear step adds where its first difference is.

import type { AttemptResponse } from "@oak/api";
import { CheckCircle2, CircleAlert, RotateCcw } from "lucide-react";
import { use, useEffect, useLayoutEffect, useRef, useState } from "react";
import { takeProblem } from "../answers/sing.ts";
import type { AnswerFeedback } from "../answers/types.ts";
import { IS_MAC } from "../ui/keys/KeymapProvider.tsx";
import { Button } from "../ui/kit/Button.tsx";
import { Kbd } from "../ui/kit/basics.tsx";
import { issueLines, shapeOf, summaryOf, viewFor } from "./feedback.ts";
import { InlineMd, useStepHost } from "./frame.tsx";
import type { InputRuntime } from "./inputs.tsx";
import { extraReplays } from "./replays.ts";
import { firstWrongBar, isByEar } from "./rules.ts";
import { CheckReasonContext } from "./StepFooter.tsx";
import type { ExerciseRendererProps } from "./types.ts";

export const CHECK_KEYS = IS_MAC ? "⌘⇧↵" : "Ctrl+Shift+Enter";

/** In a checkpoint the widgets show no verdict, only that a check runs. */
export function quietIn(mode: "lesson" | "checkpoint", checking: boolean): AnswerFeedback | null {
  if (mode !== "checkpoint") return null;
  return checking ? { state: "pending" } : { state: "idle" };
}

/**
 * The check flow every renderer shares: grade in the browser, then report to the host. While a verdict is on
 * screen the answer is locked and a Check waits for "Try again" (docs/design/retry.md §2.5), except where the
 * learner fixes the answer in a code editor (`whileLocked`: Run and Mod+Shift+Enter check again from there).
 */
export function useCheck(
  props: ExerciseRendererProps,
  build: () => AttemptResponse | null,
  rt: InputRuntime | InputRuntime[],
  opts: { whileLocked?: boolean } = {},
) {
  const h = useStepHost();
  const memory = h.reviewInputs;
  const key = `${h.step.id}:${h.seriesNo}`;
  // Looking back cannot refresh the included plays. Restore the counts before the
  // stimulus reads its runtime, leaving playback handles and recording clocks behind.
  useLayoutEffect(() => {
    if (!memory) return;
    const items = Array.isArray(rt) ? rt : [rt];
    const counts = memory.plays.get(key);
    if (counts)
      items.forEach((item, i) => {
        item.plays = counts[i] ?? 0;
      });
    return () => {
      memory.plays.set(
        key,
        items.map((item) => item.plays),
      );
    };
  }, [memory, key, rt]);
  const [checkedCode, setCheckedCode] = useState<string | null>(() => memory?.checkedCode.get(key) ?? null);
  const run = async () => {
    if (h.checking || (h.locked && opts.whileLocked !== true)) return;
    const response = build();
    if (!response) return;
    const result = await h.grade(response);
    if (!result) return;
    if ("code" in response) {
      setCheckedCode(response.code);
      memory?.checkedCode.set(key, response.code);
    }
    props.onCheck({ response, result, extraReplays: extraReplays(props.exercise, rt) });
  };
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => {
    h.setCheck(() => void latest.current());
    return () => h.setCheck(null);
  }, [h.setCheck]);
  return { check: run, checkedCode };
}

export function CheckButton({
  onClick,
  disabled,
  label: wanted = "Check",
  reason = null,
}: {
  onClick(): void;
  disabled: boolean;
  label?: string;
  /** Why the button is not open yet ("Bar 3 is still empty."): shown above it and read with it (d4). */
  reason?: string | null;
}) {
  const h = useStepHost();
  const label = h.mode === "checkpoint" ? "Save answer" : wanted;
  const off = disabled || h.locked;
  const why = off && !h.locked && !h.checking ? reason : null;
  const whyId = checkReasonId(h.mode, h.step.id);
  // The footer draws the reason above its row (the button sits in the row's primary place); a host without one
  // (none today) gets it beside the button.
  const toFooter = use(CheckReasonContext);
  useLayoutEffect(() => {
    toFooter?.(why);
    return () => toFooter?.(null);
  }, [toFooter, why]);
  return (
    <>
      {why && !toFooter ? (
        <p id={whyId} className="basis-full text-right text-sm text-text-2" data-testid="check-reason">
          {why}
        </p>
      ) : null}
      <Button
        variant="primary"
        onClick={onClick}
        disabled={off}
        loading={h.checking}
        data-testid="check"
        title={why ?? `${label} (${CHECK_KEYS})`}
        {...(why ? { "aria-describedby": whyId } : {})}
      >
        {label} <Kbd tone="inverse">{CHECK_KEYS}</Kbd>
      </Button>
    </>
  );
}

/** The id of a step's "why Check is not open" line (the footer draws it). */
export function checkReasonId(mode: string, stepId: string): string {
  return `${mode}-${stepId}-check-why`;
}

/** The step's own feedback line(s), redacted to the rung; announced politely. */
export function StepFeedback({ detail }: { detail: boolean }) {
  const h = useStepHost();
  const r = h.result;
  // A new verdict is brought on screen: a tall step (a sung take's lane, a staff) left it below the fold of the
  // step column, so Check looked as if it did nothing. Instant, never smooth (reduced motion).
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    // The comparison controls and result footer appear when saving finishes.
    // Measure after both are present, including when a shorter hint row wraps.
    if (!r || h.checking) return;
    const id = requestAnimationFrame(() =>
      box.current?.scrollIntoView({ block: "nearest", behavior: "instant" }),
    );
    return () => cancelAnimationFrame(id);
  }, [r, h.checking]);
  // A checkpoint shows no verdict per item (contracts §7.6): the result screen does.
  if (h.mode === "checkpoint")
    return (
      <p
        aria-live="polite"
        className="text-sm text-text-2"
        data-testid="step-feedback"
        data-status={r ? "saved" : "open"}
      >
        {r ? "Answer saved." : ""}
      </p>
    );
  // The same live region before and with the verdict (one element, filled by it): a region added together with
  // its content is not announced by screen readers, so the verdict would go unheard before the focus moves on.
  if (!r) return <section ref={box} aria-live="polite" aria-label="Check result" className="sr-only" />;
  const view = viewFor(r, h.rung, r.status === "pass", h.render);
  // A take Oak could not hear (no voice, bleed, no taps) is said once by the summary; its diagnostic as a
  // "Somewhere in the piece: …" line would only repeat it in grader words.
  const unheard = r.status === "error" && r.diagnostics.some((d) => /^(sing|tap)\./.test(d.id as string));
  const shape = shapeOf(h.exercise);
  // What the pitch tracker made of a sung take it could not grade cleanly (no voice, noise, blips, clipping).
  const take = takeProblem(r.diagnostics as { id: string; params?: Record<string, unknown> }[]);
  const summary = r.status === "ungraded" ? "Noted." : summaryOf(view, r, shape);
  // A line the summary already says (a locked tool leads the verdict) is not said twice.
  const lines =
    (detail || r.status === "error") && !unheard
      ? issueLines(view, shape).filter((l) => !(l.what === summary && !l.fix))
      : [];
  // A single repeated pattern can yield dozens of diagnostics. Keep the rest accessible.
  const visible = (shape.kind === "tapped" || shape.kind === "code") && lines.length > 5 ? 3 : lines.length;
  const list = (items: typeof lines) => (
    <ul className="mt-1 flex flex-col gap-1 text-sm">
      {items.map((l) => (
        <li key={l.key} data-testid="feedback-line">
          {l.where && <span className="text-text-2">{l.where}</span>}
          {l.what && (
            <span>
              {l.where ? ": " : ""}
              <InlineMd text={l.what} />
            </span>
          )}
          {l.fix && (
            <span className="text-accent">
              {l.where || l.what ? " → " : ""}
              <InlineMd text={l.fix} />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
  const firstBar = isByEar(h.exercise) ? firstWrongBar(r) : null;
  const pass = r.status === "pass";
  const Icon = pass ? CheckCircle2 : r.status === "error" ? CircleAlert : RotateCcw;
  const tone = pass ? "border-accent/30 bg-lane-in" : "border-issue/30 bg-issue/5";
  return (
    <section
      ref={box}
      aria-live="polite"
      aria-label="Check result"
      className={`scroll-mb-3 rounded-card border px-3 py-2.5 ${tone}`}
      data-testid="step-feedback"
      data-status={r.status}
      data-take={take?.kind}
    >
      <p className="flex items-start gap-2 font-medium" data-testid="step-feedback-summary">
        <Icon aria-hidden className={`mt-1 size-4 shrink-0 ${pass ? "text-accent" : "text-issue"}`} />
        <span>
          <InlineMd text={summary} />
        </span>
      </p>
      {firstBar !== null && (
        <p className="mt-1 text-sm" data-testid="first-wrong-bar" data-bar={firstBar}>
          The first difference is in {firstBar === 0 ? "the pickup" : `bar ${firstBar}`}. Listen there again.
        </p>
      )}
      {lines.length > 0 && list(lines.slice(0, visible))}
      {lines.length > visible && (
        <details key={r.attemptNo} className="mt-2 text-sm">
          <summary className="cursor-pointer text-link">
            Review the other {lines.length - visible} differences
          </summary>
          {list(lines.slice(visible))}
        </details>
      )}
    </section>
  );
}
