// Optional, private practice. Compare one unfamiliar loop, then answer
// it with a new musical idea. Studio can offer an explicit, undoable second bar.
import type { WritingSupport } from "@oak/api";
import { Activity, useContext, useEffect, useRef, useState } from "react";
import { practiceTempo, pulseAt } from "../lib/meter.ts";
import { usePreview } from "../lib/use-preview.ts";
import { countIn, countInUnit } from "../listen/count-in.ts";
import { CountChoice, PulseStrip } from "../listen/PulseStrip.tsx";
import { ReferenceKeys } from "../listen/ReferenceKeys.tsx";
import { usePracticeCopy } from "../listen/use-practice-copy.ts";
import { checkPhrase } from "../listen/write/check.ts";
import { type Difference, where } from "../listen/write/compare.ts";
import { FirstDraft, useFirstRevision } from "../listen/write/FirstDraft.tsx";
import { rehearseBar, studyKey, writingSong } from "../listen/write/phrase.ts";
import { Reflection } from "../listen/write/Reflection.tsx";
import { ReplyLength, usePlayAfterCount, useReplyLength } from "../listen/write/ReplyLength.tsx";
import { barCount } from "../listen/write/reply-length.ts";
import { revisionHelp, supportSummary } from "../listen/write/support.ts";
import { studioLint } from "../studio/model.ts";
import { PracticeBar, PracticeBarContext } from "../studio/PracticeBar.tsx";
import { SketchCopy } from "../studio/SketchCopy.tsx";
import type { StarterSong } from "../studio/templates.ts";
import { Button } from "../ui/kit/Button.tsx";
import type { Topic } from "./ear-examples.ts";
import { transferOf } from "./ear-transfer.ts";

type Exercise = ReturnType<typeof transferOf>;
type Clip = "target" | "mine" | "both" | "revision";
type Outcome = { diff: Difference | null };

function KeepReply({
  song,
  cue,
  history,
  note,
  stop,
}: {
  song: StarterSong;
  cue: string;
  history: string;
  note: string;
  stop(): void;
}) {
  const copy = usePracticeCopy(song);
  const destination = useContext(PracticeBarContext) ? "in a new sketch" : "in Studio";
  const body = { ...copy, note: [copy.note, history, note.trim()].filter(Boolean).join("\n") };
  return (
    <SketchCopy
      body={body}
      bars={song.bars}
      cue={cue}
      about={song.about}
      hint={song.hint}
      inLesson
      stop={stop}
      saveLabel={`Save both lines${note.trim() ? " and my note" : ""} ${destination}`}
    />
  );
}
function Attempt({
  exercise,
  take,
  onQuestion,
}: {
  exercise: Exercise;
  take: number;
  onQuestion?: (text: string) => void;
}) {
  const { band, study, start } = exercise;
  const [line, setLine] = useState(start);
  const [original, setOriginal] = useState<string | null>(null);
  const [firstPlay, setFirst] = useState<{ line: string; supports: WritingSupport[] }>();
  const first = firstPlay?.line;
  const [aids, setAids] = useState<WritingSupport[]>([]);
  const [firstMatch, setFirstMatch] = useState<WritingSupport[]>();
  const [backup, setBackup] = useState<string | null>(null);
  const [heard, setHeard] = useState(false);
  const [played, setPlayed] = useState(false);
  const [count, setCount] = useState("");
  const [unit, setUnit] = useState<number | null>(null);
  const [beat, setBeat] = useState(0);
  const [slow, setSlow] = useState(false);
  const [clue, setClue] = useState(false);
  const [seen, setSeen] = useState(false);
  const [tried, setTried] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [issue, setIssue] = useState("");
  const [busy, setBusy] = useState(false);
  const [reflection, reflect] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const pending = useRef<AbortController | null>(null);
  const reply = original !== null;
  const meter = band.meter ?? "4/4";
  const lint = studioLint(new Set(), meter, studyKey(band));
  const reference = original ?? study.lines[take] ?? start;
  const used = (aid: WritingSupport) => {
    if (!reply && !firstMatch) setAids((prev) => (prev.includes(aid) ? prev : [...prev, aid]));
  };
  const player = usePreview(
    (id) => {
      if (id === "target") setHeard(true);
      if (id === "mine" || id === "both") setPlayed(true);
    },
    (pos) => {
      if (count) setUnit(countInUnit(pos, meter));
      setBeat(count && pos < 1 ? -1 : pulseAt(pos - (count ? 1 : 0), meter));
    },
  );
  useEffect(() => {
    if (
      player.playing === "target" &&
      !player.loading &&
      player.bar >= Number(!!count) &&
      slow &&
      !firstMatch
    )
      setAids((prev) => (prev.includes("slow") ? prev : [...prev, "slow"]));
  }, [player.playing, player.loading, player.bar, count, slow, firstMatch]);
  const result = outcome?.diff;
  const matched = outcome?.diff === null && !reply;
  const revision = useFirstRevision(band, study, lint, first, original ?? (matched ? line : null));
  useEffect(() => {
    if (played && !reply && !firstPlay && line.trim() !== start && line.trim() !== study.starter)
      setFirst({ line, supports: aids });
  }, [played, reply, firstPlay, line, start, study.starter, aids]);
  const helpHistory = revision ? revisionHelp(firstPlay?.supports, firstMatch) : null;
  const summary = supportSummary(firstMatch, "loop");
  const span = useReplyLength(band, study, lint, reply ? line : null);
  const canCompare = played && heard && !busy && span.ready;
  const pair = () => writingSong(band, study, reference, { reply: line, replyBars: span.bars });
  useEffect(
    () => () => {
      pending.current?.abort();
      pending.current = null;
      setBusy(false);
    },
    [],
  );
  const shortcut = usePlayAfterCount(span, () => play("mine"));
  const reset = (keepTarget = false) => {
    shortcut.clear();
    pending.current?.abort();
    pending.current = null;
    if (!keepTarget || player.playing !== "target") player.stop();
    player.clearError();
    setIssue("");
    setBusy(false);
  };
  const write = (value: string) => {
    reset(true);
    setPlayed(false);
    setLine(value);
    setOutcome(null);
  };
  const replace = (text: string) => {
    setBackup(line);
    write(text);
    input.current?.focus();
    const rest = text.indexOf('"~"');
    if (rest >= 0) input.current?.setSelectionRange(rest + 1, rest + 2);
  };
  const play = (id: Clip) => {
    if (id !== "target" && id !== "revision" && !span.ready) return;
    if (player.playing === id) {
      player.stop();
      return;
    }
    reset();
    try {
      const song =
        id === "revision" && first && revision
          ? rehearseBar(band, study, first, revision.bar, slow, original ?? line)
          : writingSong(
              id === "mine" && reply ? { ...band, bars: span.bars } : band,
              study,
              id === "mine" ? line : reference,
              {
                slow,
                ...(id === "both" ? { reply: line, replyBars: span.bars } : {}),
              },
            );
      setBeat(count ? -1 : 0);
      setUnit(null);
      void player.toggle({ ...countIn(song, count), lint, id });
    } catch (e) {
      setIssue(e instanceof Error ? e.message : "Check the line and try again.");
    }
  };
  const compare = async () => {
    reset();
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    try {
      const diff = await checkPhrase(
        band,
        study,
        lint,
        reference,
        line,
        reply ? "reply" : "match",
        controller.signal,
        span.bars,
      );
      if (controller.signal.aborted) return;
      if (!matched && !reply) {
        setTried(true);
        if (diff) used("correction");
        else setFirstMatch((prev) => prev ?? aids);
      }
      setOutcome({ diff });
    } catch (e) {
      if (!controller.signal.aborted)
        setIssue(e instanceof Error ? e.message : "Try playing that line again.");
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  };
  const clip = (id: Clip, label: string) => {
    const active = player.playing === id;
    return (
      <Button
        size="sm"
        variant={active ? "primary" : "secondary"}
        disabled={busy || ((id === "mine" || id === "both") && (!line.trim() || !span.ready))}
        onClick={() => play(id)}
      >
        {active ? (player.loading ? "Cancel" : "Stop") : label}
      </Button>
    );
  };
  return (
    <section
      className="flex flex-col gap-3 text-sm text-text-2"
      aria-label="Write by ear"
      data-testid="ear-transfer"
    >
      <p className="font-medium text-text">{reply ? study.reply : study.cue}</p>
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="text-xs">
          {reply ? `First line · ${barCount(band.bars)}` : band.bars === 1 ? "One bar" : barCount(band.bars)}{" "}
          · {practiceTempo(Math.round(band.bpm * (slow ? 0.75 : 1)), meter)}
        </span>
        <Button
          size="sm"
          variant="ghost"
          aria-pressed={slow}
          onClick={() => {
            reset();
            setSlow(!slow);
          }}
        >
          {slow ? "Return to full speed" : "Slow to 75%"}
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <CountChoice
          meter={meter}
          value={count}
          change={(selection) => {
            reset();
            setCount(selection);
          }}
          counting={!!player.playing && !player.loading && beat < 0}
          countAt={player.playing && !player.loading ? unit : null}
        />
      </div>
      <ReferenceKeys
        starter={study.starter}
        draft={line}
        keySpec={studyKey(band)}
        onPlayed={() => used("keys")}
      />
      {reply && (
        <ReplyLength
          span={span}
          onChange={() => {
            reset();
            setPlayed(false);
            setOutcome(null);
          }}
        />
      )}
      <PulseStrip
        bars={
          player.playing === "revision"
            ? 2
            : player.playing === "both"
              ? band.bars + span.bars
              : player.playing === "mine"
                ? span.bars
                : band.bars
        }
        meter={meter}
        pulse={player.playing && !player.loading && beat >= 0 ? beat : null}
        blind={!count}
      />
      <div className="flex flex-wrap gap-2">
        {clip("target", reply ? "First line" : heard ? "Replay loop" : "Hear new loop")}
        {clip("mine", reply ? "Play reply" : "Play mine")}
        {reply && clip("both", "Play both")}
      </div>
      {reply && summary && <p className="text-xs">First match · {summary}</p>}
      {first && revision && (
        <FirstDraft
          first={first}
          match={original ?? line}
          revision={revision}
          stop={player.stop}
          history={helpHistory}
        >
          {clip("revision", "First draft then match")}
        </FirstDraft>
      )}
      {reply && (
        <details className="break-words">
          <summary className="cursor-pointer">Your first line</summary>
          <code className="mt-1 block whitespace-pre-wrap break-all">{original}</code>
        </details>
      )}
      <label className="flex flex-col gap-1">
        <span className="font-medium text-text">{reply ? "Your reply" : "Your Strudel line"}</span>
        <textarea
          className="min-h-24 w-full resize-y rounded-control border border-control-border bg-control px-2 py-2 font-mono text-sm break-all text-text"
          ref={input}
          rows={Math.min(7, Math.max(3, Math.ceil(line.length / 25) + 1))}
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="off"
          value={line}
          onChange={(e) => write(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.stopPropagation();
              shortcut.run();
            }
          }}
        />
      </label>
      <div className="flex flex-wrap gap-1.5">
        {!reply && (
          <Button size="sm" variant="link" onClick={() => replace(line === start ? study.starter : start)}>
            {line === start ? "Start with a rest" : "Restore starter"}
          </Button>
        )}
        {backup !== null && backup !== line && (
          <Button size="sm" variant="link" onClick={() => replace(backup)}>
            Restore my line
          </Button>
        )}
        {!reply && !clue && !matched && (
          <Button
            size="sm"
            variant="link"
            onClick={() => {
              setClue(true);
              used("tip");
            }}
          >
            Listening tip
          </Button>
        )}
      </div>
      {clue && !reply && !matched && <p>{study.hint}</p>}
      {(issue || player.error) && (
        <p role="alert" className="text-danger">
          {issue || player.error}
        </p>
      )}
      {!matched && (
        <Button size="sm" disabled={!canCompare} loading={busy} onClick={() => void compare()}>
          {reply ? "What changed?" : "Check by ear"}
        </Button>
      )}
      <div role="status" className="space-y-1">
        {matched ? (
          <p className="text-text">
            {seen
              ? "You played the example. Try the other loop with the notes hidden."
              : clue
                ? "You found the line with a listening tip."
                : firstMatch?.includes("correction")
                  ? "You matched the loop after a correction. Try the other loop by ear."
                  : "The pattern matches. Can you play it again from memory?"}
          </p>
        ) : result ? (
          <>
            <p className="font-medium text-text">{where(result.at, meter)}</p>
            <p>{result.cue}</p>
          </>
        ) : reply && outcome ? (
          <p>These sound alike on this check. Try moving one beat or changing one pitch.</p>
        ) : !played || !heard ? (
          <p className="text-xs">
            {reply
              ? "Write an answer to your first line. Play both to hear the exchange."
              : "Listen to the loop and play your line to the end before checking."}
          </p>
        ) : null}
      </div>
      {!reply && tried && !matched && !seen && (
        <Button
          variant="link"
          size="sm"
          onClick={() => {
            setSeen(true);
            used("example");
          }}
        >
          Show one way to play it
        </Button>
      )}
      {seen && !reply && (
        <div className="space-y-2">
          <code className="block rounded-control bg-surface-2 p-2 text-xs whitespace-pre-wrap break-all">
            {reference}
          </code>
          <p>Try playing it yourself. A second loop is ready when you want a blind attempt.</p>
        </div>
      )}
      {matched && (
        <Button
          onClick={() => {
            reset();
            setOriginal(line);
            setPlayed(false);
            setBackup(null);
            setOutcome(null);
            input.current?.focus();
          }}
        >
          Write a reply
        </Button>
      )}
      {played &&
        heard &&
        span.ready &&
        (reply ? span.bars === 1 : band.bars === 1 && line.trim() !== start) && (
          <PracticeBar line={line} meter={meter} reply={reply} stop={player.stop} />
        )}
      {reply && result && result.issue !== "silent" && span.ready && (
        <>
          <Reflection note={reflection} change={reflect} />
          <KeepReply
            song={pair()}
            note={reflection}
            cue={study.reply}
            history={[`Ear practice · First match · ${summary}`, helpHistory, revision?.summary]
              .filter(Boolean)
              .join("\n")}
            stop={player.stop}
          />
          <details>
            <summary className="cursor-pointer rounded-control text-link">See the arrangement</summary>
            <code className="block whitespace-pre-wrap break-all py-2 text-xs">{pair().code}</code>
          </details>
        </>
      )}
      {onQuestion && (result || tried || clue) && (
        <Button
          variant="link"
          size="sm"
          onClick={() =>
            onQuestion(
              reply
                ? `I wrote an answer to a new loop in “${study.name}”.${reflection.trim() ? ` My note: ${reflection.trim()}` : ""} What should I listen for as I revise it?`
                : `I’m practising “${study.name}” on a separate loop. ${result ? `My first difference was at ${where(result.at, meter)}. ` : ""}Give me a listening exercise without showing the notes.`,
            )
          }
        >
          {reply && reflection.trim() ? "Draft a question with my note" : "Draft a follow-up question"}
        </Button>
      )}
      <p className="text-xs">
        Your drafts stay here when you switch loops or topics. Save your music before leaving this page.
      </p>
    </section>
  );
}

export function EarTransfer({
  topic,
  bpm,
  onQuestion,
}: {
  topic: Topic;
  bpm: number;
  onQuestion?: (text: string) => void;
}) {
  const [first] = useState(() => (Math.random() < 0.5 ? 0 : 1));
  const [second, setSecond] = useState(false);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
        <span className="font-medium text-text">{second ? "New loop 2" : "New loop 1"}</span>
        <Button variant="link" size="sm" onClick={() => setSecond(!second)}>
          {second ? "Return to loop 1" : "Try another loop"}
        </Button>
      </div>
      {[first, 1 - first].map((take, i) => (
        <Activity key={take} mode={Number(second) === i ? "visible" : "hidden"}>
          <Attempt
            exercise={transferOf(topic, take, bpm)}
            take={take}
            {...(onQuestion ? { onQuestion } : {})}
          />
        </Activity>
      ))}
    </div>
  );
}
