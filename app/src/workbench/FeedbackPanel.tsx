// FeedbackPanel (ux §3.5–§3.7): renders a GradeResult redacted to the current hint rung (`toIssueView`, the
// one implementation of the redaction matrix): the summary, per-dimension facet chips, issue rows placed
// at bar/beat with their code ranges (click: select the token and the notes), the hint ladder, and the
// A/B "hear the difference" controls once the rung allows them.
import type { Diagnostic, GradeResult, GradeView, HintLadder, HintRung } from "@oak/content-kit";
import { diagnosticMessage, toIssueView } from "@oak/content-kit";
import { useRef } from "react";
import {
  hitDescription,
  rungName,
  spellingCue,
  summaryText,
  unlocks,
  visibleHints,
  whereText,
} from "./feedback.ts";
import type { HighlightBus } from "./highlight-bus.ts";

export interface ABControls {
  /** Which side plays now. */
  active: "A" | "B" | null;
  /** A switch waits for the next downbeat. */
  pendingSide: "A" | "B" | null;
  playA(): void;
  playB(): void;
  stop(): void;
}

export interface FeedbackPanelProps {
  result: GradeResult | null;
  playback?: "ready" | "playing" | "changed" | "played" | "preview";
  rung: HintRung;
  hintPending?: boolean;
  passed?: boolean;
  ladder?: HintLadder | null;
  onRequestHint?: () => void;
  render?: (d: Diagnostic) => string;
  bus: HighlightBus;
  abAudible?: "always" | "fromHint2" | "never";
  ab?: ABControls | null;
  /** An issue row was activated: loop that bar. */
  onIssueBar?: (bar: number) => void;
  /** Names of the A/B sides ("Your sound" / "The sound to match"); default "yours" / "target". */
  abLabels?: { a: string; b: string };
}

/**
 * A grader message with `code` spans: the backticked parts drawn as inline code, never as raw backticks
 * ("`.lpf()`: yours is brighter…").
 */
export function InlineCode({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`)/g).filter((p) => p !== "");
  return (
    <>
      {parts.map((p, i) =>
        p.length > 2 && p.startsWith("`") && p.endsWith("`") ? (
          <code key={i} className="oak-inline-code">
            {p.slice(1, -1)}
          </code>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

const DIM_LABEL: Partial<Record<string, string>> = {
  pitch: "Pitch",
  rhythm: "Rhythm",
  coverage: "Coverage",
  duration: "Length",
  contour: "Contour",
  bass: "Bass",
  root: "Root",
  quality: "Quality",
  rn: "Numeral",
  harmonicRhythm: "Harmonic rhythm",
  rubric: "Rules",
  constraints: "Code",
};

export const messageOf = diagnosticMessage;

/**
 * The redacted view. The step's own sentence comes first (carry f5): the result's own message for the finding, which
 * the grader rendered with the step's `feedbackText`. The catalog's general sentence (`render`, @oak/grader
 * `renderFeedback`) is used only for a finding the result has no message for (it lists the first few).
 */
export function viewOf(
  result: GradeResult,
  rung: HintRung,
  opts: { passed?: boolean; render?: (d: Diagnostic) => string },
): GradeView {
  const custom = opts.render;
  const render = (d: Diagnostic): string => {
    const own = messageOf(result, d);
    if (own) return own;
    if (custom) {
      try {
        const text = custom(d);
        if (text && text !== d.id) return text;
      } catch {
        // fall through to the ID
      }
    }
    return d.id;
  };
  return toIssueView(result, rung, {
    ...(opts.passed === undefined ? {} : { passed: opts.passed }),
    render,
  });
}

export function FeedbackPanel(props: FeedbackPanelProps) {
  const { result, rung, bus } = props;
  if (!result) {
    const free = unlocks(rung, { ...(props.abAudible === undefined ? {} : { abAudible: props.abAudible }) });
    return (
      <section className="oak-feedback" data-testid="feedback-panel" aria-label="Feedback">
        <p className="oak-muted">
          {props.playback === "preview"
            ? "Previewing the first bar in the selected key. Your code stays the same."
            : props.playback === "playing"
              ? "Playing your code."
              : props.playback === "changed"
                ? "An earlier version is playing. Stop and play again to hear your edits."
                : props.playback === "played"
                  ? "You’ve played this version."
                  : "Press Play to hear your code."}
        </p>
        {props.ab && free.ab ? <ABButtons ab={props.ab} labels={props.abLabels ?? null} /> : null}
      </section>
    );
  }
  const view = viewOf(result, rung, {
    ...(props.passed === undefined ? {} : { passed: props.passed }),
    ...(props.render ? { render: props.render } : {}),
  });
  const issues = view.issues.filter((i) => i.id !== "pass.close");
  const can = unlocks(rung, {
    ...(props.abAudible === undefined ? {} : { abAudible: props.abAudible }),
    ...(props.passed === undefined ? {} : { passed: props.passed }),
  });
  const hints = visibleHints(props.ladder, rung);
  const remaining = view.rubric?.flatMap((rule, i) => {
    if (
      issues.some(
        (issue) =>
          issue.where.rule === rule.ruleId && (issue.id === "rubric.met" || issue.id === "rubric.unmet"),
      )
    )
      return [];
    const label = result.rubric?.[i]?.diag?.params.label;
    return [{ ...rule, label: typeof label === "string" ? label : `Check ${i + 1}` }];
  });

  return (
    <section
      className="oak-feedback"
      data-testid="feedback-panel"
      data-status={view.status}
      data-rung={rung}
      aria-label="Feedback"
    >
      <header className="oak-feedback-head">
        {/* No "score n%": the panel sits under a lesson step that already gives the verdict in words, and a bare
            "score 0%" read as a mark against the learner. */}
        <strong data-testid="feedback-summary">
          {(view.status === "fail" ? spellingCue(result.diagnostics) : null) ?? summaryText(view)}
        </strong>
      </header>
      {view.facets.length > 0 ? (
        <ul className="oak-facets" aria-label="Checks">
          {view.facets.map((f) => (
            <li key={f.dim} className={f.score >= 0.999 ? "oak-chip ok" : "oak-chip"} data-dim={f.dim}>
              {f.score >= 0.999 ? "✓" : view.status === "pass" ? "○" : "✗"}{" "}
              {f.dim === "coverage" && issues.some((i) => i.dim === "rhythm")
                ? "Sounds"
                : (DIM_LABEL[f.dim] ?? f.dim)}
              {f.n !== undefined && f.score < 0.999 ? ` ${Math.round(f.score * f.n)}/${f.n}` : ""}
            </li>
          ))}
        </ul>
      ) : null}
      {issues.length > 0 ? (
        <ol className="oak-issues">
          {issues.map((issue, i) => {
            // A finding with no place in the music says only what it is (no "where" in front).
            const where = whereText(issue);
            const { noteIds: notes, code, bar } = issue.where;
            const pointable = !!(notes?.length || code?.length || (bar !== undefined && props.onIssueBar));
            const message = (
              <>
                {where ? <span className="oak-issue-where">{where}</span> : null}
                {issue.what ? (
                  <span className="oak-issue-what">
                    {where ? " · " : null}
                    <InlineCode text={hitDescription(issue.id) ?? issue.what} />
                  </span>
                ) : null}
                {issue.fix ? (
                  <span className="oak-issue-fix">
                    {" "}
                    → <InlineCode text={issue.fix} />
                  </span>
                ) : null}
              </>
            );
            return (
              <li
                key={`${i}-${issue.where.bar ?? "x"}-${issue.where.beat ?? "x"}`}
                data-severity={issue.severity}
              >
                {pointable ? (
                  <button
                    type="button"
                    className="oak-issue-row"
                    data-testid="issue-row"
                    onClick={() => {
                      if (notes?.length || code?.length)
                        bus.select(
                          { ...(notes?.length ? { events: notes } : {}), ...(code?.length ? { code } : {}) },
                          "feedback",
                        );
                      if (bar !== undefined) props.onIssueBar?.(bar);
                    }}
                  >
                    {message}
                  </button>
                ) : (
                  <span className="oak-issue-row" data-testid="issue-row">
                    {message}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      ) : null}
      {remaining && remaining.length > 0 ? (
        <ul className="oak-facets" aria-label="Rules">
          {remaining.map((r) => (
            <li key={r.ruleId} className={r.ok ? "oak-chip ok" : "oak-chip"}>
              {r.ok ? "✓" : "○"} {r.label}
              {r.required ? " (required)" : ""}
            </li>
          ))}
        </ul>
      ) : null}
      {hints.length > 0 ? (
        <ol className="oak-hints" aria-label="Hints">
          {hints.map((h) => (
            <li key={h.rung} data-rung={h.rung}>
              <span className="oak-muted">{rungName(h.rung)}:</span>{" "}
              {h.hint === "auto" ? "The full answer is on the roll and in the code." : h.hint.text}
            </li>
          ))}
        </ol>
      ) : null}
      <footer className="oak-feedback-foot">
        {props.onRequestHint && can.nextLabel && view.status !== "pass" ? (
          <button
            type="button"
            onClick={props.onRequestHint}
            disabled={props.hintPending}
            data-testid="hint-button"
          >
            Hint: {can.nextLabel}
          </button>
        ) : null}
        {props.ab && can.ab ? <ABButtons ab={props.ab} labels={props.abLabels ?? null} /> : null}
        {can.ghosts && view.ghosts.length > 0 ? (
          <span className="oak-muted" data-testid="ghost-note-count">
            {view.ghosts.length} target note{view.ghosts.length === 1 ? "" : "s"} shown dashed on the roll
          </span>
        ) : null}
      </footer>
    </section>
  );
}

export function ABButtons({ ab, labels }: { ab: ABControls; labels: { a: string; b: string } | null }) {
  const a = `A · ${labels?.a ?? "yours"}`;
  const b = `B · ${labels?.b ?? "target"}`;
  const active = useRef<HTMLButtonElement>(null);
  return (
    <span className="oak-ab" data-testid="ab-controls">
      <button
        type="button"
        className="oak-ab-btn"
        aria-pressed={ab.active === "A"}
        ref={ab.active === "A" ? active : null}
        onClick={ab.playA}
        data-testid="ab-a"
      >
        {a}
        {ab.pendingSide === "A" ? " …" : ""}
      </button>
      <button
        type="button"
        className="oak-ab-btn"
        aria-pressed={ab.active === "B"}
        ref={ab.active === "B" ? active : null}
        onClick={ab.playB}
        data-testid="ab-b"
      >
        {b}
        {ab.pendingSide === "B" ? " …" : ""}
      </button>
      {ab.active ? (
        <span className="oak-ab-now" data-testid="ab-now">
          <span className="sr-only" role="status">
            Playing {ab.active === "A" ? a : b}
          </span>
          <button
            className="oak-ab-btn"
            type="button"
            onClick={() => {
              active.current?.focus();
              ab.stop();
            }}
          >
            Stop {ab.active}
            <span className="sr-only">
              {" "}
              · {ab.active === "A" ? (labels?.a ?? "yours") : (labels?.b ?? "target")}
            </span>
          </button>
        </span>
      ) : null}
    </span>
  );
}
