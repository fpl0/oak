import { ArrowRight, Check, Play, Square } from "lucide-react";
import { Activity, useState } from "react";
import { countedMeter, meterWithCount, practiceTempo } from "../lib/meter.ts";
import { usePreview } from "../lib/use-preview.ts";
import { countIn, counts } from "../listen/count-in.ts";
import { quietContrast } from "../listen/quiet.ts";
import { Button } from "../ui/kit/Button.tsx";
import { useVoice } from "../voice/use-voice.ts";
import { CountAlong } from "./CountAlong.tsx";
import { GENERAL_SUBJECT, type TutorSubject } from "./context.ts";
import { EarTransfer } from "./EarTransfer.tsx";
import {
  type Contrast,
  contrasts,
  earCode,
  earTempo,
  type Topic,
  topics,
  type Version,
} from "./ear-examples.ts";
import { forSketch, meterTopic, type PracticeSketch, practiceTarget, startingTopic } from "./ear-practice.ts";

type Side = "A" | "B";
// Spoken pitches already use A–G. Give examples numbers so a reference to
// "the note B" can never be taken as the second listening option.
const loopNumber = { A: 1, B: 2, C: 3 } as const;

function Pair({
  entry,
  target,
  writeByEar,
  returning,
  onQuestion,
}: {
  writeByEar(): void;
  returning: boolean;
  entry: Contrast;
  target: string | null;
  onQuestion?: (text: string) => void;
}) {
  const [answer] = useState<Side>(() => (Math.random() < 0.5 ? "A" : "B"));
  const [heard, setHeard] = useState<Set<string>>(() => new Set());
  const [guess, setGuess] = useState<Side | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [slow, setSlow] = useState(false);
  const meter = entry.meter ?? "4/4";
  const grouping = counts(meter)[0] ?? [];
  const [lead, setLead] = useState(false);
  const [tick, setTick] = useState(-1);
  const player = usePreview(
    (id) => setHeard((prev) => new Set([...prev, id])),
    (pos) => setTick(Math.floor(pos * countedMeter(meter).num)),
  );
  const audible = !!player.playing && !player.loading;
  const ready = heard.has("A") && heard.has("B");
  const bpm = earTempo(entry, slow);
  const bars = entry.bars ?? 1;

  function audition(side: Side | "C") {
    const version: Version = side === "C" ? 2 : side === answer ? 1 : 0;
    const code = earCode(entry, version, slow);
    const active = player.playing === side;
    const done = heard.has(side);
    return (
      <div key={side} className="flex min-w-0 flex-col gap-1.5">
        <Button
          className="w-full"
          variant={active ? "primary" : "secondary"}
          icon={
            active ? <Square aria-hidden className="size-3.5" /> : <Play aria-hidden className="size-3.5" />
          }
          onClick={() => {
            setTick(-1);
            void player.toggle(
              countIn(
                {
                  id: side,
                  name: `${entry.title} · Loop ${loopNumber[side]}`,
                  code,
                  bpm,
                  meter,
                  bars,
                },
                lead ? grouping.join("+") : "",
              ),
            );
          }}
        >
          {active ? (player.loading ? "Cancel" : "Stop") : done ? "Replay" : "Play"} loop {loopNumber[side]}
          {done && !active && <Check aria-label="heard" className="size-3.5" />}
        </Button>
        {revealed && (side !== "C" || done) && (
          <code
            className="block rounded-control bg-surface-2 p-2 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all text-text"
            data-score={side}
          >
            {code}
          </code>
        )}
      </div>
    );
  }
  function choose(side: Side) {
    if (side === answer) setRevealed(true);
    setGuess(side);
  }
  return (
    <div className="flex flex-col gap-3 text-sm text-text-2">
      <p className="font-medium text-text">{entry.question}</p>
      <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
        <span>
          {bars === 1 ? "One bar" : `${bars} bars`} · {practiceTempo(bpm, entry.meter)}
        </span>
        <Button
          size="sm"
          variant="ghost"
          aria-pressed={slow}
          onClick={() => {
            player.stop();
            setSlow(!slow);
          }}
        >
          {slow ? "Return to full speed" : "Slow to 75%"}
        </Button>
      </div>
      <CountAlong
        meter={meter}
        bars={bars}
        tick={audible ? tick : -1}
        lead={lead}
        change={(next) => {
          player.stop();
          setLead(next);
        }}
      />
      <div className={revealed ? "flex flex-col gap-2" : "grid grid-cols-2 gap-2"}>
        {audition("A")}
        {audition("B")}
      </div>
      {player.error && (
        <p role="alert" className="text-sm text-danger">
          {player.error}
        </p>
      )}
      {!revealed && (
        <>
          <p role="status" className="text-xs">
            {ready
              ? "Choose the one that fits."
              : heard.size
                ? "Listen to the other version all the way through."
                : "Hear both loops all the way through before you choose."}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {(["A", "B"] as const).map((side) => (
              <Button key={side} disabled={!ready} onClick={() => choose(side)}>
                I hear it in loop {loopNumber[side]}
              </Button>
            ))}
          </div>
          {guess && (
            <div role="status" className="flex flex-col gap-1 rounded-control bg-surface-2 p-3">
              <strong className="text-text">Listen once more</strong>
              <p>{entry.cue}</p>
            </div>
          )}
          {ready && (
            <Button size="sm" variant="link" className="self-start" onClick={() => setRevealed(true)}>
              Show the two patterns
            </Button>
          )}
        </>
      )}
      {revealed && (
        <>
          <div role="status">
            <p className="mb-1 font-medium text-text">
              {guess === answer
                ? `You heard it in loop ${loopNumber[answer]}.`
                : `Listen for it in loop ${loopNumber[answer]}.`}
            </p>
            <p>{entry.explain}</p>
          </div>
          <div className="flex flex-col gap-2 rounded-control border border-border p-3">
            <p className="font-medium text-text">Predict the third loop</p>
            <p>{entry.predict}</p>
            {audition("C")}
          </div>
          {heard.has("C") && (
            <>
              <p>
                <strong className="font-medium text-text">Try it yourself. </strong>
                {entry.transfer}
              </p>
              <Button size="sm" onClick={writeByEar}>
                {returning ? "Return to my writing" : "Write a fresh loop by ear"}
              </Button>
            </>
          )}
          {target && <p>{target}</p>}
          {onQuestion && (
            <Button
              size="sm"
              icon={<ArrowRight aria-hidden className="size-3.5" />}
              onClick={() =>
                onQuestion(
                  `I compared two Strudel patterns by ear. ${entry.explain} What is one small way I could try this in my music?`,
                )
              }
            >
              Draft a follow-up question
            </Button>
          )}
        </>
      )}
    </div>
  );
}

export function EarPractice({
  subject = GENERAL_SUBJECT,
  sketch,
  onQuestion,
}: {
  subject?: TutorSubject;
  sketch?: PracticeSketch;
  onQuestion?: (text: string) => void;
}) {
  const quiet = useVoice().quiet.quiet;
  const [attempt, setAttempt] = useState(0);
  const [write, setWrite] = useState(false);
  const [selected, setTopic] = useState<Topic | null>(null);
  const [writing, keepWriting] = useState<Array<{ topic: Topic; bpm: number }>>([]);
  const suggested = sketch
    ? (meterTopic(sketch.meter) ?? (sketch.firstNotes ? "U02" : "U07"))
    : startingTopic(subject);
  const topic = selected ?? suggested;
  const original = contrasts[topic];
  const adjusted = forSketch(original, sketch);
  const matched = adjusted !== original;
  const meter = sketch?.meter ?? subject.editor?.meter;
  const elsewhere = meter != null && ((original as Contrast).meter ?? "4/4") !== meter;
  const saved = writing.find((w) => w.topic === topic);
  const entry = elsewhere && saved ? { ...original, bpm: saved.bpm } : adjusted;
  const select = (next: Topic, toWrite = write) => {
    setTopic(next);
    if (toWrite) {
      keepWriting((prev) => [
        {
          topic: next,
          bpm:
            meter && ((contrasts[next] as Contrast).meter ?? "4/4") !== meter
              ? (prev.find((w) => w.topic === next)?.bpm ?? earTempo(contrasts[next]))
              : earTempo(forSketch(contrasts[next], sketch)),
        },
        ...prev.filter((w) => w.topic !== next),
      ]);
      setWrite(true);
    }
  };
  const last = writing.find((w) => w.topic !== topic);
  const meterLabel = (t: Topic) => meterWithCount(countedMeter((contrasts[t] as Contrast).meter ?? "4/4"));
  return (
    <section
      className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3"
      aria-label="Ear practice"
      data-testid="ear-practice"
    >
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        <span>{write ? "Choose a listening skill" : "Compare two loops"}</span>
        <select
          value={topic}
          onChange={(e) => select(e.target.value as Topic)}
          className="h-9 w-full min-w-0 rounded-control border border-control-border bg-control px-2 text-sm text-text"
        >
          {topics.map((t) => (
            <option key={t} value={t}>
              {(contrasts[t] as Contrast).meter ? `${meterLabel(t)} · ` : ""}
              {contrasts[t].title}
            </option>
          ))}
        </select>
        <span className="text-xs font-normal text-text-3">
          {sketch &&
            (matched
              ? "At your sketch tempo. "
              : elsewhere && saved
                ? "At your previous tempo. "
                : "At the exercise tempo. ")}
          Local practice. No tutor messages or grades.
        </span>
      </label>
      {elsewhere && topic !== suggested && ((contrasts[suggested] as Contrast).meter ?? "4/4") === meter && (
        <Button size="sm" className="self-start" onClick={() => select(suggested)}>
          Practise {meterLabel(suggested)} from your{" "}
          {sketch || subject.thread.subjectKind === "sketch" ? "sketch" : "music"}
        </Button>
      )}
      <fieldset className="m-0 flex flex-wrap gap-1 border-0 p-0" aria-label="Practice by ear">
        <Button
          size="sm"
          variant={!write ? "primary" : "secondary"}
          aria-pressed={!write}
          onClick={() => setWrite(false)}
        >
          Compare
        </Button>
        <Button
          size="sm"
          variant={write ? "primary" : "secondary"}
          aria-pressed={write}
          onClick={() => select(topic, true)}
        >
          Write by ear
        </Button>
      </fieldset>
      <Activity mode={!write ? "visible" : "hidden"}>
        <Pair
          key={`${topic}-${attempt}`}
          entry={quiet ? quietContrast(entry) : entry}
          target={topic === suggested ? practiceTarget(subject) : null}
          writeByEar={() => select(topic, true)}
          returning={!!saved}
          {...(onQuestion ? { onQuestion } : {})}
        />
        <Button variant="link" size="sm" className="self-start" onClick={() => setAttempt((n) => n + 1)}>
          Try this pair again
        </Button>
      </Activity>
      {last && (
        <Button size="sm" variant="link" className="self-start" onClick={() => select(last.topic, true)}>
          Resume {meterLabel(last.topic)} · {contrasts[last.topic].title}
        </Button>
      )}
      {writing.map((w) => (
        <Activity key={w.topic} mode={write && w.topic === topic ? "visible" : "hidden"}>
          <EarTransfer
            topic={w.topic}
            bpm={w.topic === topic ? earTempo(entry) : w.bpm}
            {...(onQuestion ? { onQuestion } : {})}
          />
        </Activity>
      ))}
    </section>
  );
}
