import type { ListeningRecall } from "@oak/api";
import { Check, Ear, Eye, Headphones, Loader2, Play, RotateCcw, Square, Turtle } from "lucide-react";
import { Fragment, useRef, useState } from "react";
import { practiceTempo, pulseAt } from "../../lib/meter.ts";
import { useApiMutation, useBootstrap } from "../../lib/queries.ts";
import { usePreview } from "../../lib/use-preview.ts";
import { Button } from "../../ui/kit/Button.tsx";
import { Callout } from "../../ui/kit/Controls.tsx";
import { UnitPrint } from "../../ui/prints/UnitPrint.tsx";
import { countIn, countInUnit } from "../count-in.ts";
import { CountChoice, PulseStrip } from "../PulseStrip.tsx";
import { StudioCopy } from "../StudioCopy.tsx";
import { score, solve } from "./score.ts";
import type { Rebuild } from "./types.ts";

type Player = "reference" | "mine" | "band";
export function RebuildPhrase({
  puzzle: p,
  review,
  inLesson,
  advance,
  write,
}: {
  puzzle: Rebuild;
  review: ListeningRecall | undefined;
  inLesson: boolean;
  advance(): void;
  write(): void;
}) {
  // Snapshot at entry. Saving the first attempt updates history while this drawer is still open.
  const day = useBootstrap().data?.day;
  const [recall, setRecall] = useState(!!review);
  const [values, setValues] = useState<string[]>(() => p.slots.map(() => ""));
  const [heard, setHeard] = useState(false);
  const [auditioned, setAuditioned] = useState(false);
  const [solo, setSolo] = useState(false);
  const [slow, setSlow] = useState(false);
  const [helped, setHelped] = useState(review?.result === "retry" && review.lastDay === day);
  const [result, setResult] = useState<"editing" | "checked" | "matched" | "shown">("editing");
  const [beat, setBeat] = useState(0);
  const [count, setCount] = useState("");
  const [countAt, setCountAt] = useState<number | null>(null);
  const record = useApiMutation("listening.record", ["listening.history"]);
  const notify = (kind: "independent" | "guided" | "retry") =>
    record.mutate({ body: { unit: p.unit, result: kind } });
  const awaitingReference = useRef(false);
  // During a recall, only the reference itself is help. A failed load
  // or stopping the count-in leaves the original memory task intact.
  const referenceStarted = () => {
    if (!awaitingReference.current) return;
    awaitingReference.current = false;
    setRecall(false);
    setHelped(true);
    setHeard(false);
    notify("retry");
  };
  const { playing, loading, toggle, stop, error } = usePreview(
    (id) => {
      if (id === "reference") referenceStarted();
      if (id === "mine") setAuditioned(true);
      else setHeard(true);
    },
    (pos) => {
      if (!count || pos >= 1) referenceStarted();
      if (count) setCountAt(countInUnit(pos, p.meter));
      setBeat(count && pos < 1 ? -1 : pulseAt(pos - (count ? 1 : 0), p.meter));
    },
  );
  const playback = useRef<HTMLDivElement>(null);
  const answer = solve(p);
  const line = p.line.split("{{}}");
  const full = values.every(Boolean);
  const miss = values.findIndex((value, i) => value !== answer[i]);
  const slot = p.slots[miss];
  const done = result === "matched" || result === "shown";
  const displayed = result === "shown" ? answer : values;
  const play = (id: Player) => {
    if (playing === id) {
      stop();
      return;
    }
    const song = score(
      p,
      id === "mine" ? displayed : answer,
      id === "band" ? "band" : solo ? "solo" : "full",
      slow,
    );
    awaitingReference.current = recall && id === "reference";
    setCountAt(null);
    setBeat(count ? -1 : 0);
    void toggle({ ...countIn(song, count), id, name: id === "mine" ? "Your version" : p.name });
  };
  const pick = (i: number, value: string) => {
    if (values[i] === value) return;
    if (playing === "mine") stop();
    setValues((prev) => prev.map((v, n) => (n === i ? value : v)));
    setResult("editing");
    setAuditioned(false);
  };
  const check = () => {
    stop();
    if (miss < 0) {
      setResult("matched");
      notify(helped ? "guided" : "independent");
    } else {
      setResult("checked");
      setHelped(true);
      notify("retry");
    }
  };
  const reset = () => {
    stop();
    setResult("editing");
    setRecall(true);
    setSolo(false);
    setAuditioned(false);
    setHeard(false);
    setValues(p.slots.map(() => ""));
    playback.current?.querySelector("button")?.focus();
  };
  return (
    <section aria-label="Rebuild the phrase" className="space-y-4">
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm text-accent">
            <Ear className="size-4" aria-hidden />
            {p.bars} bars · {practiceTempo(slow ? Math.round(p.bpm * 0.75) : p.bpm, p.meter)}
          </p>
          <h3 className="mt-1 text-h1 leading-tight">{p.name}</h3>
          <p className="mt-2 text-text-2">{recall ? p.recall : p.cue}</p>
        </div>
        <UnitPrint
          unit={p.unit.split(".")[0] ?? p.unit}
          className="hidden w-[28%] overflow-hidden rounded-card sm:block"
        />
      </div>
      <div ref={playback} className="space-y-2.5">
        <div className="grid grid-cols-2 gap-3">
          {([recall && playing !== "reference" ? "band" : "reference", "mine"] as const).map((id) => {
            const active = playing === id;
            const Icon = active ? (loading ? Loader2 : Square) : Play;
            const text =
              id === "band"
                ? "Backing only"
                : id === "reference"
                  ? "Reference"
                  : result === "shown"
                    ? "Solution"
                    : "My version";
            return (
              <button
                key={id}
                type="button"
                onClick={() => play(id)}
                aria-pressed={active}
                aria-label={`${active ? "Stop" : "Play"} ${text.toLowerCase()}`}
                disabled={id === "mine" && !full && !done}
                className="flex min-w-0 items-center gap-2 rounded-card border border-control-border px-3 py-3 text-left font-medium hover:border-accent aria-pressed:border-accent aria-pressed:bg-lane-in disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
                  <Icon
                    aria-hidden
                    fill={active && loading ? "none" : "currentColor"}
                    className={active && loading ? "size-4 animate-spin reduced:animate-none" : "size-4"}
                  />
                </span>
                {text}
                {(id !== "mine" ? heard : auditioned && result !== "shown") && (
                  <Check aria-label="Heard" className="ml-auto size-4 shrink-0 text-accent" />
                )}
              </button>
            );
          })}
        </div>
        <PulseStrip bars={p.bars} meter={p.meter} pulse={playing && !loading ? beat : null} />
        <CountChoice
          meter={p.meter}
          value={count}
          change={(v) => {
            stop();
            setCount(v);
          }}
          counting={!!playing && !loading && beat < 0}
          countAt={playing && !loading ? countAt : null}
        />
        <div className="flex flex-wrap gap-2">
          {recall && playing !== "reference" && !done && (
            <Button
              size="sm"
              variant="link"
              disabled={record.isPending}
              icon={<Ear aria-hidden className="size-4" />}
              onClick={() => play("reference")}
            >
              Hear the reference
            </Button>
          )}
          <Button
            size="sm"
            variant={solo ? "primary" : "ghost"}
            aria-pressed={solo}
            onClick={() => {
              stop();
              setSolo(!solo);
            }}
            icon={<Headphones aria-hidden className="size-4" />}
          >
            {recall ? "Solo my part" : `Solo the ${p.part}`}
          </Button>
          <Button
            size="sm"
            variant={slow ? "primary" : "ghost"}
            aria-pressed={slow}
            onClick={() => {
              stop();
              setSlow(!slow);
            }}
            icon={<Turtle aria-hidden className="size-4" />}
          >
            ¾ speed
          </Button>
        </div>
      </div>
      {error && (
        <Callout title="Playback stopped" tone="issue">
          {error}
        </Callout>
      )}
      <div className="space-y-3">
        <p className="text-sm font-medium">
          {done ? "The complete part" : "Fill the gaps in the Strudel line."}
        </p>
        <code className="block rounded-control bg-surface-2 p-3 font-mono text-sm leading-7 whitespace-pre-wrap [overflow-wrap:anywhere]">
          {line.map((piece, i) => (
            <Fragment key={i}>
              {piece}
              {i < displayed.length && (
                <span
                  className={`mx-0.5 inline rounded border px-1.5 py-0.5 ${result === "checked" && i === miss ? "border-issue text-issue" : displayed[i] ? "border-accent/30 bg-lane-in text-accent" : "border-dashed border-text-3 bg-control text-text-2"}`}
                >
                  {displayed[i] || ["①", "②", "③", "④"][i]}
                </span>
              )}
            </Fragment>
          ))}
        </code>
        <p className="text-sm leading-relaxed text-text-2">{p.read}</p>
        {!done && (
          <div className="divide-y divide-border">
            {p.slots.map((s, i) => (
              <fieldset
                key={s.label + i}
                aria-label={s.label}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <span className="flex items-center gap-2 text-sm font-medium">
                  <span className="grid size-6 place-items-center rounded-control bg-surface-2 text-xs tabular-nums">
                    {i + 1}
                  </span>
                  {s.label}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {s.choices.map((value) => (
                    <button
                      type="button"
                      key={value}
                      aria-pressed={value === values[i]}
                      onClick={() => pick(i, value)}
                      className="min-h-8 min-w-12 rounded-control border border-control-border bg-control px-3 py-1 font-mono text-sm break-all hover:border-accent aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-on-accent"
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
        )}
        {!done && (
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              onClick={check}
              disabled={!heard || !auditioned || !full || result === "checked" || record.isPending}
            >
              Check my version
            </Button>
            <Button
              variant="link"
              disabled={!heard || record.isPending}
              onClick={() => {
                stop();
                setResult("shown");
                setHelped(true);
                notify("retry");
              }}
              icon={<Eye className="size-4" aria-hidden />}
            >
              Show solution
            </Button>
          </div>
        )}
        <div role="status" className="text-sm text-text-2 empty:hidden">
          {result === "checked" && slot ? (
            <div className="rounded-control bg-surface-2 p-3">
              <strong className="block text-text">Listen again · {slot.label}</strong>
              {slot.hint}
            </div>
          ) : (
            result === "editing" &&
            (!heard
              ? recall
                ? "Play the backing all the way through. Hearing the reference counts as a guided try."
                : "Play the reference all the way through."
              : !full
                ? "Choose a value for each gap."
                : !auditioned
                  ? "Play your version to the end, then check it."
                  : "Listen again or check your version.")
          )}
        </div>
        {record.isError && (
          <Callout title="Oak couldn’t save your review date" tone="issue">
            <Button
              size="sm"
              variant="link"
              onClick={() => {
                if (record.variables) record.mutate(record.variables);
              }}
            >
              Try again
            </Button>
          </Callout>
        )}
      </div>
      {done && (
        <>
          <div className="space-y-2 border-t border-border pt-4" aria-live="polite">
            <h4 className="font-semibold text-accent">
              {result === "matched" ? "You matched the phrase." : "Here’s how it fits together."}
            </h4>
            {result === "matched" && helped && <p>This was a guided match. Try it from memory next time.</p>}
            <p>{p.why}</p>
            <p className="text-text-2">{p.tryIt}</p>
            {record.data && (
              <p className="text-sm text-text-2">
                Try it from memory on{" "}
                {new Intl.DateTimeFormat(undefined, {
                  weekday: "long",
                  month: "short",
                  day: "numeric",
                  timeZone: "UTC",
                }).format(new Date(record.data.nextDay))}
                .
              </p>
            )}
            <Button
              size="sm"
              variant="link"
              onClick={reset}
              icon={<RotateCcw className="size-4" aria-hidden />}
            >
              Try it with just the band
            </Button>
          </div>
          <Button
            variant="primary"
            onClick={() => {
              stop();
              write();
            }}
          >
            Write a fresh part by ear
          </Button>
          <StudioCopy song={score(p, answer)} cue={p.cue} inLesson={inLesson} stop={stop} advance={advance} />
        </>
      )}
    </section>
  );
}
