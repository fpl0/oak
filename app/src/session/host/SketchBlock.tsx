// The session's own Make surfaces: the Quick sketch (after "Wrap up", or at the 15-minute split's midpoint:
// contracts §9.4), the Light session (the last lesson's Make with one new constraint, §7.9) and the Keep-alive's
// optional one-minute riff (§7.8 c). Each one is a compact workbench seeded with the code in hand, and one Save
// that writes a sketch. Saving is never blocked ("Save anyway"); a sketch counts for the day once it has run.
import type { SketchCreate } from "@oak/api";
import type { LintContext, UnlockableId } from "@oak/content-kit";
import type { EvalOutcome, MuteMap } from "@oak/strudel";
import { cpsToBpm, METERS, tempoOfCode } from "@oak/theory";
import { useRef, useState } from "react";
import { useLessonPublic } from "../../lesson/public.ts";
import { idempotencyKey } from "../../lib/idempotency.ts";
import { useBootstrap, useLessonPosition, useSketchCreate, useSketches } from "../../lib/queries.ts";
import { writeLength } from "../../studio/draft.ts";
import { bandMutesOf } from "../../studio/model.ts";
import { analysisForSave } from "../../studio/piece-read.ts";
import { Button } from "../../ui/kit/Button.tsx";
import { Callout } from "../../ui/kit/Controls.tsx";
import { LoadingState } from "../../ui/kit/QueryState.tsx";
import { toast, useToasts } from "../../ui/kit/Toast.tsx";
import "../../workbench/index.ts";
import { appWorkbenchServices } from "../../lib/workbench-services.ts";
import { pieceSpan } from "../../workbench/piece-span.ts";
import { ServicesGate } from "../../workbench/ServicesGate.tsx";
import { Workbench } from "../../workbench/Workbench.tsx";
import { sessionRunner } from "../live.ts";
import { previewRange, savedSongTrackLabel } from "../sketch-preview.ts";
import { currentSessionId, reportBlockDone, useSession } from "../store.ts";
import { useSketchSource } from "../use-sketch-source.ts";

/** A loop to start from when nothing else is in hand: drums, a I–V bass and a two-note melody in C. */
export const STARTER_RIFF = `setcpm(90/4)

drums: s("bd ~ sd ~, hh*8").gain(.8)
bass: note("c2 ~ c2 ~ g2 ~ g2 ~").s("sawtooth").lpf(600).gain(.6)
mel: note("<[e4 g4] [d4 ~] [c4 e4] [d4 ~]>").s("triangle")`;

export type SketchMode = "quick" | "light" | "riff";

const COPY: Record<SketchMode, { title: string; body: string; save: string }> = {
  quick: {
    title: "Quick sketch",
    body: "Save the loop you have now as a sketch. Change one thing first if you like: a note, a rest, the tempo.",
    save: "Save sketch",
  },
  light: {
    title: "Light session",
    body: "Play it, change one thing, then listen again and save a new sketch.",
    save: "Save sketch",
  },
  riff: {
    title: "Riff of the day",
    body: "One minute, one small change: a note, a drum, the tempo. Or skip it; today already counts.",
    save: "Save riff",
  },
};

/** The code a sketch block starts from: the lesson's editor, a given seed, the last sketch, or the starter. */
export function seedCode(lessonCode: string | null | undefined, seed: string | null | undefined): string {
  if (lessonCode?.trim()) return lessonCode;
  if (seed?.trim()) return seed;
  return STARTER_RIFF;
}

/** A Light lesson revisits its own Make even when a different sketch played in Recap. */
function useLastSketch(preferOrigin: string | null) {
  const list = useSketches();
  const items = list.data?.items ?? [];
  const pick =
    (preferOrigin
      ? items.find((s) => s.originId === preferOrigin && s.originKind === "lesson-make")
      : undefined) ?? items[0];
  const saved = useSketchSource(pick?.id ?? null);
  const source = saved.source;
  return {
    ready: !list.isPending && !saved.pending,
    source: source?.kind === "ready" ? source : null,
    review: source?.kind === "review",
    title: saved.detail?.title,
    origin: saved.detail?.originId ?? null,
    pickup: saved.detail?.versions.find((v) => v.version === 1 && v.meter === saved.version?.meter)?.analysis
      ?.pickup,
    assisted: saved.version?.tutorAssisted ?? false,
  };
}

export function SketchBlock({
  mode,
  lessonId = null,
  constraint = null,
}: {
  mode: SketchMode;
  lessonId?: string | null;
  constraint?: string | null;
}) {
  const boot = useBootstrap();
  const lessonCode = useLessonPublic((s) =>
    mode === "quick" && lessonId && s.lesson?.lessonId === lessonId ? s.lesson.code : null,
  );
  const last = useLastSketch(lessonId);
  const create = useSketchCreate();
  const position = useLessonPosition();
  const wrappedEarly = useSession((s) => s.wrappedEarly);
  const plan = useSession((s) => s.plan);
  const [code, setCode] = useState<string | null>(null);
  const [ran, setRan] = useState<EvalOutcome | null>(null);
  const [saving, setSaving] = useState(false);
  const pending = useRef<{ key: string; body: SketchCreate } | null>(null);
  const saveError = useRef<number | null>(null);
  const mutes = useRef<MuteMap | null>(null);
  // Pin code, playback and attribution together. Query refreshes must not change what's in the editor.
  const seed = useRef<(typeof last & { code: string }) | null>(null);
  if (!seed.current && (last.ready || lessonCode?.trim())) {
    seed.current = {
      ...last,
      ...(lessonCode?.trim() && { source: null, review: false }),
      code: seedCode(lessonCode, last.source?.draft.code),
    };
  }
  const source = seed.current?.source;
  const initial = seed.current?.code ?? null;
  const current = code ?? initial ?? STARTER_RIFF;
  const ranOk = ran?.code === current;
  const copy = COPY[mode];
  const lessonCtx = source?.draft.lessonCtx ?? {
    key: null,
    meter: "4/4" as const,
    defaultBpm: 90,
    loopBars: 4,
  };
  const { key, meter, loopBars, defaultBpm } = lessonCtx;
  const pickup = source ? seed.current?.pickup : undefined;
  const song = source?.draft.band?.song;
  const unlocked = new Set((boot.data?.unlocks ?? []).map((u) => u.itemId as UnlockableId));
  const lint: LintContext = { profile: "studio", unlocked, allowPreview: true, meter, key };

  const save = async () => {
    if (!initial || saving) return;
    if (saveError.current !== null) {
      useToasts.getState().dismiss(saveError.current);
      saveError.current = null;
    }
    setSaving(true);
    const sessionId = currentSessionId();
    const bars = song && source ? source.bars : pieceSpan(current, loopBars);
    const bpm =
      tempoOfCode(current, meter) ??
      (ranOk && ran?.cps ? Math.round(cpsToBpm(ran.cps, METERS[meter]) * 10) / 10 : defaultBpm);
    const band = source?.savedBand ?? null;
    // Keep the length heard here, including any silence at the end. Analysis is optional,
    // just as in Studio. An unfinished draft can still be saved.
    const analysis = await analysisForSave(current, {
      key,
      meter,
      bars,
      keepLength: true,
      defaultBpm: bpm,
      ...(pickup ? { pickup } : {}),
    });
    const body: SketchCreate = {
      title: mode === "riff" ? "Riff of the day" : mode === "light" ? "Light session" : "Quick sketch",
      // A variation is independent work. Only the lesson player creates a lesson Make
      // (which the server can recover into a missing song take).
      originKind: mode === "riff" ? "keepalive" : "free",
      originId: source && (song || seed.current?.origin === lessonId) ? (seed.current?.origin ?? null) : null,
      sessionId,
      code: current,
      bpm,
      meter,
      key,
      analysis,
      note: constraint,
      tutorAssisted: source ? (seed.current?.assisted ?? false) : false,
      band:
        band && !song && mutes.current
          ? { ...band, mutes: [...new Set([...band.mutes, ...bandMutesOf(mutes.current)])] }
          : band,
      flags: { lockedTools: ranOk ? (ran?.lint?.lockedTools ?? []) : [], previewTools: [] },
      ranOk,
    };
    try {
      // An interrupted response can leave the sketch in Studio. Keep the
      // request for Retry, including its original optional analysis.
      const requestKey = JSON.stringify({ ...body, analysis: null });
      if (pending.current?.key !== requestKey)
        pending.current = { key: requestKey, body: { ...body, idempotencyKey: idempotencyKey() } };
      const saved = await create.mutateAsync({ body: pending.current.body });
      const sketchId = saved.sketch.id;
      if (!pending.current.body.analysis) writeLength(sketchId, bars);
      // "Wrap up" in a lesson: the lesson stays in progress and resumes at its step next time (contracts §9.4).
      const snap = useLessonPublic.getState().lesson;
      if (
        mode === "quick" &&
        lessonId &&
        snap &&
        snap.lessonId === lessonId &&
        (wrappedEarly || plan?.main?.splitPart === "A")
      )
        await position
          .mutateAsync({
            params: { id: lessonId },
            body: { sessionId, stepId: snap.stepId, splitPart: snap.splitPart, wrapped: wrappedEarly },
          })
          .catch((cause) => {
            throw new Error(
              "Your sketch is in Studio. Oak couldn’t confirm where to resume. Try Save again.",
              { cause },
            );
          });
      pending.current = null;
      if (mode === "light" && lessonId)
        reportBlockDone({ block: "new", source: "light", itemId: lessonId, completed: true });
      reportBlockDone({ block: "make", source: mode === "light" ? "lesson" : "quick-sketch", sketchId });
    } catch (e) {
      saveError.current = toast.error("Save didn’t finish", e instanceof Error ? e.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="sketch-h" className="flex flex-col gap-3" data-testid={`sketch-block-${mode}`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id="sketch-h" className="text-h2">
            {copy.title}
          </h2>
          <p className="max-w-[70ch] text-text-2">{copy.body}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {mode === "riff" && (
            <Button variant="ghost" onClick={() => sessionRunner.toCoda()} data-testid="skip-riff">
              Skip the riff
            </Button>
          )}
          <Button
            variant="primary"
            onClick={() => void save()}
            loading={saving}
            disabled={!initial}
            data-testid="save-sketch"
          >
            {ranOk ? copy.save : `${copy.save} anyway`}
          </Button>
        </div>
      </div>
      {source && seed.current?.title && (
        <p className="text-sm text-text-2" data-testid="sketch-source">
          From “{seed.current.title}”
          {song && ` · ${previewRange(source.fromBar, source.bars, loopBars)} in your song`}. Your original
          stays in Studio.
        </p>
      )}
      {seed.current?.review && (
        <p className="text-sm text-text-2">
          Review the imported sketch in Studio before playing it. Here’s a fresh loop to try.
        </p>
      )}
      {constraint && (
        <Callout tone="info" title="Today's new idea">
          {constraint} If that doesn’t fit this loop, try changing a rest or a sound.
        </Callout>
      )}
      {initial === null ? (
        <LoadingState rows={3} label="Opening the editor" />
      ) : (
        <ServicesGate load={appWorkbenchServices} auto>
          <Workbench
            id={`session-${mode}`}
            code={initial}
            lessonCtx={lessonCtx}
            pickup={pickup ?? null}
            band={source?.draft.band ?? null}
            {...(song &&
              source && {
                trackLabel: savedSongTrackLabel,
                loopRequest: { seq: 0, region: { from: source.fromBar, bars: source.bars } },
              })}
            onMutes={(map) => {
              mutes.current = map;
            }}
            lint={lint}
            views={["roll"]}
            variant="compact"
            onChange={(c) => setCode(c)}
            onEvaluated={(o: EvalOutcome) => {
              setRan(o.ok ? o : null);
            }}
          />
        </ServicesGate>
      )}
      {!ranOk && (
        <p className="text-sm text-text-3">
          Run this version once (Ctrl+Enter) to hear it and count the sketch for today.
        </p>
      )}
    </section>
  );
}
