import type { Goal, ListeningRecall, ListeningTake } from "@oak/api";
import { keyDisplay } from "@oak/theory";
import { Ear, Headphones, Lightbulb, Loader2, Play, Square, Turtle, Undo2 } from "lucide-react";
import { useRef, useState } from "react";
import { isDesktopApp } from "../../lib/app-update.ts";
import { practiceTempo } from "../../lib/meter.ts";
import { useBootstrap } from "../../lib/queries.ts";
import { SoundPattern } from "../../toolbox/SoundPattern.tsx";
import { PracticeQuestion } from "../../tutor/PracticeQuestion.tsx";
import { Button } from "../../ui/kit/Button.tsx";
import { Callout, SegmentedControl } from "../../ui/kit/Controls.tsx";
import { UnitPrint } from "../../ui/prints/UnitPrint.tsx";
import { CountChoice, PulseStrip } from "../PulseStrip.tsx";
import { ReferenceKeys } from "../ReferenceKeys.tsx";
import type { Rebuild } from "../rebuild/types.ts";
import { StudioCopy } from "../StudioCopy.tsx";
import { matchFocus, where } from "./compare.ts";
import { FirstDraft } from "./FirstDraft.tsx";
import { landmarks } from "./landmarks.ts";
import { PartEditor } from "./PartEditor.tsx";
import { studyKey } from "./phrase.ts";
import { Reflection } from "./Reflection.tsx";
import { ReplyLength } from "./ReplyLength.tsx";
import { rehearsalOf, singleVoice } from "./rehearse.ts";
import { barCount } from "./reply-length.ts";
import { nextListen, openingNote, revisionHelp, supportSummary } from "./support.ts";
import type { WritingStudy } from "./types.ts";
import { type Player, useWriting } from "./use-writing.ts";

export function WritePhrase({
  projectGoal,
  study: s,
  band: p,
  history,
  takes,
  dueReview = false,
  inLesson,
  advance,
}: {
  projectGoal?: Goal | undefined;
  study: WritingStudy;
  band: Rebuild;
  history: ListeningRecall | undefined;
  takes: readonly ListeningTake[];
  dueReview?: boolean;
  inLesson: boolean;
  advance(): void;
}) {
  const day = useBootstrap().data?.day;
  const [rehearse, setRehearse] = useState(false);
  const w = useWriting(p, s, history, day, takes, dueReview);
  const { draft, composing, refining, playing, loading, code } = w;
  const matching = draft.reply === null;
  const slot = w.other?.slot === "A" ? "B" : "A";
  const sameCopy = w.other && w.other.code === code && w.otherSpan.bars === w.span.bars;
  const blank = draft.setup === "blank";
  const writingBlank = blank && matching;
  const heading = useRef<HTMLHeadingElement>(null);
  const review = useRef<HTMLFieldSetElement>(null);
  const hint = useRef<HTMLDivElement>(null);
  const example = useRef<HTMLDivElement>(null);
  function openHelp(reveal: boolean) {
    const opening = reveal ? !w.shown : !w.showHint;
    w.help(reveal);
    if (opening)
      requestAnimationFrame(() => (reveal ? example : hint).current?.scrollIntoView({ block: "nearest" }));
  }
  const startTake = (change: () => void) => {
    setRehearse(false);
    change();
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "start" });
    });
  };
  const focus = matchFocus(s, draft.phrasing === "matched");
  const helpHistory = w.revision ? revisionHelp(draft.firstSupports, draft.supports) : null;
  const first = w.take?.matchedDay ? w.take : null;
  const aids = composing ? supportSummary(draft.supports) : null;
  const earlierAids = first && composing ? supportSummary(first.supports) : null;
  // A replay can use entirely different help. Older local replies have
  // no replay marker, so keep divergent histories distinct there too.
  const different = first && (aids !== earlierAids || first.setup !== draft.setup);
  const replay = draft.replay || different;
  const matchNote = aids
    ? `${replay ? "This match" : "First match"} · ${aids}${draft.setup === "blank" ? " · Blank editor" : ""}`
    : null;
  const prior = draft.priorMatch ?? (history?.result !== "retry" ? history : null);
  const lastMatch = matching && prior && prior.take !== draft.take ? supportSummary(prior.supports) : null;
  const opening = matching ? openingNote(w.target) : null;
  const bars = composing ? landmarks[p.unit] : null;
  const listeningTo = w.rehearsal?.stages ?? [];
  const trace = matching && singleVoice(s);
  const rhythmMatched = trace && draft.rhythmLine === code;
  const hasWork = code.trim() !== "" && code.trim() !== s.starter;
  const hasReply = composing && code !== draft.line && hasWork;
  const playedPart = hasWork && w.heard && w.auditioned && !w.recording;
  const checkable = playedPart && !w.difference;
  const pitchMiss = w.difference?.issue === "pitch";
  const issue = w.difference?.issue;
  const question = composing
    ? w.other && !sameCopy && hasWork && w.other.code.trim() && w.span.ready && w.otherSpan.ready
      ? "choice"
      : w.combined
        ? "revision"
        : "answer"
    : issue === "pitch"
      ? trace
        ? w.difference?.pair?.first
          ? "opening"
          : "pitch"
        : "chord"
      : issue === "length"
        ? "holds"
        : issue === "gain" || issue === "cutoff" || issue === "room" || issue === "drum"
          ? "tone"
          : issue
            ? "starts"
            : null;
  const speed = w.slow ? Math.round(0.75 * p.bpm) : p.bpm;
  const playButton = (id: Player, label: string, disabled = false) => {
    const active = playing === id;
    const part =
      id === "versions" || id === "other" || id === "jump" || id.endsWith("-bar") || !!rehearsalOf(id);
    const Icon = active ? (loading ? Loader2 : Square) : id === "target" ? Ear : Play;
    return (
      <Button
        icon={
          <Icon
            aria-hidden
            className={`size-4 ${active && loading ? "animate-spin motion-reduce:animate-none" : ""}`}
          />
        }
        variant={
          active || (!w.heard && id === "target" && !composing) || id === "pair" ? "primary" : "secondary"
        }
        size={part ? "sm" : "md"}
        aria-pressed={active}
        disabled={
          disabled ||
          (composing &&
            !w.span.ready &&
            (id === "mine" || id === "pair" || id === "alternate" || id === "backing"))
        }
        onClick={() => w.play(id)}
      >
        {active ? "Stop" : label}
      </Button>
    );
  };
  return (
    <section className="space-y-4" aria-label="Write by ear">
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-accent">
            Take {draft.take + 1} · {barCount(p.bars)}
            {composing && w.span.ready ? ` + ${barCount(w.span.bars)}` : ""} · {practiceTempo(speed, p.meter)}
            {p.key ? ` · ${keyDisplay(p.key)}` : ""}
          </p>
          <h3 ref={heading} tabIndex={-1} className="mt-1 scroll-mt-12 text-h1 leading-tight">
            {s.name}
          </h3>
          {composing && (
            <div className="mt-2">
              <SegmentedControl<"suggested" | "free">
                label="Reply idea"
                size="sm"
                value={draft.ownIdea ? "free" : "suggested"}
                options={[
                  { label: "Try this variation", value: "suggested" },
                  { label: "Follow my own idea", value: "free" },
                ]}
                onChange={(v) => w.setOwnIdea(v === "free")}
              />
            </div>
          )}
          <p className="mt-2 text-text-2">
            {refining
              ? "Listen for where the note ends. Edit this copy to match the holds and rests. Your first line and reply stay safe while you work."
              : composing
                ? draft.ownIdea
                  ? "Write an answer of your own. What should the listener recognise? Where could you surprise them?"
                  : s.reply
                : writingBlank
                  ? `Write the ${s.part} part in one Strudel line. Oak supplies the tempo and the other parts. Check ${focus.criteria}.`
                  : s.cue}
          </p>
          {writingBlank && (
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm" data-testid="blank-start">
              <span>Blank editor</span>
              <Button variant="link" size="sm" onClick={w.showStarter} disabled={w.checking}>
                {code.trim() ? "Show starting prompt" : "Give me the starting line"}
              </Button>
            </div>
          )}
          {opening && (
            <div className="mt-1 text-sm text-text-2">
              {draft.supports && !draft.supports.includes("cue") ? (
                <Button variant="link" size="sm" onClick={() => w.markSupport("cue")}>
                  Show opening cue
                </Button>
              ) : (
                <span>
                  Start at{" "}
                  {opening.replace(
                    /^([a-g])([#b]?)(-?\d+)$/i,
                    (_, l: string, a: string, o: string) =>
                      `${l.toUpperCase()}${a === "#" ? "♯" : a === "b" ? "♭" : ""}${o}`,
                  )}
                  . Try it on the reference keys and listen for it in the {s.part}.
                </span>
              )}
            </div>
          )}
        </div>
        <UnitPrint
          unit={p.unit.split(".")[0] ?? p.unit}
          className="hidden w-[22%] overflow-hidden rounded-card sm:block"
        />
      </div>
      {w.resumed && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border p-3 text-sm">
          <span>
            Resumed your {refining ? "phrasing" : composing ? "reply" : "draft"} from take {draft.take + 1}.
          </span>
          <Button size="sm" onClick={() => startTake(w.another)} disabled={w.recording}>
            Start a fresh take
          </Button>
        </div>
      )}
      {matching && w.savedReply !== null && w.undo && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border p-3 text-sm">
          <span>
            Your reply from take {w.savedReply + 1} is still in {isDesktopApp() ? "this window" : "this tab"}.
          </span>
          <Button size="sm" onClick={() => w.undo && startTake(w.undo)} disabled={w.recording}>
            Open previous reply
          </Button>
        </div>
      )}
      {lastMatch && prior?.take !== undefined && (
        <p className="text-sm text-text-2">
          Previous match · Take {prior.take + 1} · {lastMatch}.{" "}
          {prior.setup === "blank" ? "You started that take from a blank line. " : ""}
          {nextListen(prior.supports)}
        </p>
      )}
      {composing && (
        <Callout
          title={w.guided ? "You found the part with help." : "You matched the part by ear."}
          tone="success"
        >
          <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span role="status">{focus.summary}</span>
            {focus.offerHolds && (
              <Button size="sm" variant="link" disabled={w.checking} onClick={() => void w.checkHolds()}>
                Check holds and rests
              </Button>
            )}
          </div>
          {matchNote && <p className="mb-1 text-sm">{matchNote}</p>}
          {different && earlierAids && (
            <p className="mb-1 text-sm text-text-2">
              First match · {earlierAids}
              {first.setup === "blank" ? " · Blank editor" : ""}
            </p>
          )}
          {draft.supports?.includes("solo") && draft.supports.includes("bar") && (
            <p className="mb-1 text-sm">Solo includes a bar you heard on its own.</p>
          )}
          {history && !w.recording && !w.recordFailed && (
            <p className="mb-1 text-sm">
              Next review ·{" "}
              {new Date(history.nextDay).toLocaleDateString(undefined, {
                weekday: "short",
                month: "short",
                day: "numeric",
                timeZone: "UTC",
              })}
            </p>
          )}
          Your first line is safe. Edit a copy to write a reply, then listen to both in order.
        </Callout>
      )}
      <div className="space-y-2.5 rounded-card border border-border p-3">
        <div className="flex flex-wrap gap-2">
          {playButton("target", refining ? "Hear the recording" : composing ? "First line" : "Hear the part")}
          {playButton("mine", composing ? "My reply" : "Play mine", !hasWork)}
          {composing && playButton("pair", "Play both", !hasReply || w.checking)}
          {w.replyChange && (
            <Button size="sm" variant="link" onClick={() => review.current?.focus()}>
              Review the change · {where(w.replyChange.at, p.meter)}
            </Button>
          )}
        </div>
        {w.other && (
          <div className="space-y-1 text-sm text-text-2">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-text">Editing reply {slot}</strong>
              <Button size="sm" onClick={w.switchReply}>
                Edit reply {w.other.slot}
              </Button>
              {playButton("other", `Hear ${w.other.slot} alone`, !w.otherSpan.ready || !w.other.code.trim())}
              {playButton(
                "versions",
                "A then B · solo",
                !!sameCopy || !w.other.code.trim() || !hasWork || !w.span.ready || !w.otherSpan.ready,
              )}
            </div>
            <p>
              {w.versionStage ? (
                <span role="status" className="font-medium text-accent">
                  {w.versionStage === "pause"
                    ? "One quiet bar · B comes next"
                    : `Playing reply ${w.versionStage}`}
                </span>
              ) : sameCopy ? (
                "Try a different ending on this copy. The other reply stays as you left it."
              ) : w.otherSpan.message || !w.other.code.trim() ? (
                `Finish reply ${w.other.slot} to compare both versions.`
              ) : (
                `Choose “Play both” to hear the first line and reply ${slot}.`
              )}
            </p>
            {(["A", "B"] as const).map((id) => {
              const reason = (id === slot ? draft.reflection : w.other?.note)?.trim();
              return reason ? (
                <p key={id} className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                  <strong className="text-text">Why {id} · </strong>
                  {reason}
                </p>
              ) : null;
            })}
          </div>
        )}
        {w.revision && draft.firstPlay && (
          <FirstDraft
            first={draft.firstPlay}
            match={draft.line}
            revision={w.revision}
            stop={w.stop}
            history={helpHistory}
          >
            {playButton("revision", "First draft then match")}
          </FirstDraft>
        )}
        {composing && <ReplyLength span={w.span} onChange={w.clearComparison} />}
        <PulseStrip
          bars={w.rehearsal ? listeningTo.length : w.pulseBars}
          meter={p.meter}
          pulse={playing && playing !== "jump" && !loading ? w.beat : null}
        />
        {w.rehearsal && (
          <div className="flex gap-2 text-center text-sm" role="status" data-testid="echo-stage">
            {listeningTo.map((stage, i) => (
              <span
                key={stage}
                className={`flex-1 rounded-control py-1 ${w.rehearsal?.step === i ? "bg-lane-in text-accent font-semibold" : "text-text-3"}`}
                aria-current={w.rehearsal?.step === i ? "step" : undefined}
              >
                {stage}
              </span>
            ))}
          </div>
        )}
        <CountChoice
          meter={p.meter}
          value={w.count}
          change={w.changeCount}
          counting={!!playing && playing !== "jump" && !loading && w.beat < 0}
          countAt={playing && playing !== "jump" && !loading ? w.countAt : null}
        />
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          <Button
            size="sm"
            variant="ghost"
            icon={<Headphones className="size-4" aria-hidden />}
            onClick={w.changeMix}
          >
            {w.solo ? "Bring back the band" : `Solo the ${s.part}`}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<Turtle className="size-4" aria-hidden />}
            onClick={w.changeSpeed}
          >
            {w.slow ? "Original speed" : "¾ speed"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-expanded={rehearse}
            onClick={() => {
              if (w.rehearsal) w.stop();
              setRehearse(!rehearse);
            }}
          >
            {rehearse ? "Close bar practice" : "Practise one bar"}
          </Button>
          <span className="self-center text-sm text-text-2" role="status" data-testid="current-mix">
            {w.solo ? "Solo" : "With the band"} · {w.slow ? "¾ speed" : "Original speed"}
          </span>
        </div>
        <ReferenceKeys
          key={draft.take}
          starter={s.starter}
          draft={code}
          keySpec={studyKey(p)}
          onPlayed={() => w.markSupport("keys")}
        />
        {rehearse && (
          <fieldset
            className="flex min-w-0 flex-col gap-2 border-t border-border pt-3"
            aria-label="Practise one bar"
          >
            <p className="text-sm text-text-2">
              {composing ? (
                "Echo the original part, compare both parts alone or hear them with the same backing. In the first bar with the band, imagine your answer before it comes in."
              ) : (
                <>Listen to the {s.part} alone. Tap it into the silent bar, then listen again.</>
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Bar to practise"
                value={w.selectedBar}
                onChange={(e) => w.selectBar(Number(e.target.value))}
                className="rounded-control border border-control-border bg-control px-2 py-1 text-sm text-text"
              >
                {Array.from({ length: w.practiceBars }, (_, i) => (
                  <option key={i} value={i}>
                    Bar {i + 1}
                    {bars?.[i] ? ` · ${bars[i]}` : ""}
                  </option>
                ))}
              </select>
              {playButton("echo", "Echo this bar")}
              {playButton("alternate", composing ? "Original then reply" : "Target then mine", !hasWork)}
              {composing && playButton("backing", "Compare with band", !hasWork)}
            </div>
            {trace && (
              <div className="grid gap-3 pt-1 text-sm text-text-2 sm:grid-cols-2">
                <div className="space-y-1">
                  {playButton("follow", `Follow the ${s.part}`)}
                  <p>
                    In the gap, hear the solo in your head. Count any rests. If you hear two notes, does the
                    second repeat, step or leap? Find the part when the band returns.
                  </p>
                </div>
                <div className="space-y-1">
                  {playButton("rhythm", "Hear my rhythm", !hasWork)}
                  <p>
                    Write the rhythm on one repeated note first. Hear the band, your entries as taps, then
                    both. Where do the taps drift away? Keep the timing as you change one pitch at a time.
                  </p>
                </div>
              </div>
            )}
            {!composing && (
              <p className="text-xs text-text-3">
                Bar practice leaves your code alone. Play both full parts before checking.
              </p>
            )}
          </fieldset>
        )}
      </div>
      <div className="space-y-2">
        <PartEditor
          key={`${draft.take}.${composing}.${refining}.${slot}`}
          label={refining ? "Your holds and rests" : composing ? "Your reply" : `Your ${s.part} part`}
          band={p}
          lint={w.lint}
          code={code}
          spot={w.difference?.draft === code ? (w.difference.spot ?? null) : null}
          onChange={w.edit}
          run={w.run}
          stop={w.stop}
        />
        <div className="text-sm text-text-2" role="status">
          {playing === "pair" && !loading && "Listen for the handoff from the first line to your reply."}
          {rhythmMatched && pitchMiss && "The note starts line up. Keep those beats as you change the pitch."}
          {playing === "pair" || w.issue || w.difference || w.replyChange
            ? null
            : rhythmMatched
              ? "The note starts line up. Listen for the first pitch. Does the next note repeat, go up or go down? Check the whole part when you’re ready."
              : composing
                ? w.combined
                  ? "What changed when the reply came in?"
                  : hasReply
                    ? "Play both to hear your answer in context."
                    : "Edit this copy to try the change above. Play both to hear how it answers the first line."
                : !w.heard
                  ? refining
                    ? "Hear the recording or the marked bar before checking."
                    : "Listen to the whole part once. Then try it in the editor."
                  : !hasWork
                    ? writingBlank || !code.trim()
                      ? "Write one pattern. Leave out the tempo and the backing parts."
                      : "Replace the rest (~) with the sounds you heard."
                    : !w.auditioned
                      ? "Play your part to the end, then check it."
                      : "Ready to compare. Different ways of writing the same music count."}
        </div>
        {w.issue ? (
          <Callout tone="issue" title="Check your pattern">
            {w.issue}
          </Callout>
        ) : (
          w.difference && (
            <Callout
              tone="attention"
              title={where(w.difference.at, p.meter)}
              actions={
                <>
                  {playButton("target-bar", "Hear this bar")}
                  {playButton("mine-bar", "My bar")}
                  {w.difference.pair &&
                    playButton("jump", w.difference.pair.first ? "Compare first notes" : "Compare this jump")}
                </>
              }
            >
              {w.difference.cue}
              {w.difference.pair && (
                <p className="mt-1 text-sm" role="status">
                  {w.pitchStage !== null
                    ? w.pitchStage === 0
                      ? "On piano · Target"
                      : "On piano · My part"
                    : w.difference.pair.first
                      ? "The piano repeats the first note of the recording, then yours."
                      : "On piano, hear the jump from the last note you matched. First the recording’s jump, then yours."}
                </p>
              )}
            </Callout>
          )
        )}
        {!w.difference && w.lastSpot !== null && (
          <div className="flex flex-wrap items-center gap-2 text-sm text-text-2">
            <span>Last check · {where(w.lastSpot, p.meter)}</span>
            {playButton("target-bar", "Hear this bar")}
            {playButton("mine-bar", "My bar", !hasWork)}
          </div>
        )}
        {w.replyChange && (
          <fieldset
            ref={review}
            tabIndex={-1}
            aria-label="Compare the first change"
            className="scroll-mt-4 rounded-control"
          >
            <Callout
              title={`First change · ${where(w.replyChange.at, p.meter)}`}
              actions={
                <>
                  <span className="self-center text-xs text-text-2">{w.solo ? "Solo" : "With the band"}</span>
                  {w.replyChange.at < p.bars && playButton("target-bar", "Original bar")}
                  {w.replyChange.at < w.span.bars && playButton("mine-bar", "Reply bar")}
                </>
              }
            >
              {w.replyChange.at >= p.bars
                ? "Your first line has finished. What does adding another bar do to the ending?"
                : w.replyChange.at >= w.span.bars
                  ? "You ended the reply early. What did you leave out, and why?"
                  : !draft.ownIdea && w.replyChange.observation
                    ? w.replyChange.observation
                    : w.replyChange.cue}
            </Callout>
          </fieldset>
        )}
        {refining && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                loading={w.checking}
                disabled={!checkable}
                onClick={() => void w.checkHolds()}
              >
                Check and keep phrasing
              </Button>
              <Button size="sm" variant="ghost" onClick={w.leaveHolds}>
                Keep my first line
              </Button>
            </div>
            <p className="text-xs text-text-2">
              Try @2 to hold a note for two steps or ~ to leave a rest. Some sounds fade before the written
              hold ends. This extra check leaves your first result unchanged.
            </p>
          </div>
        )}
        {trace && !w.difference && !draft.rhythmLine && (
          <p className="text-sm text-text-2">
            Try the rhythm first. Repeat one note and leave spaces with <code>~</code>. Check the starts, then
            change the pitches in place.
          </p>
        )}
        {matching && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              loading={w.checking}
              disabled={!checkable}
              onClick={() => void w.check()}
            >
              Check my part
            </Button>
            {trace && (
              <Button
                variant="secondary"
                size="sm"
                disabled={!playedPart || (!!w.difference && !pitchMiss) || w.checking || rhythmMatched}
                onClick={() => void w.check("rhythm")}
              >
                Check rhythm only
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              icon={<Lightbulb className="size-4" aria-hidden />}
              aria-expanded={w.showHint}
              onClick={() => openHelp(false)}
            >
              {w.showHint ? "Hide hint" : "Get a hint"}
            </Button>
            <Button
              size="sm"
              variant="link"
              className="ml-auto"
              aria-expanded={w.shown}
              onClick={() => openHelp(true)}
            >
              {w.shown ? "Hide example" : "Show one solution"}
            </Button>
          </div>
        )}
        {trace && draft.rhythmLine && !rhythmMatched && (
          <details className="text-sm text-text-2">
            <summary className="cursor-pointer text-accent">My last matching rhythm</summary>
            <code className="block my-1 whitespace-pre-wrap [overflow-wrap:anywhere]">
              {draft.rhythmLine}
            </code>
            <Button size="sm" variant="link" onClick={() => w.edit(draft.rhythmLine ?? "")}>
              Restore this rhythm
            </Button>
          </details>
        )}
        {w.showHint && (
          <div ref={hint} className="scroll-my-3" data-testid="writing-hint">
            <Callout title="Listen for one thing at a time">
              <p>{s.hint}</p>
              {(s.detail === "cutoff" || s.detail === "gain" || s.detail === "room") && (
                <SoundPattern toolId={s.detail === "cutoff" ? "tb.lpf" : `tb.${s.detail}`} />
              )}
            </Callout>
          </div>
        )}
        {w.shown && (
          <div ref={example} className="scroll-my-3 space-y-1.5 rounded-card bg-surface-2 p-3 text-sm">
            <p>One way to play it</p>
            <code className="block font-mono whitespace-pre-wrap [overflow-wrap:anywhere]">{w.target}</code>
            <p className="text-text-2">
              Your draft stays in the editor. Close this example and try the line from memory.
            </p>
          </div>
        )}
        {!w.guided && matching && (
          <p className="text-xs text-text-2">
            {s.starter.includes("note(")
              ? "Reference keys, the opening cue, Solo, slower playback and bar practice"
              : "Solo, slower playback and bar practice"}{" "}
            count as listening by ear. A hint, solution or correction makes this a guided take.
          </p>
        )}
        {w.guided && matching && (
          <p className="text-xs text-text-2">
            This take is guided. Try another take for an independent check.
          </p>
        )}
        {question && !inLesson && <PracticeQuestion kind={question} stop={w.stop} />}
        {w.recordFailed && (
          <Callout title="Oak couldn’t save your review date" tone="issue">
            <Button variant="link" size="sm" onClick={w.retryRecord}>
              Try again
            </Button>
          </Callout>
        )}
      </div>
      {w.combined && (
        <div className="space-y-2">
          <Reflection note={draft.reflection ?? ""} change={w.reflect} />
          {!w.other && (
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={w.switchReply}>
                Keep A and try B
              </Button>
              <p className="text-sm text-text-2">
                Try a second reply. Both drafts stay in {isDesktopApp() ? "this window" : "this tab"} for this
                take.
              </p>
            </div>
          )}
          {w.other && (
            <p className="text-sm text-text-2">
              Reply {w.other.slot} stays in {isDesktopApp() ? "this window" : "this tab"}. To keep it in
              Studio too, return to this take, choose “Edit reply {w.other.slot}” and save it separately.
            </p>
          )}
        </div>
      )}
      {w.song && (
        <StudioCopy
          projectGoal={projectGoal}
          key={w.song.code}
          song={w.song}
          note={[matchNote, helpHistory, w.revision?.summary, w.combined ? draft.reflection?.trim() : ""]
            .filter(Boolean)
            .join("\n")}
          cue={w.combined ? "Listen to the handoff between your two lines." : s.cue}
          inLesson={inLesson}
          stop={w.stop}
          advance={advance}
          saveLabel={
            w.combined
              ? w.other
                ? `Save first line and reply ${slot} in Studio`
                : "Save both in Studio"
              : "Save my line in Studio"
          }
        />
      )}
      {draft.take === s.lines.length - 1 && (
        <p className="text-sm text-text-2">
          This study has {s.lines.length} takes. Up next is take 1 again. Pick a different study for
          unfamiliar music.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <Button variant="secondary" size="sm" onClick={() => startTake(w.another)} disabled={w.recording}>
          Try another take
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => startTake(w.blank)}
          disabled={w.recording}
          title="Different music, no starting line or listening prompt"
        >
          New take from blank
        </Button>
        {w.undo && (
          <Button
            size="sm"
            variant="link"
            icon={<Undo2 className="size-4" aria-hidden />}
            onClick={() => {
              if (w.undo) startTake(w.undo);
            }}
          >
            Return to last take
          </Button>
        )}
      </div>
    </section>
  );
}
