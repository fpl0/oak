// The listening and prediction steps share one player. Its readout follows the same clock as the
// roll, so an early Stop, a practice tempo or a shorter loop cannot reveal an explanation early.
import type { ListenEx, PredictEx } from "@oak/api";
import { Check, CodeXml, Ear, Headphones, Play, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "../ui/kit/Button.tsx";
import { UnitPrint } from "../ui/prints/UnitPrint.tsx";
import { regionLabel } from "../workbench/loop-math.ts";
import { useWorkbenchServices } from "../workbench/services.tsx";
import { Workbench, type WorkbenchPlayback } from "../workbench/Workbench.tsx";
import { InlineMd, StepLayout, useStepHost } from "./frame.tsx";
import { ListeningNote } from "./mdx.tsx";

type Item = ListenEx["items"][number];

function LoopGuide({
  controls,
  items,
  selected,
  heard,
  hideCaptions = false,
  onChoose,
  onHeard,
}: {
  controls: WorkbenchPlayback;
  items: Item[];
  selected: number;
  heard: ReadonlySet<number>;
  hideCaptions?: boolean;
  onChoose(n: number): void;
  onHeard(): void;
}) {
  const { oak } = useWorkbenchServices();
  const { clock, playing, busy, toggle, region } = controls;
  const bars = items[selected]?.bars ?? 1;
  const looping = region !== null;
  const partial = looping && (region.from !== 0 || region.bars < bars);
  const done = heard.has(selected);
  const progress = useRef<HTMLDivElement>(null);
  const wasPartial = useRef(false);
  const notify = useRef(onHeard);
  notify.current = onHeard;
  useEffect(() => {
    const line = progress.current;
    if (!line) return;
    line.style.width = done ? "100%" : "0%";
    const resumed = wasPartial.current;
    wasPartial.current = playing && partial;
    if (done || partial || !playing) return;
    const start = resumed && looping ? oak.transport.audibleCycle() : 0;
    let last = -1;
    return clock.subscribe((frame) => {
      // A region wraps its paint position back to its first bar. Read the underlying clock in
      // that case, counting only whole passes after switching from a shorter region.
      if (!frame.playing || last === 100) return;
      const at = looping ? oak.transport.audibleCycle() : frame.audibleCycle;
      const pct = Math.min(100, Math.floor((Math.max(0, at - start) * 100) / bars));
      if (pct === last) return;
      last = pct;
      line.style.width = `${pct}%`;
      if (pct === 100) notify.current();
    });
  }, [selected, bars, done, playing, clock, partial, looping, oak]);

  const many = items.length > 1;
  const count = heard.size;
  const status =
    count === items.length
      ? many
        ? count === 2
          ? "Both heard. Play either one again to compare."
          : "All heard. Play any loop again."
        : "Full loop heard"
      : partial
        ? "Turn off Loop to hear every bar."
        : many
          ? `${count} of ${items.length} heard`
          : playing
            ? "Listening"
            : "Play the full loop";
  return (
    <fieldset className="min-w-0" aria-label="Loops">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm text-text-2">
        <span className="flex items-center gap-2 font-medium text-text">
          <Headphones aria-hidden className="size-4 text-accent" />
          {many ? "Compare the loops" : "Listen closely"}
        </span>
        <span role="status" data-testid="listen-progress">
          {status}
        </span>
      </div>
      <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr))]">
        {items.map((item, n) => {
          const active = selected === n;
          const live = active && playing;
          const complete = heard.has(n);
          const title = many ? `Loop ${n + 1}` : "Loop";
          const span =
            active && partial
              ? `${regionLabel(region)} of ${item.bars}`
              : `${item.bars} ${item.bars === 1 ? "bar" : "bars"}`;
          const caption = item.caption.replace(/^Loop \d+: /i, "");
          const action = live ? "Stop" : complete ? "Replay" : "Play";
          return (
            <button
              type="button"
              key={n}
              className={`relative flex min-w-0 items-center gap-3 overflow-hidden rounded-card border px-4 py-3 text-left hover:bg-control-hover ${active ? "border-accent bg-surface" : "border-border bg-surface-2"}`}
              aria-pressed={live}
              aria-disabled={busy || undefined}
              aria-label={`${action} ${title}, ${span}${complete ? ", heard" : ""}`}
              aria-describedby={hideCaptions ? undefined : `loop-caption-${n}`}
              onClick={busy ? undefined : () => (active ? toggle() : onChoose(n))}
            >
              <span
                className={`flex size-9 shrink-0 items-center justify-center rounded-full ${active ? "bg-accent text-on-accent" : "bg-control text-accent ring-1 ring-control-border"}`}
              >
                {live ? (
                  <Square aria-hidden className="size-3.5 fill-current" />
                ) : (
                  <Play aria-hidden className="size-4 fill-current" />
                )}
              </span>
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-x-2">
                  <span className="font-medium">{many ? title : action}</span>
                  <span className="text-sm text-text-2">{span}</span>
                  {complete && <Check aria-hidden className="size-4 text-accent" />}
                </span>
                {!hideCaptions && (
                  <span
                    id={`loop-caption-${n}`}
                    className="block text-sm leading-snug text-text-2 [overflow-wrap:anywhere]"
                  >
                    <InlineMd text={caption} />
                  </span>
                )}
              </span>
              <span aria-hidden className="absolute inset-x-0 bottom-0 h-1">
                {active && <div ref={progress} className="h-full w-0 bg-accent" />}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function ListenItems() {
  const h = useStepHost();
  const ex = h.exercise as ListenEx;
  const [selected, setSelected] = useState(0);
  const [switched, setSwitched] = useState(false);
  const [heard, setHeard] = useState<ReadonlySet<number>>(() => new Set());
  const [note, setNote] = useState<HTMLDivElement | null>(null);
  // Dictations use the hook again as the transcription target. When no music panels
  // are authored the source must stay out of sight, even on a replay.
  const sourceOnly = !Object.values(h.step.ui.panels).some(Boolean);
  const [byEar, setByEar] = useState(!!ex.recallCue);
  const hidden = sourceOnly || byEar;
  const complete = heard.size === ex.items.length;
  const item = ex.items[selected];
  if (!item) return <StepLayout />;
  return (
    <ListeningNote value={note}>
      <StepLayout
        stage={
          <div className="flex flex-col gap-3" data-by-ear={hidden || undefined}>
            <Workbench
              {...h.workbench}
              band={item.withoutBand ? null : (h.workbench.band ?? null)}
              {...(hidden ? { roll: { ...h.workbench.roll, scaleGuide: "off" as const } } : {})}
              id={`l-${h.step.id.toLowerCase()}-${selected}`}
              code={item.code}
              readOnly
              fullSpan
              loopRequest={{ seq: selected, region: null, resetRegion: true }}
              autoPlay={switched}
              lessonCtx={{ ...h.workbench.lessonCtx, loopBars: item.bars }}
              playbackHeader={(controls) => (
                <>
                  <LoopGuide
                    controls={controls}
                    items={ex.items}
                    hideCaptions={byEar}
                    selected={selected}
                    heard={heard}
                    onChoose={(n) => {
                      setSelected(n);
                      setSwitched(true);
                    }}
                    onHeard={() => {
                      const next = new Set(heard).add(selected);
                      setHeard(next);
                      if (next.size === ex.items.length) h.markDone();
                    }}
                  />
                  {!sourceOnly && (
                    <div
                      className={
                        byEar
                          ? "flex items-center gap-5 rounded-card border border-border bg-surface px-5 py-4"
                          : "flex"
                      }
                    >
                      <div className="min-w-0 flex-1">
                        {byEar && (
                          <div className="mb-3" data-testid="recall-cue">
                            <h3 className="mb-1 font-display text-xl font-semibold">
                              Play it back from memory
                            </h3>
                            <InlineMd
                              text={
                                ex.recallCue ??
                                "Stop the music. Sing or tap the part you followed, then check it against the code."
                              }
                              className="leading-relaxed text-text-2"
                            />
                          </div>
                        )}
                        <Button
                          size="sm"
                          variant={byEar && complete ? "primary" : "link"}
                          icon={
                            byEar ? (
                              <CodeXml aria-hidden className="size-4" />
                            ) : (
                              <Ear aria-hidden className="size-4" />
                            )
                          }
                          onClick={() => setByEar(!byEar)}
                        >
                          {byEar ? "Show Strudel" : "Listen without looking"}
                        </Button>
                      </div>
                      {byEar && (
                        <UnitPrint
                          unit={h.lesson.id.split(".")[0] ?? ""}
                          className="hidden w-[28%] max-w-48 overflow-hidden rounded-card md:block"
                        />
                      )}
                    </div>
                  )}
                  {complete && (!byEar || ex.showObservationByEar) && (
                    <div ref={setNote} className="oak-lesson-prose empty:hidden" />
                  )}
                </>
              )}
            />
          </div>
        }
      />
    </ListeningNote>
  );
}

function answerLabel(ex: PredictEx): string | null {
  if (typeof ex.correct === "number") return String(ex.correct);
  const id = ex.correct?.[0];
  return ex.choices?.find((c) => c.id === id)?.label ?? null;
}

export function PredictionPlayback({
  ex,
  noteRef,
}: {
  ex: PredictEx;
  noteRef(el: HTMLDivElement | null): void;
}) {
  const h = useStepHost();
  const [heard, setHeard] = useState(false);
  const answer = heard && h.mode === "lesson" ? answerLabel(ex) : null;
  const score = h.result?.score;
  return (
    <div className="flex flex-col gap-3" data-testid="predict-outcome">
      <Workbench
        {...h.workbench}
        id={`l-${h.step.id.toLowerCase()}-run`}
        code={ex.code}
        readOnly
        fullSpan
        lessonCtx={{ ...h.workbench.lessonCtx, loopBars: ex.bars }}
        playbackHeader={(controls) => (
          <>
            <LoopGuide
              controls={controls}
              items={[
                {
                  code: ex.code,
                  bars: ex.bars,
                  caption: heard
                    ? "Compare the sound with your prediction."
                    : "Before you continue, play the whole loop to hear how your guess compares.",
                },
              ]}
              selected={0}
              heard={new Set(heard ? [0] : [])}
              onChoose={() => {}}
              onHeard={() => setHeard(true)}
            />
            {answer && (
              <div
                role="status"
                className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-control bg-lane-in px-4 py-3"
                data-testid="prediction-result"
              >
                <span className="font-medium text-accent">
                  {score === undefined
                    ? "What played"
                    : score >= 1
                      ? "You called it"
                      : "Listen for this on the repeat"}
                </span>
                <InlineMd text={answer} />
              </div>
            )}
            {heard && h.mode === "lesson" && <div ref={noteRef} className="oak-lesson-prose empty:hidden" />}
          </>
        )}
      />
    </div>
  );
}
