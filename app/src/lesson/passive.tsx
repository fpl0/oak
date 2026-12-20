// A passive-listen block (wave3.md §10, `ListenEx.passive`; U04.L04): a stream of generated examples from a
// drill family at one level, each named as it plays (`with`) or just after (`after`), with a few beats of
// silence between. Nothing is asked and nothing is recorded (no evidence, no SRS). The chords that set home
// play before the first example and whenever the key changes. The step is done when the stream ends; Continue
// is open all along.
import type { ListenEx, Trial } from "@oak/api";
import { Play, Square } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { getOak, onAudioStop } from "../lib/oak.ts";
import { useMediaQuery } from "../lib/use-media.ts";
import { Button } from "../ui/kit/Button.tsx";
import { WorkbenchClock } from "../workbench/clock.ts";
import { playPlan, stimulusTracks } from "./audio.ts";
import { InlineMd, StepLayout, useStepHost } from "./frame.tsx";
import { familyTrial, hashSeed, openCategories } from "./grading.ts";
import { CodeMusic } from "./music.tsx";
import { namedExamples, type PassiveScene, passiveProgram } from "./passive-plan.ts";
import { coreRank, passiveLabel } from "./rules.ts";

type Passive = NonNullable<ListenEx["passive"]>;

/** The block's examples: seeded by the lesson, the step and the series, so a replay hears the same stream. */
export function passiveTrials(
  p: Passive,
  ownerId: string,
  stepId: string,
  seriesNo: number,
  profile: Parameters<typeof familyTrial>[4],
): Trial[] {
  const here = coreRank(ownerId);
  const cats = openCategories(p.family, ownerId, (l) => {
    const r = coreRank(l);
    return here !== null && r !== null && r < here;
  });
  return Array.from({ length: Math.max(0, p.items) }, (_, i) => {
    const seed = hashSeed(`${ownerId}/${stepId}#${seriesNo}:${i}`);
    return familyTrial(p.family, p.level, null, seed, profile, cats);
  });
}

export function PassiveListenRenderer() {
  const h = useStepHost();
  const ex = h.exercise as ListenEx;
  const p = ex.passive as Passive;
  const trials = useMemo(
    () => passiveTrials(p, h.lesson.id, h.step.id, h.seriesNo, h.env.profile),
    [p, h.lesson.id, h.step.id, h.seriesNo, h.env.profile],
  );
  const [phase, setPhase] = useState<"idle" | "running" | "stopped" | "failed" | "done">("idle");
  const [scene, setScene] = useState<PassiveScene | null>(null);
  const clock = useMemo(() => new WorkbenchClock(), []);
  const stage = useMediaQuery("(min-width: 960px)") && !!ex.items.length;
  const block = useRef<HTMLElement>(null);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  const stop = () => {
    active.current?.abort();
    clock.stop();
    setPhase("stopped");
  };

  const start = async () => {
    active.current?.abort();
    if (!stage && ex.items.length) block.current?.scrollIntoView({ block: "start" });
    const request = new AbortController();
    active.current = request;
    const { signal } = request;
    const unsubscribe = onAudioStop(request, () => {
      clock.stop();
      setPhase("stopped");
    });
    setPhase("running");
    setScene(null);
    let frame = 0;
    try {
      const oak = await getOak();
      if (signal.aborted) return;
      if (!(await oak.unlock())) throw new Error("Audio is suspended");
      // The step's example is a view of the same music. Only items own its playback.
      const openings = await Promise.all(
        ex.items.map(async (item) => {
          const source = await stimulusTracks({
            code: item.code,
            bars: item.bars,
            meter: ex.meter ?? h.env.meter,
            key: ex.key ?? h.env.key,
          });
          if (!source) throw new Error("Missing opening");
          return { bars: item.bars, plan: source.isolate(source.tracks) };
        }),
      );
      if (signal.aborted) return;
      const { scenes, plan } = passiveProgram(openings, trials, p.gapBeats, ex.key ?? h.env.key);
      const playing = await playPlan(plan, signal);
      if (signal.aborted) {
        playing.stop();
        return;
      }
      signal.addEventListener("abort", playing.stop, { once: true });
      // Follow the audio clock, including after a background tab resumes. Loading
      // and the key-setting chords must never announce an example early.
      let index = -1;
      const update = () => {
        if (signal.aborted || playing.interrupted) return;
        const sec = oak.ctx.currentTime - playing.startAt - (oak.ctx.outputLatency || 0);
        let next = scenes[index + 1];
        while (next && next.at <= sec) {
          index++;
          setScene(next);
          next = scenes[index + 1];
        }
        const current = scenes[index];
        if (current?.kind === "opening") clock.tick((sec - current.at) / current.barSec);
        else clock.stop();
        frame = requestAnimationFrame(update);
      };
      update();
      await playing.done;
      signal.removeEventListener("abort", playing.stop);
      if (signal.aborted) return;
      if (playing.interrupted) {
        setPhase("stopped");
        return;
      }
      setScene(scenes.at(-1) ?? null);
      setPhase("done");
      h.markDone();
    } catch {
      if (!signal.aborted) setPhase("failed");
    } finally {
      cancelAnimationFrame(frame);
      unsubscribe();
      if (active.current === request) {
        active.current = null;
        clock.stop();
      }
    }
  };

  const running = phase === "running";
  const opening = !scene || scene.kind === "opening" ? ex.items[scene?.index ?? 0] : null;
  const shown = trials.slice(0, namedExamples(scene, p.reveal));
  const at = scene && (scene.kind === "pair" || scene.kind === "gap") ? scene.index : -1;
  const name = shown[at];
  const progress =
    phase === "stopped" || phase === "failed"
      ? "Stopped"
      : phase === "idle"
        ? `${opening ? "Opening and " : ""}${trials.length} examples`
        : opening
          ? "Opening example"
          : !scene
            ? "Getting ready…"
            : scene.kind === "cue"
              ? "Setting the key…"
              : `${at + 1} of ${trials.length}${name && running ? ` · ${passiveLabel(name)}` : ""}`;
  const panel = (
    <section
      ref={block}
      aria-label="Listening block"
      className="mx-auto flex w-full max-w-[56rem] flex-col gap-3"
      data-testid="passive"
      data-reveal={p.reveal}
      data-items={trials.length}
    >
      <p className="text-sm text-text-2">
        {p.reveal === "with"
          ? "Just listen. Each example is named as it plays."
          : "Just listen. Name each one silently. Oak names it just after."}{" "}
        Nothing here is marked.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="primary"
          icon={
            running ? <Square aria-hidden className="size-3.5" /> : <Play aria-hidden className="size-4" />
          }
          onClick={() => (running ? stop() : void start())}
          data-testid="passive-play"
        >
          {running
            ? "Stop"
            : phase === "done"
              ? "Play it again"
              : phase === "idle"
                ? "Start listening"
                : "Start again"}
        </Button>
        <span className="text-sm text-text-2" role="status" aria-atomic="true" data-testid="passive-progress">
          {progress}
        </span>
      </div>
      {opening && (
        <section
          className="flex min-w-0 flex-col gap-2"
          aria-label="Opening example"
          data-testid="passive-opening"
        >
          <p className="text-sm text-text-2">
            <InlineMd text={opening.caption} />
          </p>
          {h.step.ui.panels.roll && (
            <CodeMusic
              code={opening.code}
              bars={opening.bars}
              view="roll"
              label="Opening example"
              playbackClock={clock}
            />
          )}
          {h.step.example?.code === opening.code && h.step.ui.panels.roll && (
            <details className="text-sm text-text-2">
              <summary className="cursor-pointer">Opening code</summary>
              <pre className="overflow-x-auto text-xs">{opening.code}</pre>
            </details>
          )}
        </section>
      )}
      <ol className="flex flex-col gap-1" aria-label="Heard so far" data-testid="passive-names">
        {shown.map((t, i) => (
          <li
            key={`${t.seed}-${i}`}
            aria-current={running && i === at ? "true" : undefined}
            className={`rounded-control px-2 py-1 text-sm ${running && i === at ? "bg-lane-in font-medium" : "text-text-2"}`}
          >
            <span className="mr-2 font-mono text-text-3">{i + 1}.</span>
            {passiveLabel(t)}
          </li>
        ))}
      </ol>
      {phase === "failed" && (
        <p role="status" className="text-sm text-issue">
          Playback stopped. Press Start again to retry.
        </p>
      )}
      {phase === "done" && (
        <p role="status" className="text-sm text-text-2" data-testid="passive-done">
          That's the block. Continue when you're ready.
        </p>
      )}
    </section>
  );
  return stage ? <StepLayout stage={panel} /> : <StepLayout answer={panel} />;
}
