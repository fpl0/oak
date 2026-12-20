// The tutor panel's content (ux §6.1–§6.3, contracts §10): status and thread, the context chips that show exactly
// what the next turn carries, the merged timeline with live turns, the quick actions (the hint ladder, Explain my
// mistake, a listening note, a capstone or transcription review), suggested prompts and the composer. It runs the asks other
// surfaces queue (context.ts) one at a time, and is never a dead panel: when the tutor is off, closed for a
// checkpoint or a drill trial, or the server is down, it says why and what to do.
import type { SubjectRef, ThreadKind, TutorNote } from "@oak/api";
import { Link } from "@tanstack/react-router";
import { clsx } from "clsx";
import { Clock, Lightbulb, Lock, MessageSquareText, Send, Square, Stethoscope, X } from "lucide-react";
import { Activity, type ReactNode, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { useHealth, useTutorRetractNote, useTutorStatus, useTutorTimeline } from "../lib/queries.ts";
import { useShell } from "../lib/shell-store.ts";
import { useLaterCreate, useLaterOpen } from "../session/today/later-queries.ts";
import { useHotkeys } from "../ui/keys/KeymapProvider.tsx";
import { Button } from "../ui/kit/Button.tsx";
import { Skeleton } from "../ui/kit/basics.tsx";
import { Callout } from "../ui/kit/Controls.tsx";
import { SERVER_DOWN } from "../ui/kit/QueryState.tsx";
import { toast } from "../ui/kit/Toast.tsx";
import { useRecheckTutor } from "./BackendField.tsx";
import {
  askChat,
  askExplain,
  askHint,
  askReview,
  askTranscriptionReview,
  type ContextChip,
  chipRemovable,
  chipsOf,
  dismissNotice,
  replyNotice,
  sameThread,
  type TutorSubject,
  toggleChip,
  useExcluded,
  useReviewBlock,
  useReviewRequest,
  useTutorContext,
  useTutorName,
} from "./context.ts";
import { draftKey, useTutorDraft } from "./drafts.ts";
import { EarPractice } from "./EarPractice.tsx";
import { shownSubject, usePanelView, useShownSubject, useTokenContext } from "./hooks.ts";
import { LaterOfferContext, Markdown } from "./Markdown.tsx";
import { parseMarkdown, plainText } from "./markdown.ts";
import type { TokenContext } from "./music-tokens.ts";
import { tutorName } from "./providers.ts";
import { suggestedPrompts } from "./questions.ts";
import { ReviewPrivacy } from "./ReviewPrivacy.tsx";
import { migrateDone } from "./review-done.ts";
import { REVIEW_WAIT_MS, reviewPending, unansweredReviewAt } from "./review-request.ts";
import {
  DayDivider,
  dayLabel,
  HistoryEntry,
  LiveTurnView,
  learnerDay,
  settledReviewEntryId,
} from "./Timeline.tsx";
import { reasonText } from "./TutorSettings.tsx";
import { settleThread, stopTurn, streamingTurn, turnsOf, useTurns } from "./turns.ts";

// --- the Later offer (Oak 2.0 W1, PLAN S7) ---------------------------------------------------------------

/** The thread kinds where the tutor's `[[later]]` becomes "Park it for later" (contracts §10.7). */
const LATER_KINDS: ReadonlySet<ThreadKind> = new Set<ThreadKind>(["chat", "hint", "explain"]);
/** The longest Later item (`LaterCreateSchema`). */
const LATER_MAX = 500;

/** The learner's question as a Later item: one line, trimmed, at most 500 characters. */
export function laterTextOf(question: string): string {
  return question.replace(/\s+/g, " ").trim().slice(0, LATER_MAX);
}

/** "Park it for later": puts the question the reply answers on Today's Later list, once. */
function ParkForLater({ question }: { question: string }) {
  const text = laterTextOf(question);
  const create = useLaterCreate();
  const open = useLaterOpen();
  const parked = create.isSuccess || (open.data?.items ?? []).some((i) => i.text === text);
  if (text === "") return null;
  if (parked)
    return (
      <span
        className="ml-1 inline-flex items-center gap-1 text-sm text-text-2"
        data-testid="later-parked"
        role="status"
      >
        <Clock aria-hidden className="size-3.5" /> On your Later list
      </span>
    );
  return (
    <Button
      variant="secondary"
      size="sm"
      className="ml-1"
      loading={create.isPending}
      onClick={() =>
        create.mutate(
          { body: { text, source: "tutor" } },
          { onError: () => toast.error("That could not be parked. Try again.") },
        )
      }
      data-testid="park-later"
    >
      <Clock aria-hidden className="size-3.5" /> Park it for later
    </Button>
  );
}

/** Wraps one reply so its `[[later]]` parks `question`; replies of other thread kinds are left as they are. */
function withLaterOffer(key: string, kind: ThreadKind, question: string | null, node: ReactNode): ReactNode {
  if (!LATER_KINDS.has(kind) || question === null || laterTextOf(question) === "") return node;
  const offer = () => <ParkForLater question={question} />;
  return (
    <LaterOfferContext.Provider key={key} value={offer}>
      {node}
    </LaterOfferContext.Provider>
  );
}

// --- header ------------------------------------------------------------------------------------------

type Availability = "checking" | "ready" | "off" | "down";

function useAvailability(): Availability {
  const health = useHealth();
  const availability = useTutorContext((s) => s.availability);
  if (health.isError) return "down";
  if (availability === "unknown") return "checking";
  return availability;
}

const STATUS_LINE: Record<Availability, { text: string; dot: string }> = {
  checking: { text: "Checking…", dot: "bg-text-3" },
  ready: { text: "ready", dot: "bg-accent" },
  off: { text: "Tutor off", dot: "bg-text-3" },
  down: { text: SERVER_DOWN.title, dot: "bg-issue" },
};

function ThreadSwitch({ subject }: { subject: TutorSubject | null }) {
  const view = usePanelView();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const shown = shownSubject(subject, view);
  const main = view.override && !view.general ? view.override : subject;
  if (!shown.tutorOpen || !main || main.thread.subjectKind === "general") return null;
  const general = shown.thread.subjectKind === "general";
  const opts = [
    { v: false, label: main.title },
    { v: true, label: "General" },
  ];
  return (
    <div
      role="radiogroup"
      aria-label="Thread"
      className="flex w-full min-w-0 rounded-control border border-border p-0.5 text-xs"
    >
      {opts.map((o, index) => (
        // biome-ignore lint/a11y/useSemanticElements: a two-option segmented switch.
        <button
          key={String(o.v)}
          type="button"
          role="radio"
          aria-checked={general === o.v}
          tabIndex={general === o.v ? 0 : -1}
          ref={(el) => {
            buttons.current[index] = el;
          }}
          onKeyDown={(e) => {
            if (e.altKey || e.ctrlKey || e.metaKey) return;
            const arrow = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key);
            if (!arrow && e.key !== "Home" && e.key !== "End") return;
            e.preventDefault();
            const next = arrow ? 1 - index : e.key === "Home" ? 0 : 1;
            usePanelView.setState({ general: next === 1 });
            buttons.current[next]?.focus();
          }}
          onClick={() => usePanelView.setState({ general: o.v })}
          data-thread={o.v ? "general" : "subject"}
          className={clsx(
            "min-w-0 truncate rounded-[calc(var(--radius-control)-2px)] px-2 py-1",
            general === o.v ? "bg-surface-2 font-medium text-text" : "text-text-2 hover:text-text",
            o.v ? "shrink-0" : "flex-1 text-left",
          )}
          title={o.label}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function TutorStatusLine() {
  const a = useAvailability();
  const name = useTutorName("Tutor");
  const line = STATUS_LINE[a];
  return (
    <span
      className="flex min-w-0 items-center gap-1.5 text-sm whitespace-nowrap text-text-2"
      data-testid="tutor-status"
      data-state={a}
    >
      <span aria-hidden className={clsx("size-2 rounded-full", line.dot)} />
      {a === "ready" ? `${name} · ${line.text}` : line.text}
    </span>
  );
}

// --- chips -------------------------------------------------------------------------------------------

const CHIP_SEES: Record<ContextChip["id"], string> = {
  step: "Which lesson and step you are on. The server adds the prompt, never an answer you have not reached.",
  code: "The code in your editor now. In Studio this includes the meter, tempo and any key shown.",
  answer:
    "Your answer as you gave it: the notes or chords you placed, the numerals or choices you picked, how close each sung note was, the code you wrote by ear, or your transcription with Oak's bar-by-bar check. Never the expected answer or the hidden source.",
  key: "The key the music on screen is in, so degrees and numerals mean the same to the tutor as to you.",
  labels:
    "Which note labels you see (degrees, solfège, note names), so the tutor names notes the way you read them.",
  result: "Oak's last check of this step, held back to what your hints have opened.",
  hints: "How many hints are open. The tutor says no more than they allow.",
  selection: "The code you selected, added under your message.",
  sketch: "Which sketch this conversation is about.",
  capstone: "Which capstone and brief this conversation is about.",
  track: "Which album track this conversation is about.",
  transcription: "Which transcription this conversation is about.",
  form: "The sections of the music on screen and their bars, named as the section ribbon names them.",
  song: "The song this lesson builds: its title, its style, what you already play in it and today's line.",
};

function Chips({ subject }: { subject: TutorSubject }) {
  const name = useTutorName("Tutor");
  const excluded = useExcluded(subject.thread);
  const lenses = useTutorContext((s) => s.lenses);
  const chips = chipsOf(subject, lenses, excluded.includes("code") || excluded.includes("answer"));
  const [open, setOpen] = useState(false);
  const id = useId();
  if (chips.length === 0 && subject.thread.subjectKind !== "transcription") return null;
  return (
    <div className="border-b border-border px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-text-3">{name} will see</p>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          className="text-xs text-link underline-offset-2 hover:underline"
        >
          {open ? "Hide details" : `What ${name} sees`}
        </button>
      </div>
      <ul
        className="mt-1.5 flex flex-wrap gap-1.5"
        aria-label="Context for your next message"
        data-testid="context-chips"
      >
        {chips.map((c) => {
          const off = excluded.includes(c.id);
          const removable = chipRemovable(c.id);
          return (
            <li key={c.id}>
              {removable ? (
                <button
                  type="button"
                  aria-pressed={!off}
                  onClick={() => toggleChip(c.id, subject.thread)}
                  data-chip={c.id}
                  aria-label={`${c.label}. ${off ? "Left out of your next message. Include it" : "Included in your next message. Leave it out"}`}
                  className={clsx(
                    "inline-flex min-h-6 items-center gap-1 rounded-full border px-2 text-xs",
                    off
                      ? "border-dashed border-border text-text-3 line-through"
                      : "border-accent/40 bg-lane-in text-text hover:bg-surface-2",
                  )}
                >
                  {c.label}
                  {!off && <X aria-hidden className="size-3 text-text-3" />}
                </button>
              ) : (
                <span
                  data-chip={c.id}
                  className="inline-flex h-6 items-center rounded-full border border-border bg-surface-2 px-2 text-xs whitespace-nowrap text-text-2"
                >
                  {c.label}
                </span>
              )}
            </li>
          );
        })}
        {subject.thread.subjectKind === "transcription" && (
          <li>
            <span className="inline-flex h-6 items-center gap-1 rounded-full border border-border px-2 text-xs text-text-2">
              <Lock aria-hidden className="size-3" /> Audio never sent
            </span>
          </li>
        )}
      </ul>
      {open && (
        <dl id={id} className="mt-2 flex flex-col gap-1 text-xs text-text-2">
          {chips.map((c) => (
            <div key={c.id}>
              <dt className="inline font-medium text-text">{c.label}: </dt>
              <dd className="inline">
                {excluded.includes(c.id) ? "left out of your next message." : CHIP_SEES[c.id]}
              </dd>
            </div>
          ))}
          <div>
            <dt className="inline font-medium text-text">Sharing </dt>
            <dd className="inline">
              These choices stay with this thread until you reload or quit. Earlier messages remain in its
              history. A review needs permission to share the saved version of your music.
            </dd>
          </div>
          <div>
            <dt className="inline font-medium text-text">Never: </dt>
            <dd className="inline">your audio, your voice or your files.</dd>
          </div>
        </dl>
      )}
    </div>
  );
}

// --- notes -------------------------------------------------------------------------------------------

function Notes({ notes, thread, ctx }: { notes: TutorNote[]; thread: SubjectRef; ctx: TokenContext }) {
  const name = useTutorName("Tutor");
  const retract = useTutorRetractNote();
  const live = notes.filter((n) => !n.retractedAt).slice(0, 5);
  if (live.length === 0) return null;
  return (
    <section
      aria-label={`Notes ${name} keeps`}
      className="flex flex-col gap-1.5 rounded-card border border-border p-2.5"
    >
      <h3 className="font-sans text-xs font-semibold text-text-3">Notes {name} keeps on this</h3>
      <ul className="flex flex-col gap-1.5">
        {live.map((n) => (
          <li key={n.id} className="flex items-start justify-between gap-2 text-sm">
            {/* Notes carry the same music tokens as answers ([[deg:1]], [[bars:3]]): drawn as chips, never raw. */}
            <div className="min-w-0 flex-1">
              <Markdown text={`Noted: ${n.text}`} thread={thread} ctx={ctx} />
            </div>
            <Button
              size="sm"
              variant="ghost"
              loading={retract.isPending && retract.variables?.params.id === n.id}
              onClick={() =>
                retract.mutate(
                  { params: { id: n.id } },
                  { onError: (e) => toast.error("The note was not removed", e.message) },
                )
              }
              aria-label={`Remove note: ${n.text}`}
            >
              Remove
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

// --- quick actions and prompts ------------------------------------------------------------------------

function QuickActions({ subject, disabled }: { subject: TutorSubject; disabled: boolean }) {
  const name = useTutorName("Tutor");
  const rung = subject.rung ?? 0;
  // c9: "Request review" follows the same pending state as the capstone Brief: this browser's request, and the
  // server's timeline (a review asked from the Brief, or from another tab, that has not come back yet).
  const reviewable =
    subject.thread.subjectKind === "capstone" || subject.thread.subjectKind === "transcription";
  const hidden = useReviewBlock(subject.thread, subject.albumTrackId);
  const request = useReviewRequest(reviewable ? subject.thread : null);
  const timeline = useTutorTimeline(reviewable ? subject.thread : null);
  const entries = timeline.data?.entries ?? [];
  const waiting = reviewable && reviewPending(request, entries, Date.now());
  // A review asked elsewhere that never comes back stops holding the button after the Brief's wait.
  const askedAt = waiting ? unansweredReviewAt(entries) : null;
  const [, tick] = useState(0);
  useEffect(() => {
    if (askedAt === null) return;
    const t = setTimeout(() => tick((x) => x + 1), Math.max(0, askedAt + REVIEW_WAIT_MS - Date.now()) + 50);
    return () => clearTimeout(t);
  }, [askedAt]);
  const failed =
    subject.lastResult && (subject.lastResult.status === "fail" || subject.lastResult.status === "error");
  const hintable =
    subject.thread.subjectKind === "lesson" && subject.graded === true && !subject.passed && rung < 4;
  const actions: {
    key: string;
    icon: ReactNode;
    label: string;
    cost?: string;
    /** A review on its way: the button stays disabled until it is answered or fails. */
    waiting?: boolean;
    run(): void;
  }[] = [];
  if (hintable) {
    const next = Math.min(3, rung + 1);
    actions.push({
      key: "hint",
      icon: <Lightbulb aria-hidden className="size-3.5" />,
      label: rung >= 3 ? "Hint 3 again" : `Hint ${next} of 4`,
      cost:
        rung >= 3
          ? "Hint 3 is open; asking again stays at 3. The answer is the lesson's hint 4."
          : `Opens hint ${next} of 4 on this step.`,
      run: () => void askHint(),
    });
    if (failed)
      actions.push({
        key: "explain",
        icon: <Stethoscope aria-hidden className="size-3.5" />,
        label: "Explain my mistake",
        cost:
          rung >= 3
            ? "Explain my mistake counts as a hint too."
            : `Counts as a hint: opens hint ${Math.min(3, rung + 1)} of 4.`,
        run: () => void askExplain(),
      });
  }
  if (subject.thread.subjectKind === "capstone" && subject.capstoneId && subject.reviewDraft !== null)
    actions.push({
      key: "review",
      icon: <MessageSquareText aria-hidden className="size-3.5" />,
      label: waiting ? "Review requested" : "Request review",
      waiting,
      cost: waiting
        ? `${name} is writing the review. It appears here and in the Brief.`
        : `Sends your saved draft${subject.reviewDraft ? ` (v${subject.reviewDraft.version})` : ""} and its checks for review. It never affects pass or fail.`,
      run: () =>
        void askReview({
          capstoneId: subject.capstoneId as string,
          title: subject.title,
          code: subject.code ?? "",
          ...(subject.reviewDraft ? { reviewDraft: subject.reviewDraft } : {}),
          ...(subject.albumTrackId !== undefined && subject.albumVersion !== undefined
            ? { albumTrackId: subject.albumTrackId, albumVersion: subject.albumVersion }
            : {}),
        }),
    });
  const reviewCode =
    subject.transcriptionReviewCode === undefined ? subject.code : subject.transcriptionReviewCode;
  if (subject.thread.subjectKind === "transcription" && reviewCode)
    actions.push({
      key: "review-transcription",
      icon: <MessageSquareText aria-hidden className="size-3.5" />,
      label: waiting ? "Review requested" : "Request review",
      waiting,
      cost: waiting
        ? `${name} is writing the review. It appears here when it is done.`
        : `Sends your saved code${subject.transcriptionVersion ? ` (v${subject.transcriptionVersion})` : ""} and checklist. Audio stays here. A review does not change your grade.`,
      run: () =>
        void askTranscriptionReview({
          projectId: subject.thread.subjectId,
          title: subject.title,
          code: reviewCode,
          ...(subject.transcriptionVersion !== undefined ? { version: subject.transcriptionVersion } : {}),
        }),
    });
  if (actions.length === 0) return null;
  const captions = [...new Set(actions.map((a) => a.cost).filter(Boolean))] as string[];
  const hintCaption =
    hintable && failed && rung < 3
      ? `Either one opens hint ${Math.min(3, rung + 1)} of 4 on this step.`
      : null;
  return (
    <div className="flex flex-col gap-1" data-testid="quick-actions">
      <ul className="flex flex-wrap gap-1.5" aria-label={`Ask ${name}`}>
        {actions.map((a) => (
          <li key={a.key}>
            <Button
              size="sm"
              icon={a.icon}
              disabled={disabled || a.waiting === true || (reviewable && !!hidden)}
              onClick={a.run}
              data-action={a.key}
              data-waiting={a.waiting ? "" : undefined}
            >
              {a.label}
            </Button>
          </li>
        ))}
      </ul>
      {reviewable && hidden && !waiting && (
        <ReviewPrivacy thread={subject.thread} albumId={subject.albumTrackId} />
      )}
      <p className="text-xs text-text-3">{hintCaption ?? captions.join(" ")}</p>
    </div>
  );
}

// --- composer ----------------------------------------------------------------------------------------

function Composer({
  subject,
  disabled,
  why,
  streaming,
  inputRef,
  composer,
}: {
  subject: TutorSubject;
  disabled: boolean;
  why: string | null;
  streaming: boolean;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  composer: ReturnType<typeof useTutorDraft>;
}) {
  const { text: draft, last, edit: setDraft, sent } = composer;
  const id = useId();
  const name = useTutorName("the tutor");
  const send = () => {
    const text = draft.trim();
    if (!text || disabled || streaming) return;
    const r = askChat(text, subject);
    if (r.ok) sent(text);
  };
  return (
    <form
      className="flex flex-col gap-1.5 border-t border-border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <label htmlFor={id} className="sr-only">
        Message {name}
      </label>
      <div className="flex items-end gap-2">
        <textarea
          id={id}
          ref={inputRef}
          rows={2}
          value={draft}
          disabled={disabled}
          data-testid="composer"
          placeholder={disabled ? (why ?? "") : "Ask about this step, your code, or the music"}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            } else if (e.key === "Escape" && streaming) {
              e.preventDefault();
              e.stopPropagation();
              stopTurn();
            } else if (e.key === "ArrowUp" && !e.nativeEvent.isComposing && !draft && last) {
              e.preventDefault();
              setDraft(last);
            }
          }}
          className="max-h-40 min-h-[2.75rem] min-w-0 flex-1 resize-y rounded-control border border-border bg-bg px-2.5 py-2 text-sm placeholder:text-text-3 disabled:opacity-60"
        />
        {streaming ? (
          <Button
            type="button"
            size="md"
            variant="secondary"
            icon={<Square aria-hidden className="size-3.5" />}
            onClick={() => stopTurn()}
            aria-keyshortcuts="Escape"
          >
            Stop
          </Button>
        ) : (
          <Button
            type="submit"
            size="md"
            variant="primary"
            icon={<Send aria-hidden className="size-3.5" />}
            disabled={disabled || !draft.trim()}
          >
            Send
          </Button>
        )}
      </div>
      {!disabled && (
        <p className="text-xs text-text-3">
          {streaming ? `Esc stops ${name}.` : "Enter sends · Shift+Enter for a new line · ↑ recalls"}
        </p>
      )}
    </form>
  );
}

// --- off and closed ----------------------------------------------------------------------------------

function OffGuidance({ down }: { down: boolean }) {
  const status = useTutorStatus();
  const offReason = useTutorContext((s) => s.offReason);
  const { checking, recheck } = useRecheckTutor();
  const s = status.data;
  const signedOut = s?.backends.find(
    (b) => b.id === (s.setting === "auto" ? "claude-cli" : s.setting) && b.reason === "not_logged_in",
  );
  const title = down
    ? SERVER_DOWN.title
    : s?.setting === "off"
      ? "The tutor is turned off"
      : signedOut
        ? `${tutorName(signedOut.id)} is not signed in`
        : "The tutor is off";
  const body = down
    ? "Keep this page open while you reconnect so your draft stays here. Check again when Oak is running."
    : s?.setting === "off"
      ? "Lessons, hints and ear practice work without the tutor. To turn it on again, choose a provider in Tutor settings."
      : (s?.guidance ??
        reasonText(s?.reason ?? null) ??
        (offReason === "unreachable" ? "The tutor could not be reached right now." : null));
  return (
    <Callout
      tone="info"
      title={title}
      actions={
        <>
          <Button size="sm" loading={checking} onClick={recheck}>
            Check again
          </Button>
          <Link
            to="/settings/tutor"
            onClick={() => useShell.getState().setTutorDrawerOpen(false)}
            className="text-sm font-medium text-link underline-offset-2 hover:underline"
          >
            Settings › Tutor
          </Link>
        </>
      }
    >
      <span data-testid="tutor-off">
        {body && <span className="block">{body}</span>}
        {!down && !/without the tutor/i.test(body ?? "") && (
          <span className="block">Lessons, hints and grading all work without the tutor.</span>
        )}
      </span>
    </Callout>
  );
}

function closedCopy(subject: TutorSubject, reason: string | null, name: string): string {
  if (reason) return reason;
  if (!subject.tutorOpen && subject.closedNotice) return subject.closedNotice;
  if (subject.thread.subjectKind === "checkpoint")
    return `Checkpoint in progress. ${name} reviews it with you afterwards.`;
  if (subject.thread.subjectKind === "drill")
    return "The tutor is off during drill trials. It opens again between sets.";
  return "The tutor is closed here. It opens again afterwards.";
}

// --- the panel ---------------------------------------------------------------------------------------

function ThreadBody({
  subject,
  off,
  ctx,
  onRephrase,
  timeline,
}: {
  subject: TutorSubject;
  off: boolean;
  ctx: TokenContext;
  onRephrase(text: string): void;
  timeline: ReturnType<typeof useTutorTimeline>;
}) {
  const name = useTutorName("Tutor");
  const thread: SubjectRef = subject.thread;
  const allTurns = useTurns((s) => s.turns);
  const turns = turnsOf(allTurns, thread);
  const updatedAt = timeline.dataUpdatedAt;
  const tl = timeline.data;
  const entries = tl?.entries ?? [];
  useEffect(() => {
    if (!updatedAt) return;
    const currentTurns = turnsOf(useTurns.getState().turns, thread);
    for (const t of currentTurns) {
      if (t.state.status !== "done" || t.finishedAt === null || t.finishedAt > updatedAt) continue;
      const targetId = settledReviewEntryId(t, entries);
      if (targetId) migrateDone(`live-${t.id}`, targetId);
    }
    settleThread(thread, updatedAt);
  }, [updatedAt, thread, entries]);

  const today = learnerDay(Date.now());
  const lastAssistant = [...entries].reverse().find((e) => e.role === "assistant");
  // History and live turns merged by time: a failed live turn stays where it happened, newer turns come after.
  type Row = { at: number; day: string; node: ReactNode };
  const rows: Row[] = [];
  // The learner message each reply answers: the last user entry before it in the same conversation.
  const asked = new Map<string, (typeof entries)[number]>();
  const lastAsk = new Map<string, (typeof entries)[number]>();
  for (const e of entries) {
    if (e.role === "user") lastAsk.set(e.conversationId, e);
    else {
      const request = lastAsk.get(e.conversationId);
      if (request) asked.set(`${e.conversationId}-${e.seq}`, request);
    }
  }
  for (const e of entries) {
    const revealAllowed =
      e === lastAssistant && turns.length === 0 && !!e.stepId && e.stepId === subject.stepId;
    const key = `${e.conversationId}-${e.seq}`;
    rows.push({
      at: Date.parse(e.at),
      day: learnerDay(e.at),
      node: withLaterOffer(
        `later-${key}`,
        e.kind,
        e.role === "assistant" ? (asked.get(key)?.text ?? null) : null,
        <HistoryEntry
          key={key}
          entry={e}
          cards={tl?.cards ?? []}
          subject={subject}
          ctx={ctx}
          revealAllowed={revealAllowed}
          notice={replyNotice(subject, asked.get(key))}
        />,
      ),
    });
  }
  for (const t of turns)
    rows.push({
      at: t.startedAt,
      day: learnerDay(t.startedAt),
      node: withLaterOffer(
        `later-live-${t.id}`,
        t.kind,
        t.request.userText.trim() !== "" ? t.request.userText : t.label,
        <LiveTurnView
          key={`live-${t.id}`}
          turn={t}
          subject={subject}
          ctx={ctx}
          onRephrase={onRephrase}
          reviewId={settledReviewEntryId(t, entries)}
        />,
      ),
    });
  rows.sort((a, b) => a.at - b.at);
  const items: ReactNode[] = [];
  let day = "";
  for (const r of rows) {
    if (r.day !== day) {
      day = r.day;
      items.push(<DayDivider key={`d-${r.day}`} label={dayLabel(r.day, today)} />);
    }
    items.push(r.node);
  }

  if (timeline.isPending && subject.tutorOpen && turns.length === 0)
    return (
      <div className="flex flex-col gap-2" role="status" aria-label="Loading the conversation">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  return (
    <>
      {tl && <Notes notes={tl.notes} thread={thread} ctx={ctx} />}
      {timeline.isError && (
        <Callout
          tone="attention"
          title="Earlier messages could not be loaded"
          actions={
            <Button size="sm" loading={timeline.isFetching} onClick={() => void timeline.refetch()}>
              Reload messages
            </Button>
          }
        >
          {tl ? "This conversation may be out of date." : "Reloading messages keeps your draft."}
        </Callout>
      )}
      {!timeline.isError && items.length === 0 && subject.tutorOpen && !off && (
        <div className="flex flex-col gap-1 py-4 text-sm text-text-2" data-testid="tutor-empty">
          <p className="font-medium text-text">Nothing here yet.</p>
          <p>
            {subject.thread.subjectKind === "general"
              ? `Ask about a sound you heard or a change you want to make. Oak checks your work. ${name} can help explain it.`
              : `Ask about ${subject.title}. ${name} receives the context shown above.`}
          </p>
        </div>
      )}
      {items}
    </>
  );
}

export interface TutorChatProps {
  /** The panel's own chrome (collapse button) for the header. */
  headerEnd?: ReactNode;
  /** In the drawer the drawer has its own title row. */
  variant?: "docked" | "drawer";
}

let seenFocus = 0;

export function TutorChat({ headerEnd, variant = "docked" }: TutorChatProps) {
  const name = useTutorName("Tutor");
  const subject = useShownSubject();
  const realSubject = useTutorContext((s) => s.subject);
  const excluded = useExcluded(subject.thread);
  const notice = useTutorContext((s) => s.notice);
  const focusRequests = useTutorContext((s) => s.focusRequests);
  const availability = useAvailability();
  const ctx = useTokenContext();
  const streaming = useTurns((s) => s.turns.some((t) => t.state.status === "streaming"));
  // The timeline belongs to this thread. Never carry the previous activity's closed state
  // into a new one, or suppress the query that reopens a finished checkpoint.
  const timeline = useTutorTimeline(subject.tutorOpen ? subject.thread : null);
  const composer = useTutorDraft(subject);
  const openRequests = useTutorContext((s) => s.openRequests);
  const [practice, setPractice] = useState<{ key: string; open: boolean } | null>(null);
  const practiceKey = `${draftKey(subject)}-${openRequests}`;
  const fromMusic = useTutorContext((s) => !!s.practiceOwner);
  const setDraft = composer.edit;
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const scroller = useRef<HTMLDivElement | null>(null);
  const pinnedRef = useRef(true);
  const lastTurn = useTurns((s) => s.turns.findLast((turn) => sameThread(turn.thread, subject.thread)));
  const [announce, setAnnounce] = useState("");

  useHotkeys([
    {
      id: "tutor-stop",
      keys: "Escape",
      scope: "global",
      group: "Tutor",
      description: "Stop tutor reply",
      allowInInput: true,
      when: () => streamingTurn() !== null,
      run: () => {
        stopTurn();
      },
    },
  ]);

  // The completed turn can leave the live store as soon as history arrives.
  // Keep the announcement until the conversation changes.
  useEffect(() => setAnnounce(""), [subject.thread.subjectKind, subject.thread.subjectId]);

  // Mod+I and "Ask Claude" land in the composer.
  useEffect(() => {
    if (focusRequests === seenFocus) return;
    seenFocus = focusRequests;
    // No cleanup: a StrictMode re-run must not cancel the one focus this request asked for.
    setTimeout(() => inputRef.current?.focus(), 30);
  }, [focusRequests]);

  // Follow the conversation while the learner is pinned near the bottom.
  const lastStatus = lastTurn?.state.status;
  const lastId = lastTurn?.id;
  const lastTextLen = lastTurn?.state.text.length ?? 0;
  const lastThinkingLen = lastTurn?.state.thinking.length ?? 0;
  const lastToolsLen = lastTurn?.state.tools.length ?? 0;
  const lastCardsLen = lastTurn?.state.cards.length ?? 0;
  const hasLastReview = Boolean(lastTurn?.state.review);

  useEffect(() => {
    pinnedRef.current = true;
  }, [lastId]);

  useEffect(() => {
    const el = scroller.current;
    if (!el || lastId === undefined || !pinnedRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [lastId, lastStatus, lastTextLen, lastThinkingLen, lastToolsLen, lastCardsLen, hasLastReview]);

  // One polite announcement per turn: when it starts, and its whole text when it ends.
  const speak = useEffectEvent((text: string) => plainText(parseMarkdown(text), ctx).trim());
  useEffect(() => {
    const t = useTurns.getState().turns.find((x) => x.id === lastId);
    if (!t) return;
    const author = tutorName(t.state.done?.backend ?? t.state.meta?.backend, name);
    if (t.state.status === "streaming") setAnnounce(`${author} is answering.`);
    else if (t.state.status === "done") {
      const text = speak(t.state.text);
      setAnnounce(text ? `${author} says ${text}` : `${author} is done.`);
    } else if (t.state.status === "error") setAnnounce(t.state.error?.message ?? "The tutor stopped.");
  }, [lastStatus, lastId, name]);

  const closedHere = !subject.tutorOpen || timeline.data?.tutorOpen === false;
  const off = availability === "off" || availability === "down";
  const composerDisabled = off || closedHere || availability === "checking";
  const samePractice = !closedHere && practice?.key === practiceKey;
  const practising = samePractice && practice.open;
  useEffect(() => {
    if (practising) useShell.getState().nowPlaying?.stop();
  }, [practising]);
  function addQuestion(p: string) {
    setDraft((text) =>
      text.split("\n").some((line) => line.trim() === p.trim())
        ? text
        : text.trim()
          ? `${text.trimEnd()}\n${p}`
          : p,
    );
    if (practising) {
      setPractice({ key: practiceKey, open: false });
      requestAnimationFrame(() => inputRef.current?.focus());
    } else inputRef.current?.focus();
  }
  const why =
    availability === "down"
      ? SERVER_DOWN.title
      : off
        ? "The tutor is off"
        : closedHere
          ? "The tutor is closed here"
          : null;

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="tutor-chat">
      <div
        className={clsx(
          "flex flex-col gap-1.5 border-b border-border px-3",
          variant === "docked" ? "py-2" : "pb-2",
        )}
      >
        <div className="flex min-h-8 items-center justify-between gap-2">
          <div className="flex min-w-0 flex-col items-start">
            <TutorStatusLine />
            {availability === "ready" && (
              <Link
                to="/settings/tutor"
                onClick={() => useShell.getState().setTutorDrawerOpen(false)}
                className="text-xs text-link underline-offset-2 hover:underline"
                title="Choose a provider or turn the tutor off"
              >
                Tutor settings
              </Link>
            )}
          </div>
          {!closedHere && !fromMusic && (
            <Button
              className="ml-auto shrink-0"
              variant="ghost"
              size="sm"
              aria-pressed={practising}
              onClick={() => setPractice({ key: practiceKey, open: !practising })}
            >
              {practising ? "Back to chat" : "Ear practice"}
            </Button>
          )}
          {headerEnd}
        </div>
        <ThreadSwitch subject={realSubject} />
      </div>
      {samePractice && (
        <Activity mode={practising ? "visible" : "hidden"}>
          <EarPractice
            key={practiceKey}
            subject={subject}
            {...(composerDisabled ? {} : { onQuestion: addQuestion })}
          />
        </Activity>
      )}
      <Activity mode={practising ? "hidden" : "visible"}>
        <div className="contents">
          {!off && !closedHere && <Chips subject={subject} />}
          <div
            ref={scroller}
            onScroll={() => {
              const el = scroller.current;
              if (!el) return;
              pinnedRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 64;
            }}
            className="min-h-0 flex-1 overflow-y-auto px-3 py-3"
            data-testid="tutor-timeline"
          >
            <div className="flex flex-col gap-3">
              {notice && availability !== "down" && (
                <Callout tone="attention" title={notice.message} onDismiss={dismissNotice}>
                  {notice.kind === "off" ? "Lessons, hints and grading all work without it." : null}
                </Callout>
              )}
              {off && <OffGuidance down={availability === "down"} />}
              {closedHere && (
                <Callout tone="info" title="The tutor is resting">
                  <span data-testid="tutor-closed">
                    {closedCopy(subject, timeline.data?.closedReason ?? null, name)}
                  </span>
                </Callout>
              )}
              {availability === "checking" ? (
                <div className="flex flex-col gap-2" role="status" aria-label="Checking the tutor">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
              ) : (
                !closedHere && (
                  <ThreadBody
                    key={`${subject.thread.subjectKind}:${subject.thread.subjectId}`}
                    subject={subject}
                    off={off}
                    ctx={ctx}
                    onRephrase={addQuestion}
                    timeline={timeline}
                  />
                )
              )}
            </div>
          </div>
          {!composerDisabled && (
            <div className="flex flex-col gap-2 border-t border-border px-3 pt-2">
              <QuickActions subject={subject} disabled={streaming} />
              <ul className="flex flex-wrap gap-1.5" aria-label="Suggested questions" data-testid="suggested">
                {suggestedPrompts(subject, excluded).map((p) => (
                  <li key={p}>
                    <button
                      type="button"
                      disabled={streaming}
                      title="Add to your draft. Edit before sending."
                      onClick={() => addQuestion(p)}
                      className="min-h-7 rounded-control border border-border px-2.5 py-1 text-left text-xs text-text-2 hover:bg-surface-2 hover:text-text disabled:opacity-50"
                    >
                      {p}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Composer
            subject={subject}
            disabled={composerDisabled}
            why={why}
            streaming={streaming}
            inputRef={inputRef}
            composer={composer}
          />
        </div>
      </Activity>
      <p className="sr-only" aria-live="polite" aria-atomic="true" data-testid="tutor-live">
        {announce}
      </p>
    </div>
  );
}

export { streamingTurn };
