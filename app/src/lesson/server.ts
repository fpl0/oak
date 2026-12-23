// The lesson machine's server calls (`LessonDeps`): attempts, hints, series, the Make's sketch and lesson
// completion, the Quick sketch and the step position, over the app's one API client. `previewDeps` is the
// local stand-in for a lesson that is not part of the learner's course (the gate sample, a locked lesson in
// dev): it keeps the rung and the attempts in memory and saves nothing.
import {
  type BandId,
  type FlavourId,
  type GradeResult,
  type HintRung,
  isLessonId,
  type LessonCompleteResult,
  type LessonDef,
  OakApiError,
  type SketchCreate,
  type StepAttemptCreate,
  type StepState,
  type UnitId,
} from "@oak/api";
import type { QueryClient } from "@tanstack/react-query";
import { callApi } from "../lib/api.ts";
import { lintInBrowser } from "../lib/grader-client.ts";
import { idempotencyKey } from "../lib/idempotency.ts";
import { ONBOARDING_LOOP } from "../onboarding/loop.ts";
import { U00_LINT } from "../onboarding/services.ts";
import { writeLength } from "../studio/draft.ts";
import { analysisForSave } from "../studio/piece-read.ts";
import { makeMinimumBars } from "./band.ts";
import type { LessonDeps } from "./machine.ts";
import { localRung, revealNeeds } from "./model.ts";
import {
  isTransientTakeError,
  refineBackfilledTakes,
  retryTakePost,
  type SongTakeInput,
  type SongTakeIo,
  songTakeBody,
} from "./song-make.ts";

/** When a take that did not reach the server is tried again: after 1 s, 4 s and 15 s (a server restart). */
const TAKE_RETRY_MS = [1000, 4000, 15000] as const;

/**
 * A take step's song as the Save needs it: everything of `SongTakeInput` but the saved code and sketch, and the
 * song's takes that Oak backfilled (refined from their code after the save).
 */
export type SongTakeContext = Omit<SongTakeInput, "lessonId" | "code" | "sketchId" | "sketchVersion"> & {
  backfilled: Parameters<typeof refineBackfilledTakes>[1]["takes"];
};

export interface ServerDepsOptions {
  qc: QueryClient;
  lesson: LessonDef;
  sessionId: () => string | null;
  splitPart: () => "A" | "B" | null;
  contentHash: string;
  /** Active ms of the step on screen (the attempt's `activeMs`). */
  activeMs: () => number;
  /**
   * The Band a step plays, as the Make's sketch keeps it: `mutes` are the Band's parts the step leaves out
   * (`ui.band.tracks`), so Studio plays the sketch with what the learner heard in the lesson.
   */
  band: (stepId: string) => {
    bandId: BandId;
    flavour: FlavourId;
    mutes?: string[];
    /** Unit songs: the Make played inside its song, over these takes. */
    song?: { unitId: UnitId; takeIds: number[] };
  } | null;
  /** Whether the Make's code has run successfully at least once (a sketch qualifies a streak day then). */
  ranOk: (stepId: string) => boolean;
  /** Grades the Make's code when no check of it is current. */
  gradeMake: (code: string) => Promise<GradeResult | null>;
  /**
   * Unit songs (spec §5.3): a take step's song, read when the Make is saved. The saved code then becomes a take of the
   * song (`songs.recordTake`), with the cells it claims computed from the code evaluated once (`recordSongTake`).
   */
  songTake?: () => SongTakeContext | null;
  /** Evaluates code without a lint (the browser grader host), for the take's claims. */
  evaluate?: SongTakeIo["evaluate"];
  onAttempt?: (stepId: string, attemptId: number) => void;
}

export const isNotImplemented = (e: unknown) => e instanceof OakApiError && e.code === "not_implemented";

export function serverDeps(o: ServerDepsOptions): LessonDeps {
  const id = o.lesson.id;
  const invalidate = (...names: string[]) => {
    for (const n of names) void o.qc.invalidateQueries({ queryKey: ["api", n] });
  };
  const exerciseOf = (stepId: string) => o.lesson.steps.find((s) => s.id === stepId)?.exercise;
  // Freeze each request (including the elapsed time and analysis) across retries. The
  // server rejects a reused key with a different body. A new edit or a completed save
  // starts a new operation, even if a later sketch happens to use the same code.
  interface PendingSave {
    key: string;
    body: SketchCreate;
    saved?: { id: string; version: number };
    attempt?: StepAttemptCreate;
    recorded?: boolean;
  }
  let pending: PendingSave | null = null;
  const createSketch = async (
    stepId: string,
    code: string,
    title: string,
    tutorAssisted: boolean,
    make = false,
  ) => {
    const band = o.band(stepId);
    const ex = exerciseOf(stepId);
    const key = ex?.key ?? o.lesson.key;
    const meter = ex?.meter ?? o.lesson.meter;
    const pickup = ex?.pickup ?? o.lesson.pickup;
    const range = ex?.kind === "code-make" ? ex.bars : null;
    const minimumBars = range ? makeMinimumBars(range, band) : 1;
    const defaultBpm =
      (band?.song && o.songTake?.()?.songBpm) ?? (typeof ex?.bpm === "number" ? ex.bpm : o.lesson.bpm);
    const sessionId = o.sessionId();
    const ranOk = o.ranOk(stepId);
    const retryKey = JSON.stringify([
      make,
      stepId,
      code,
      title,
      tutorAssisted,
      band,
      defaultBpm,
      sessionId,
      ranOk,
    ]);
    if (pending?.key !== retryKey) {
      const analysis = await analysisForSave(code, {
        key,
        meter,
        bars: range?.[1] ?? 8,
        minimumBars,
        defaultBpm,
        ...(pickup ? { pickup } : {}),
      });
      // Only the supplied arrangement gets a preview. Edits can introduce other tools.
      const previewTools =
        id === "U00.L01" || id === "U00.L02"
          ? await lintInBrowser(ONBOARDING_LOOP, U00_LINT).then(
              (r) => [...r.locked],
              () => [],
            )
          : [];
      pending = {
        key: retryKey,
        body: {
          idempotencyKey: idempotencyKey(),
          title: title.slice(0, 120) || o.lesson.title,
          originKind: "lesson-make",
          originId: id,
          sessionId,
          code,
          bpm: analysis?.bpm ?? defaultBpm,
          meter,
          key,
          analysis,
          note: null,
          tutorAssisted,
          band: band
            ? {
                bandId: band.bandId,
                flavour: band.flavour,
                mutes: band.mutes ?? [],
                ...(band.song ? { song: band.song } : {}),
              }
            : null,
          flags: { lockedTools: [], previewTools },
          ranOk,
        },
      };
    }
    const save = pending;
    if (!save.saved) {
      const { sketch } = await callApi("sketches.create", { body: save.body });
      save.saved = { id: sketch.id, version: sketch.currentVersion };
      if (!save.body.analysis && range) writeLength(sketch.id, minimumBars);
      invalidate("sketches.list", "lessons.sketch", "streak.get");
    }
    return { save, saved: save.saved };
  };

  /**
   * The saved Make as a take of its song (spec §5.3, contracts §5.11 rule 15), after the lesson is complete: a take
   * never stands for a Save that did not finish. One idempotency key per saved version, so a retry records it once.
   * A take that cannot be recorded leaves the lesson complete. The complete screen waits for the first try only; a
   * transient failure (the local server restarting, a network blip) is tried again in the background with the same
   * body and key, and the song's reads refresh when it lands. The Coda says so when the take is still missing
   * (`SongGrew`): the Make stays a sketch. A take that never lands is not lost: the server adds a backfilled take of
   * the lesson's latest Make to the song at its next `songs.get`, `songs.recordTake` or start-up (spec §5.6a), and
   * the next take step's save refines its cells.
   */
  const recordTake = async (code: string, saved: { id: string; version: number }) => {
    const song = o.songTake?.();
    if (!song || !o.evaluate || !isLessonId(id)) return;
    const io: SongTakeIo = {
      evaluate: o.evaluate,
      post: (unitId, body) => callApi("songs.recordTake", { params: { unitId: unitId as UnitId }, body }),
    };
    const { backfilled, ...take } = song;
    const recorded = (ok: boolean) => {
      invalidate("songs.get", "songs.list");
      // The takes Oak made from earlier lessons' sketches learn the cells their code really plays (spec §5.6a), after
      // the lesson has moved on: the complete screen does not wait for them.
      if (ok && backfilled.length > 0)
        void refineBackfilledTakes(io, { ...take, takes: backfilled }).then(
          () => invalidate("songs.get", "songs.list"),
          (e: unknown) => console.warn("oak: the song's earlier takes were not refined", e),
        );
    };
    let post: (() => Promise<unknown>) | null = null;
    try {
      const body = await songTakeBody(io.evaluate, {
        ...take,
        lessonId: id,
        code,
        sketchId: saved.id,
        sketchVersion: saved.version,
      });
      post = () => io.post(take.unitId, body);
      await post();
      recorded(true);
    } catch (e) {
      console.warn("oak: the take was not recorded in the song", e);
      recorded(false);
      if (post && isTransientTakeError(e))
        void retryTakePost(post, { delaysMs: TAKE_RETRY_MS }).then((ok) => {
          if (ok) recorded(true);
          else console.warn("oak: the take was still not recorded in the song after retrying");
        });
    }
  };

  return {
    async postAttempt(a) {
      const res = await callApi("steps.attempt", {
        params: { id, stepId: a.stepId },
        body: {
          sessionId: o.sessionId(),
          exerciseId: a.exercise.id,
          exerciseVersion: a.exercise.version,
          seriesNo: a.seriesNo,
          params: Object.keys(a.params).length > 0 ? a.params : null,
          response: a.response,
          result: a.result,
          extraReplays: a.extraReplays,
          activeMs: Math.max(0, Math.round(o.activeMs())),
          tutorAssisted: a.tutorAssisted,
          idempotencyKey: a.idempotencyKey,
        },
      });
      o.onAttempt?.(a.stepId, res.attempt.id);
      invalidate("lessons.progress", "skills.map", "gates.voicing", "voice.get");
      return res;
    },
    hint: (stepId, reveal) => callApi("steps.hint", { params: { id, stepId }, body: { reveal } }),
    newSeries: (stepId) => callApi("steps.newSeries", { params: { id, stepId } }),
    async finish(f) {
      const ex = exerciseOf(f.stepId);
      const { save, saved } = await createSketch(f.stepId, f.code, f.title, f.tutorAssisted, true);
      // A completed lesson turns later attempts into practice. Confirm the first grade
      // before advancing, keeping the sketch in Studio even if the request fails.
      if (ex && !save.recorded) {
        const result = save.attempt?.result ?? f.result ?? (await o.gradeMake(f.code));
        if (result && result.status !== "error") {
          save.attempt ??= {
            sessionId: save.body.sessionId,
            exerciseId: ex.id,
            exerciseVersion: ex.version,
            seriesNo: 0,
            params: null,
            response: { code: f.code },
            result,
            extraReplays: 0,
            activeMs: Math.max(0, Math.round(o.activeMs())),
            tutorAssisted: f.tutorAssisted,
            idempotencyKey: idempotencyKey(),
          };
          const body = save.attempt;
          const post = () => callApi("steps.attempt", { params: { id, stepId: f.stepId }, body });
          try {
            await post().catch((error) => {
              if (!isTransientTakeError(error)) throw error;
              return post();
            });
            save.recorded = true;
          } catch (cause) {
            throw new Error("Your sketch is in Studio. Oak couldn’t confirm the grade.", { cause });
          }
        }
      }
      const sketchId = saved.id;
      let complete: LessonCompleteResult | null = null;
      if (isLessonId(id)) {
        try {
          complete = await callApi("lessons.complete", {
            params: { id },
            body: {
              sessionId: o.sessionId(),
              sketchId,
              lessonVersion: o.lesson.version,
              contentHash: o.contentHash,
              splitPart: o.splitPart() === "B" ? "B" : null,
            },
          });
        } catch (cause) {
          const reason =
            cause instanceof OakApiError && cause.status >= 400 && cause.status < 500
              ? cause.message
              : "Oak couldn’t confirm the lesson save";
          throw new Error(`Your sketch is in Studio. ${reason}`, { cause });
        }
      }
      pending = null;
      await recordTake(f.code, saved);
      invalidate(
        "lessons.progress",
        "skills.map",
        "unlocks.list",
        "unlocks.next",
        "cando.list",
        "ladder.get",
        "gym.plan",
        "ladder.songs",
        "session.today",
        "bootstrap",
        "sideLessons.list",
        "goals.list",
        "tracks.list",
        "families.list",
        "srs.due",
        "terms.introduced",
        "progress.get",
      );
      return { sketchId, result: complete };
    },
    async quickSketch(q) {
      const { saved } = await createSketch(q.stepId, q.code, q.title, false);
      const sketchId = saved.id;
      try {
        if (q.part === "A")
          await callApi("lessons.complete", {
            params: { id },
            body: {
              sessionId: o.sessionId(),
              sketchId,
              lessonVersion: o.lesson.version,
              contentHash: o.contentHash,
              splitPart: "A",
            },
          });
        else
          await callApi("lessons.position", {
            params: { id },
            body: { sessionId: o.sessionId(), stepId: q.resumeStep, splitPart: o.splitPart(), wrapped: true },
          });
      } catch (cause) {
        throw new Error("Your sketch is in Studio. Oak couldn’t confirm where to resume.", { cause });
      }
      pending = null;
      invalidate("lessons.progress", "session.today");
      return { sketchId };
    },
    position(stepId, wrapped) {
      // The cached progress learns the step at once: a player mounted again in this tab (Back then Forward, a
      // session block remounted) resumes here, not at the step the progress was first fetched with.
      o.qc.setQueriesData<{ lessons: { lessonId: string; currentStep: string | null }[] }>(
        { queryKey: ["api", "lessons.progress"] },
        (old) =>
          old && Array.isArray(old.lessons)
            ? {
                ...old,
                lessons: old.lessons.map((l) => (l.lessonId === id ? { ...l, currentStep: stepId } : l)),
              }
            : old,
      );
      void callApi("lessons.position", {
        params: { id },
        body: { sessionId: o.sessionId(), stepId, splitPart: o.splitPart(), wrapped },
      }).catch(() => null);
    },
  };
}

/** The local stand-in: nothing is saved; the ladder and the attempts live in memory. */
export function previewDeps(lesson: LessonDef): LessonDeps {
  const states = new Map<string, StepState>();
  const stateOf = (stepId: string): StepState =>
    states.get(stepId) ?? {
      lessonId: lesson.id,
      stepId,
      rung: 0,
      passed: false,
      attempts: 0,
      seriesNo: 0,
      revealAvailable: false,
      result: null,
    };
  const save = (s: StepState) => {
    const ex = lesson.steps.find((x) => x.id === s.stepId)?.exercise;
    const next = { ...s, revealAvailable: s.attempts >= revealNeeds(ex) && !!ex?.hints };
    states.set(s.stepId, next);
    return next;
  };
  return {
    async postAttempt(a) {
      const s = stateOf(a.stepId);
      const graded = a.result.status !== "error";
      const firstDraw =
        lesson.steps.some((step) => step.id === a.stepId && step.earTrials) &&
        graded &&
        !s.earSet?.currentAnswered;
      return {
        state: save({
          ...s,
          attempts: s.attempts + (graded ? 1 : 0),
          ...(firstDraw && {
            earSet: {
              answered: (s.earSet?.answered ?? 0) + 1,
              currentAnswered: true,
              firstCorrect: (s.earSet?.firstCorrect ?? 0) + (a.result.status === "pass" ? 1 : 0),
            },
          }),
          passed: s.passed || a.result.status === "pass",
          // docs/design/retry.md §3.1: after a pass, the next attempt is practice (said before the take).
          practiceNext: s.passed || a.result.status === "pass",
        }),
        testedOut: [],
      };
    },
    async hint(stepId, reveal) {
      const s = stateOf(stepId);
      if (reveal && !s.revealAvailable) throw new Error("reveal is not available yet");
      return save({ ...s, rung: Math.max(s.rung, localRung(s.rung, reveal)) as HintRung });
    },
    async newSeries(stepId) {
      const s = stateOf(stepId);
      return save({
        ...s,
        seriesNo: s.seriesNo + 1,
        attempts: 0,
        rung: 0,
        ...(s.earSet && { earSet: { ...s.earSet, currentAnswered: false } }),
      });
    },
    async finish() {
      return { sketchId: "preview", result: null };
    },
    async quickSketch() {
      return { sketchId: "preview" };
    },
    position() {},
  };
}
