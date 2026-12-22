// Sing steps (contracts §8, ux §4.3; wave3.md §10): sung degree patterns, echo and sight-singing. The targets
// are shown with their labels (numbers, or syllables with the number kept), "Hear it" plays the reference, the
// take hears what sets home and the count-in first (an echo hears the target; a sight-sing never does before
// the take, and Oak plays it after), and after the take each target says how it went, in words. In Quiet mode
// (server state) or without a mic the step is its fallback: "hear it in your head, then press Space", or an
// identify equivalent. Singing never gates anything: Continue is always open here.
import type { Degree, SingEx, StepDef, Trial } from "@oak/api";
import { Ear, MicOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AnswerEnvProvider } from "../answers/env.tsx";
import type { AnswerSpecOf, AnswerValue, SungSummary } from "../answers/types.ts";
import { SingNoteStatus } from "../answers/widgets/SingCapture.tsx";
import { TrialStaff } from "../drills/TrialVisual.tsx";
import { useHotkeys } from "../ui/keys/KeymapProvider.tsx";
import { Button } from "../ui/kit/Button.tsx";
import { Chip, Kbd } from "../ui/kit/basics.tsx";
import { RecheckHint } from "../voice/panels.tsx";
import { playStimulus } from "./audio.ts";
import { CheckButton, quietIn, StepFeedback, useCheck } from "./check.tsx";
import { awaitVoiceCue } from "./cue-plan.ts";
import { answerFeedback } from "./feedback.ts";
import { StepLayout, useStepHost } from "./frame.tsx";
import {
  AnswerWidgetHost,
  type InputRuntime,
  inputResponse,
  StimulusView,
  useAnswerEnvFor,
} from "./inputs.tsx";
import { leadSheetOf } from "./lead-sheet.tsx";
import { QuietPitch } from "./QuietPitch.tsx";
import { ResultRow } from "./result-row.tsx";
import {
  fallbackCorrect,
  type SingLabels,
  singFallback,
  singLabelsFor,
  targetLabel,
  targetMarks,
  tonicPc,
} from "./rules.ts";
import type { ExerciseRendererProps } from "./types.ts";
import { guideToneFallback, singHowText } from "./wave6.ts";

const WORD: Record<"on" | "close" | "off" | "missed", string> = {
  on: "on the note",
  close: "close",
  off: "another note",
  missed: "not heard",
};

/** The degrees a step sings, in order (`[]` for a target read from music). */
function degreesOf(ex: SingEx): Degree[] {
  return ex.target.from === "degrees" ? ex.target.degrees : [];
}

/** The targets as a row of labelled chips; after a take, each says how it went. */
function Targets({
  ex,
  labels,
  credits,
}: {
  ex: SingEx;
  labels: SingLabels;
  credits: readonly (number | null)[] | null;
}) {
  const degrees = degreesOf(ex);
  if (degrees.length === 0) return null;
  const shown = degrees.map((d) => targetLabel(d, labels));
  const marks = credits
    ? targetMarks(
        shown.map((l) => l.main),
        credits,
      )
    : null;
  return (
    <ol className="flex flex-wrap gap-2" aria-label="What to sing" data-testid="sing-targets">
      {shown.map((l, i) => {
        const m = marks?.[i];
        return (
          <li
            key={i}
            className={
              m
                ? `flex min-w-14 flex-col items-center rounded-control border px-2 py-1 ${
                    m.word === "on" ? "border-accent bg-lane-in" : "border-border"
                  }`
                : "flex min-w-14 flex-col items-center rounded-control border border-border px-2 py-1"
            }
            data-target={i + 1}
            data-mark={m?.word ?? "open"}
          >
            <span className="font-display text-lg font-semibold leading-tight">{l.main}</span>
            {l.sub && <span className="text-xs text-text-3">{l.sub}</span>}
            {m && <span className="text-xs text-text-2">{WORD[m.word]}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** Only a full reference (home, then the target) opens the listening check.
 * A sight-sing reverses this order. Read the staff before hearing the answer. */
function useQuietTarget(ex: SingEx, runtime: InputRuntime) {
  const h = useStepHost();
  const [playing, setPlaying] = useState(false);
  const [heard, setHeard] = useState(false);
  const [failed, setFailed] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const stim = ex.stimulus;
  const ready = !playing && (heard || ex.mode === "sight");
  if (stim.src !== "code" && (stim.src !== "generator" || !h.trial)) return { ready, button: null };
  const play = async () => {
    request.current?.abort();
    if (playing) {
      setPlaying(false);
      return;
    }
    request.current = new AbortController();
    const { signal } = request.current;
    setPlaying(true);
    setFailed(false);
    try {
      const p = await playStimulus({
        signal,
        ...(stim.src === "code" ? { code: stim.code } : { trial: h.trial }),
        bars: stim.src === "code" ? stim.bars : Number(h.trial?.params.bars ?? 1),
        meter: ex.meter ?? h.env.meter,
        key: ex.key ?? h.env.key,
        context: ex.cue.context,
      });
      await awaitVoiceCue(p, signal, runtime);
      if (!signal.aborted) setHeard(true);
    } catch {
      if (!signal.aborted) setFailed(true);
    } finally {
      if (!signal.aborted) setPlaying(false);
    }
  };
  const button = (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="secondary"
        icon={<Ear aria-hidden className="size-4" />}
        onClick={() => void play()}
        data-testid="hear-it"
        data-playing={playing ? "1" : "0"}
      >
        {playing ? "Stop" : "Hear it"}
      </Button>
      {failed && (
        <span role="alert" className="text-sm text-text-2">
          The sound did not start. Press any key, then try again.
        </span>
      )}
    </div>
  );
  return { ready, button };
}

/** Quiet mode, "hear it in your head": play it, imagine it, press Space. Nothing is recorded or waited on. */
function InnerFallback({ ex, runtime }: { ex: SingEx; runtime: InputRuntime }) {
  const h = useStepHost();
  const sight = ex.mode === "sight";
  const { ready, button } = useQuietTarget(ex, runtime);
  const [heard, setHeard] = useState(false);
  const heardBtn = useRef<HTMLButtonElement>(null);
  const wasReady = useRef(ready);
  useEffect(() => {
    if (ready && !wasReady.current && !heard) heardBtn.current?.focus();
    wasReady.current = ready;
  }, [ready, heard]);
  const done = () => {
    if (!ready || heard) return;
    setHeard(true);
    h.markDone();
  };
  const ref = useRef(done);
  ref.current = done;
  useHotkeys([
    {
      id: "lesson-heard-it",
      keys: "Space",
      scope: "global",
      group: "Lesson",
      description: "Heard it in my head (Quiet mode)",
      when: (k) => !k.inEditable && !k.onControl,
      run: () => ref.current(),
    },
  ]);
  return (
    <div
      className="flex flex-col gap-3 rounded-card border border-border bg-surface p-3"
      data-testid="sing-quiet"
    >
      <p className="text-sm text-text-2">
        {sight
          ? "Read the staff and sing the phrase in your head. Then compare it with the music."
          : ex.target.from !== "degrees"
            ? "Hear the call once. Imagine it again through the silence, then replay it to compare."
            : `Play it once. Then hear it again in your head, on ${singLabelsFor(ex, h.lesson.id)}, one note at a time.`}
      </p>
      {sight && heard && <Targets ex={ex} labels={singLabelsFor(ex, h.lesson.id)} credits={null} />}
      {(!sight || heard) && button}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          ref={heardBtn}
          variant={heard ? "secondary" : "primary"}
          onClick={done}
          disabled={!ready || heard}
          data-testid="heard-it"
        >
          I heard it in my head <Kbd tone={heard ? "default" : "inverse"}>Space</Kbd>
        </Button>
        {heard && (
          <span role="status" className="text-sm text-text-2" data-testid="heard-it-done">
            Noted. Replay to compare with what you imagined. Your microphone stays off.
          </span>
        )}
      </div>
    </div>
  );
}

/** Quiet mode, the identify equivalent: hear the pattern, then name its degrees in order. Never evidence. */
function IdentifyFallback({
  ex,
  degrees,
  set,
  runtime,
}: {
  ex: SingEx;
  degrees: Degree[];
  set: Degree[];
  runtime: InputRuntime;
}) {
  const h = useStepHost();
  const labels = singLabelsFor(ex, h.lesson.id);
  const { ready, button } = useQuietTarget(ex, runtime);
  const spec: AnswerSpecOf<"degree-pad"> = {
    ui: "degree-pad",
    set,
    sequenceLen: degrees.length,
    syllables: labels === "syllables",
  };
  const [value, setValue] = useState<Degree[]>([]);
  const [verdict, setVerdict] = useState<boolean | null>(null);
  // Each verdict has its own identity, so the row moves the focus to it (docs/design/retry.md §2.4).
  const [verdictNo, setVerdictNo] = useState(0);
  const check = () => {
    if (!ready || value.length !== degrees.length || verdict !== null) return;
    setVerdict(fallbackCorrect(degrees, value));
    setVerdictNo((n) => n + 1);
    h.markDone();
  };
  const padId = `l-${h.step.id.toLowerCase()}-quiet`;
  return (
    <div className="flex flex-col gap-3" data-testid="sing-quiet-identify">
      <p className="text-sm text-text-2">
        {ex.mode === "sight"
          ? "Read the staff. Choose the degrees in order, then check them against the sound."
          : "Hear the pattern, then name its degrees in order."}
      </p>
      {verdict !== null && <Targets ex={ex} labels={labels} credits={null} />}
      {(ex.mode !== "sight" || verdict !== null) && button}
      <AnswerWidgetHost
        spec={spec}
        value={value as AnswerValue}
        onChange={(v) => setValue(v as Degree[])}
        feedback={verdict === null ? { state: "idle" } : verdict ? { state: "correct" } : { state: "wrong" }}
        disabled={!ready || verdict !== null}
        onSubmit={check}
        rung={0}
        idBase={padId}
        label={ex.mode === "sight" ? "The degrees on the staff, in order" : "The degrees you heard, in order"}
      />
      {verdict !== null && (
        <p role="status" className="text-sm" data-testid="quiet-verdict">
          {verdict
            ? "That's the pattern."
            : `It goes ${degrees.map((d) => targetLabel(d, labels).main).join(" ")}. Hear it once more.`}
        </p>
      )}
      {/* A local verdict (never posted, contracts §8.5) with the same row as every other answer: Check, then
          Try again. The step's own footer has no result here, so this row is the one Alt+R reaches. */}
      <ResultRow
        testId="quiet-actions"
        resultKey={verdict === null ? null : verdictNo}
        onRetry={verdict === null ? null : () => setVerdict(null)}
        retryFocus={() =>
          document.querySelector<HTMLElement>(
            `[data-testid="sing-quiet-identify"] [data-answer] :is([tabindex="0"], button:not(:disabled))`,
          )
        }
        onContinue={null}
        continueLabel=""
        continueTestId="quiet-continue"
        action={
          verdict === null ? (
            <Button
              onClick={check}
              disabled={!ready || value.length !== degrees.length}
              data-testid="quiet-check"
            >
              Check
            </Button>
          ) : null
        }
      />
    </div>
  );
}

/** True when a sing step displays a lead sheet, staff, or roll that belongs on the desktop split stage. */
export function hasSingVisualStage(step: StepDef, ex: SingEx, trial: Trial | null): boolean {
  if (leadSheetOf(step, ex) !== null) return true;
  if (
    ex.stimulus.src === "code" &&
    (ex.stimulus.showLeadSheet || ex.stimulus.showStaff || ex.stimulus.showRoll)
  ) {
    return true;
  }
  return trial?.params.showStaff === true;
}

export function SingRenderer(props: ExerciseRendererProps) {
  const h = useStepHost();
  const ex = h.exercise as SingEx;
  const rt = useRef<InputRuntime>({ tapStart: null, plays: 0 }).current;
  const [value, setValue] = useState<SungSummary[]>([]);
  const [localQuiet, setLocalQuiet] = useState(false);
  useEffect(() => {
    setLocalQuiet(false);
  }, [h.step.id, h.seriesNo]);
  const env = useAnswerEnvFor(ex, rt, h.trial, null);
  const singEnv = env.sing ? { ...env, sing: { ...env.sing, onQuietChange: setLocalQuiet } } : env;
  const labels = singLabelsFor(ex, h.lesson.id);
  const quiet = h.voice.quiet;
  const ready = value.length > 0;
  const { check } = useCheck(props, () => (ready ? inputResponse(ex, value, rt) : null), rt);
  // Any finished take (or a self-check after a blocked mic) completes the step; Continue never waits on a voice.
  useEffect(() => {
    if (value.length > 0) h.markDone();
  }, [value.length, h.markDone]);

  // A line read from music has no degrees of its own. In Quiet mode read them from its notes.
  const key = ex.key ?? h.env.key;
  const read =
    quiet &&
    (ex.mode === "guide-tones" || ex.mode === "sight") &&
    ex.fallback === "identify" &&
    ex.target.from !== "degrees"
      ? guideToneFallback(env.sing?.notes ?? [], key, tonicPc(key.tonic))
      : null;
  const fallback: ReturnType<typeof singFallback> = read ? { kind: "identify", ...read } : singFallback(ex);
  const chip = quiet ? (
    <Chip tone="neutral" className="self-start" data-testid="quiet-chip">
      <MicOff aria-hidden className="mr-1 inline size-3.5" />
      Quiet mode
    </Chip>
  ) : null;

  const pitch =
    ex.mode === "pitch" && ex.fallback === "identify" && env.sing?.notes.length === 1
      ? env.sing.notes[0]?.midi
      : undefined;
  const visualStage = hasSingVisualStage(h.step, ex, h.trial) ? (
    h.trial?.params.showStaff === true ? (
      <TrialStaff trial={h.trial} />
    ) : (
      <StimulusView ex={ex} />
    )
  ) : null;
  if (quiet)
    return (
      <StepLayout
        {...(visualStage ? { stage: visualStage } : {})}
        hidePrompt
        listeningTip={
          pitch !== undefined
            ? "Hold your hand level through the silence. When the second note starts, move your hand up or down with the sound, or keep it still."
            : ex.mode === "sight"
              ? "Find the first note on the staff. Follow the line one move at a time. Does it repeat, step to a neighbour or skip a note?"
              : fallback.kind === "identify"
                ? "Keep the home note in mind. Find the first degree, then follow each move up, down or back to the same note."
                : "Remember the first note. Imagine the phrase at the same speed, then replay it and compare the ending."
        }
        answer={
          <>
            {chip}
            {visualStage ? null : <StimulusView ex={ex} />}
            {ex.mode !== "sight" && fallback.kind !== "identify" && (
              <Targets ex={ex} labels={labels} credits={null} />
            )}
            {env.singPreparation &&
            ex.fallback === "identify" &&
            (ex.mode === "pitch" || ex.mode === "guide-tones" || ex.mode === "sight") ? (
              <SingNoteStatus preparation={env.singPreparation} />
            ) : pitch !== undefined ? (
              <QuietPitch midi={pitch} onDone={h.markDone} />
            ) : fallback.kind === "identify" ? (
              <IdentifyFallback ex={ex} degrees={fallback.degrees} set={fallback.set} runtime={rt} />
            ) : (
              <InnerFallback ex={ex} runtime={rt} />
            )}
          </>
        }
      />
    );

  const feedback =
    quietIn(h.mode, h.checking) ??
    answerFeedback({
      result: h.result,
      checking: h.checking,
      rung: h.rung,
      spec: { ui: "mic" },
      reveal: null,
    });
  const credits =
    h.mode !== "checkpoint" && value.length > 0
      ? value.map((v) => (v.midi === null ? null : v.credit))
      : null;
  const sight = ex.mode === "sight";
  const hideTargets =
    (env.sing?.notes.length ?? 0) > 0 ||
    (sight && credits === null) ||
    (localQuiet && ex.target.from === "degrees");
  return (
    <StepLayout
      {...(visualStage ? { stage: visualStage } : {})}
      hidePrompt={localQuiet}
      listeningTip={
        localQuiet
          ? "Picture the first note. Trace the shape of the phrase with a finger, then imagine the same sounds in silence."
          : undefined
      }
      answer={
        <>
          {visualStage ? null : <StimulusView ex={ex} />}
          {/* SingCapture renders the target row when notes are ready (and inside its quiet box). Keep <Targets>
              here only as a fallback when SingCapture has no notes yet (except sight-singing before a take). */}
          {hideTargets ? null : <Targets ex={ex} labels={labels} credits={credits} />}
          {sight || localQuiet ? null : (
            <p className="text-sm text-text-2" data-testid="sing-how">
              {singHowText({
                mode: ex.mode,
                countIn: ex.cue.countInBars > 0,
                labels,
                checkpointCall: h.mode === "checkpoint" && !!env.sing?.playTarget,
              })}
              {env.sing?.countIn ? ` Count-in at ${env.sing.countIn.bpm} BPM.` : null}
            </p>
          )}
          {/* The targets come back here after a take, each with how it went in words. */}
          <AnswerEnvProvider value={singEnv}>
            <AnswerWidgetHost
              spec={{ ui: "mic" }}
              value={value}
              onChange={(v) => setValue(v as SungSummary[])}
              feedback={feedback}
              disabled={h.checking}
              locked={h.locked}
              retake={h.retake}
              onSubmit={() => void check()}
              rung={h.rung}
              idBase={`l-${h.step.id.toLowerCase()}-${h.seriesNo}-sing`}
              label={`Your singing: ${ex.prompt.replace(/[`*]/g, "")}`}
            />
          </AnswerEnvProvider>
          <StepFeedback detail />
          {/* A take with no voice, or mostly noise, leaves the voice's calm "re-run the quiet check". */}
          {h.mode === "lesson" && <RecheckHint />}
        </>
      }
      actions={<CheckButton onClick={() => void check()} disabled={!ready || h.checking} />}
    />
  );
}
