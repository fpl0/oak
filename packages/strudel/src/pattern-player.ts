// The hidden pattern player (Transcribe's "pattern source": ladder stimuli, X1, X2, CF-T; the circle's key
// preview; auditions). A repl with no editor and nothing in the DOM: the code it plays never reaches an editor,
// the page or the learner. Rate is a cps scale, transposition a live `note` shift on pitched haps, the A–B loop
// `.ribbon(fromBar, bars)`, realism (contracts §6.12) a deterministic layer on the pattern; all four change the
// playing pattern at once, no re-evaluation. A Band (contracts §5.10) is evaluated next to the code and plays on
// the same scheduler, exactly as under an editor; so is a unit song (spec §5.2: the Today and song-page play buttons,
// the Workbench's section loop), composed by song-compose.ts around the loaded code.
import type { KeySpec, LintContext, LintDiagnostic, MeterId } from "@oak/content-kit";
import { bpmToCps, cpsToBpm } from "@oak/theory";
import * as core from "@strudel/core";
import { transpiler } from "@strudel/transpiler";
import * as webaudio from "@strudel/webaudio";
import * as WT from "worker-timers";
import { firstScaleOf, type PreparedBand, prepareBandFor } from "./band.ts";
import { formBarsOf } from "./band-form.ts";
import { emptyDraft, inspectPattern } from "./draft.ts";
import {
  type EvalSession,
  evaluatePreparedBand,
  finalizePattern,
  installTrackWrapper,
  newSession,
  songCps,
} from "./evaluation.ts";
import {
  ADAPTER_FEEDBACK,
  diagnostic,
  errorToDiagnostic,
  hasError,
  type LintOutcome,
  runLint,
} from "./lint-bridge.ts";
import { copyMutes, NO_MUTES } from "./mutes.ts";
import { scopeRequests } from "./pack.ts";
import { atTempo, WARM_AHEAD_BARS, type WarmAhead } from "./preload.ts";
import { isCleanRealism, type RealismSpec, realismSpec } from "./realism.ts";
import { applyRealism } from "./realism-pattern.ts";
import { captureMessageListeners, type Runtime, removeCaptured } from "./runtime.ts";
import { type SongCheck, songLengthBars, songLintContext } from "./song-compose.ts";
import type { CyclistLike } from "./transport.ts";
import type { BandSetup, EvalOutcome, LessonCtx, MuteMap, PatternPlayer } from "./types.ts";
import { walkthroughCps } from "./walkthrough-scope.ts";

interface ReplLike {
  scheduler: CyclistLike & { stop(): void; start(): Promise<void> };
  state: { pattern?: Strudel.Pattern; miniLocations?: [number, number][] };
  evaluate(code: string, autostart?: boolean): Promise<unknown>;
  setPattern(pattern: Strudel.Pattern, autostart?: boolean): Promise<unknown>;
  setCps(cps: number): void;
  start(): Promise<void>;
  stop(): void;
}

/** Shift the combined mix before warming samples. In a one-pass excerpt the scheduler must
 * never send the next section’s downbeat, even when the display timer is suspended. */
export function onePass(pattern: Strudel.Pattern, fromBar: number, end: number | null): Strudel.Pattern {
  const part = fromBar > 0 ? (pattern.early as (n: number) => Strudel.Pattern)(fromBar) : pattern;
  return end === null ? part : part.filterHaps((h) => !h.whole || h.whole.begin.valueOf() < end);
}

type LoopRegion = NonNullable<Parameters<PatternPlayer["setLoop"]>[0]>;

/** Repeating a teaching excerpt must not spill into its next pass or the rest of the score. */
export function repeatExcerpt(pattern: Strudel.Pattern, loop: LoopRegion): Strudel.Pattern {
  const clip = (pattern.ribbon as (offset: number, cycles: number) => Strudel.Pattern)(
    loop.fromBar,
    loop.bars,
  );
  return loop.untilBar && Number.isFinite(loop.untilBar) && loop.untilBar > 0
    ? onePass(clip, 0, loop.untilBar)
    : clip;
}

/** Bar position of the player for a scheduler cycle, honouring the A–B loop. */
export function barPosition(cycle: number, loop: { fromBar: number; bars: number } | null): number {
  if (!loop || loop.bars <= 0) return cycle;
  const within = ((cycle % loop.bars) + loop.bars) % loop.bars;
  return loop.fromBar + within;
}

export const clampRate = (rate: number): number =>
  Math.max(0.25, Math.min(1, Number.isFinite(rate) ? rate : 1));
/** The step key a Band was written for: its first `.scale()` (the app filled `{{key}}` with it). */
export function keyOfBandCode(code: string): KeySpec | null {
  const first = firstScaleOf(code);
  if (!first) return null;
  return { tonic: first.tonic, mode: first.mode.replace(/:/g, " ") } as KeySpec;
}

/** Default BPM for a Band's `{{bpm}}` placeholder in the player's meter. */
export function bandDefaultBpm(cps: number, meter: MeterId, lessonDefaultBpm?: number): number {
  return lessonDefaultBpm ?? (cps > 0 ? Math.round(cpsToBpm(cps, meter) * 1000) / 1000 : 120);
}

/** Bars warmed ahead of play: a ladder item or a song phrase fits; longer sources warm the rest while playing. */
const PRELOAD_BARS = 16;

export const clampTranspose = (st: number): number =>
  Math.max(-12, Math.min(12, Math.round(Number.isFinite(st) ? st : 0)));

/** The lint result of a load that has nothing of its own to lint. */
const NOTHING_TO_LINT: LintOutcome = {
  ok: true,
  result: { ok: true, diagnostics: [], used: [], locked: [], lockedTools: [] },
};

/**
 * What `load` evaluates, linted: a unit song with no code of its own (Today's and the song page's play) plays alone
 * over the placeholder `silence`, which is neither the learner's code nor Oak's and is not linted (each code of the
 * song is checked as it evaluates: `songLintContext`); any other code is linted with the load's context.
 */
export function lintForLoad(
  lint: Runtime["lint"],
  given: string,
  band: BandSetup | null | undefined,
  ctx: LintContext,
): { code: string; outcome: LintOutcome } {
  if (!given.trim() && band?.song) return { code: "silence", outcome: NOTHING_TO_LINT };
  return { code: given, outcome: runLint(lint, given, ctx) };
}

let playerCount = 0;

export function createPatternPlayer(rt: Runtime): PatternPlayer {
  const id = `player:${++playerCount}`;
  let disposed = false;
  let playing = false;
  let playEpoch = 0;
  let preparing = false;
  const cancelled = new Error("Playback was cancelled");
  let mutes: MuteMap = NO_MUTES;
  let rate = 1;
  let transpose = 0;
  let loop: LoopRegion | null = null;
  /** Once through: nothing starts at or after this bar while no loop is set (`setEnd`). */
  let end: number | null = null;
  let fromBar = 0;
  let baseCps = 0.5;
  let loadDefaultCps = 0;
  let lesson: LessonCtx | undefined;
  let loadedMeter: MeterId | undefined;
  let raw: Strudel.Pattern | undefined;
  let effective: Strudel.Pattern | undefined;
  let comparison: { pattern: Strudel.Pattern; bars: number } | null = null;
  let session: EvalSession = newSession();
  let release: (() => void) | null = null;
  let realism: RealismSpec = realismSpec(0);
  let pendingBand: PreparedBand | null = null;
  /** The Band lint of the current load, for each code of a unit song. */
  let bandCheck: SongCheck | null = null;
  let bandFailure: unknown = null;
  let loadedTracks: string[] = [];
  let loadedBars = 1;
  /** The preload a realism change started: `play` waits for it, so a new lead sound never skips. */
  let warming: Promise<unknown> = Promise.resolve();
  // The decoder cache is shared, but a disposed preview must release the
  // evaluation queue immediately, even when its fetch has stalled.
  let releaseLoad: (() => void) | null = null;
  const intervals = new Set<number>();
  /** The background warm of a long source's later bars (a 90-second song). */
  let ahead: WarmAhead | null = null;

  const constructed = captureMessageListeners(
    () =>
      core.repl({
        onSchedule: (hap: Strudel.Hap, t: number, cps: number) => {
          rt.noteTrigger(hap.value);
          return webaudio.webaudioOutput(hap, t, cps);
        },
        getTime: () => rt.ctx.currentTime,
        transpiler,
        setInterval: (cb: () => void, ms: number) => {
          const t = WT.setInterval(cb, ms);
          intervals.add(t);
          return t;
        },
        clearInterval: (t: number) => {
          if (intervals.delete(t)) WT.clearInterval(t);
        },
        id: `oak_${id.replace(":", "-")}_`,
        beforeEval: async () => {
          // Start each load at an unscaled tempo. The scheduler still has
          // the previous clip's practice rate, even after stopping.
          if (pendingBand?.kind === "song") repl.setCps(songCps(pendingBand.song));
          else if (loadDefaultCps > 0) repl.setCps(loadDefaultCps);
          else
            repl.setCps(
              walkthroughCps() ??
                (lesson && lesson.defaultBpm > 0 ? bpmToCps(lesson.defaultBpm, lesson.meter) : baseCps),
            );
          installTrackWrapper(session, () => mutes);
          if (pendingBand) {
            try {
              await evaluatePreparedBand(pendingBand, session, bandCheck ?? undefined);
            } catch (err) {
              session.band = [];
              session.song = null;
              bandFailure = err;
            }
          }
        },
        editPattern: (pat: Strudel.Pattern) => {
          raw = pat;
          effective = build();
          return live;
        },
        beforeStart: async () => {
          const epoch = playEpoch;
          const stop = rt.coordinator.stopSignal;
          const ready = await rt.unlock();
          if (disposed || epoch !== playEpoch || stop.aborted) throw cancelled;
          if (!ready) throw new Error("oak: audio is locked (needs a user gesture)");
        },
        onEvalError: (err: unknown) => {
          session.error = err;
        },
        onToggle: (started: boolean) => {
          if (disposed) return;
          playing = started;
          if (started) {
            rt.transport.setActive(source);
            release = rt.coordinator.claim({ id, kind: "pattern-player", stop: () => repl.stop() });
          } else {
            const r = release;
            release = null;
            r?.();
            rt.transport.refresh();
          }
        },
      }) as ReplLike,
  );
  const repl = constructed.value;

  /** The playing pattern reads `effective` at query time, so loop and transpose apply live. */
  const live = new core.Pattern((state: Strudel.State) =>
    effective ? effective.query(state) : [],
  ) as Strudel.Pattern;
  function build(): Strudel.Pattern | undefined {
    if (!raw) return undefined;
    let out = finalizePattern(raw, {
      session,
      mutes: () => mutes,
      transpose: () => transpose,
      scopeTrack: rt.scope.track,
    });
    if (loop) out = repeatExcerpt(out, loop);
    else out = onePass(out, fromBar, end);
    // Realism after the loop (so a note pushed across the loop point stays one note, never a re-triggered
    // fragment), keyed by the bar each looped cycle plays: bars 3–4 looped sound as they did in the full play.
    if (!isCleanRealism(realism)) {
      const l = loop;
      out = applyRealism(out, realism, {
        cps: baseCps,
        tracks: loadedTracks,
        ...(l || fromBar ? { origin: (c: number) => (l ? barPosition(c, l) : c + fromBar) } : {}),
      });
    }
    if (comparison) {
      // slowcat consumes one cycle per side in turn, including across
      // fractional scheduler queries. The editor never sees the target.
      const region = { fromBar: 0, bars: comparison.bars };
      return core.slowcat(repeatExcerpt(comparison.pattern, region), repeatExcerpt(out, region));
    }
    return out;
  }

  /**
   * The Band to evaluate under the hidden code (`prepareBandFor`, as under an editor), checked with the Band's own
   * lint profile; a unit song checks each of its codes as it evaluates them.
   */
  function prepareBand(
    band: BandSetup | null,
    code: string,
    cps: number,
    key: KeySpec | null | undefined,
    ctx: LintContext,
  ): { ok: true; value: PreparedBand } | { ok: false; error: unknown } {
    if (!band) return { ok: false, error: null };
    const check = (c: string, who: "oak" | "source" = "oak"): boolean => {
      const linted = runLint(rt.lint, c, songLintContext(ctx, who));
      return linted.ok && linted.result.ok;
    };
    bandCheck = check;
    const meter = lesson?.meter ?? ctx.meter;
    const prepared = prepareBandFor(band, {
      key: key ?? keyOfBandCode(band.code),
      defaultBpm: bandDefaultBpm(cps, meter, lesson?.defaultBpm),
      meter,
      learnerCode: code,
    });
    if (prepared.kind === "code" && !check(prepared.code))
      return { ok: false, error: new Error("the Band code did not pass its check") };
    return { ok: true, value: prepared };
  }

  const source = {
    id,
    scheduler: repl.scheduler,
    pattern: () => effective,
    meter: () => session.song?.built.band.def.meter ?? lesson?.meter ?? loadedMeter ?? ("4/4" as const),
    trackOrder: () => session.tracks,
  };

  const applyRate = (): void => {
    repl.scheduler.setCps(baseCps * rate);
    rt.transport.refresh();
  };

  const warmChangedPitches = () => {
    if (disposed || !effective) return;
    const from = playing ? Math.max(0, repl.scheduler.now()) : 0;
    warming = rt
      .preloadPattern(atTempo(effective, repl.scheduler.cps), from, from + loadedBars)
      .catch(() => undefined);
  };

  return {
    get playing() {
      return playing && !disposed;
    },
    load(given, opts) {
      const editor = opts.alternateWith && rt.editors.get(opts.alternateWith.id);
      const first = editor && editor === opts.alternateWith ? editor.auditionPattern() : undefined;
      const ctx: LintContext = opts.lint ?? {
        profile: "content",
        unlocked: new Set(),
        allowPreview: true,
        meter: "4/4",
        key: null,
      };
      const { code, outcome: linted } = lintForLoad(rt.lint, given, opts.band, ctx);
      return rt.mutex.run(async (): Promise<EvalOutcome> => {
        const base: EvalOutcome = {
          ok: false,
          code,
          cps: null,
          diagnostics: [],
          lint: null,
          miniLocations: [],
          tracks: [],
        };
        const closed = (): EvalOutcome => ({
          ...base,
          diagnostics: [diagnostic(ADAPTER_FEEDBACK.disposed, "error", "The player was closed.", code)],
        });
        if (disposed || (opts.alternateWith && (!first || !editor || editor.disposed))) return closed();
        if (!linted.ok) return { ...base, diagnostics: [linted.diagnostic] };
        const lint = linted.result;
        if (!code.trim()) return { ...base, diagnostics: [emptyDraft(code), ...lint.diagnostics], lint };
        if (!lint.ok || hasError(lint.diagnostics))
          return { ...base, diagnostics: [...lint.diagnostics], lint };
        await rt.prebake();
        if (disposed) return closed();
        const extra: LintDiagnostic[] = [];
        pendingBand = null;
        bandFailure = null;
        lesson = opts.lessonCtx;
        comparison = first ? { pattern: first, bars: Math.max(1, opts.bars) } : null;
        loadedMeter = opts.lint?.meter;
        fromBar = opts.fromBar && Number.isFinite(opts.fromBar) ? Math.max(0, opts.fromBar) : 0;
        if (opts.loop !== undefined) {
          loop =
            opts.loop && opts.loop.bars > 0 && Number.isFinite(opts.loop.fromBar) ? { ...opts.loop } : null;
        }
        const overrideCps =
          opts.cps !== undefined && Number.isFinite(opts.cps) && opts.cps > 0 ? opts.cps : 0;
        loadDefaultCps =
          opts.defaultCps !== undefined && Number.isFinite(opts.defaultCps) && opts.defaultCps > 0
            ? opts.defaultCps
            : 0;
        const band = prepareBand(
          opts.band ?? null,
          code,
          overrideCps > 0 ? overrideCps : loadDefaultCps,
          lesson ? lesson.key : opts.key,
          ctx,
        );
        if (band.ok) pendingBand = band.value;
        else if (band.error) bandFailure = band.error;
        session = newSession();
        // A prose example may ask for its own scope. Capture only this evaluation's requests
        // under the same mutex as the editor, without changing the learner's editor panels.
        scopeRequests.clear();
        await repl.evaluate(code, false);
        const panels = [...scopeRequests];
        pendingBand = null;
        if (disposed) return closed();
        if (session.error) {
          const d: LintDiagnostic = errorToDiagnostic(session.error, code);
          return { ...base, diagnostics: [...lint.diagnostics, d], lint };
        }
        if (bandFailure) {
          // A standalone song has only the silent placeholder to fall back to.
          if (opts.band?.song && !given.trim()) {
            const issue = diagnostic(ADAPTER_FEEDBACK.band, "error", "The song could not play.", given);
            return { ...base, diagnostics: [...lint.diagnostics, issue], lint };
          }
          extra.push(
            diagnostic(
              ADAPTER_FEEDBACK.band,
              "warn",
              `The Band could not play (${String(bandFailure)}); the source still plays.`,
              code,
            ),
          );
        }
        loadedTracks = [...session.tracks, ...session.band.map((b) => b.track)];
        // Explicit `opts.cps` overrides the tempo at rate 1; otherwise keep whatever the code/song/defaultCps set.
        baseCps = overrideCps > 0 ? overrideCps : repl.scheduler.cps;
        applyRate();
        effective = build();
        const preloadSpan = comparison ? comparison.bars * 2 : loop ? loop.bars : opts.bars;
        loadedBars = Math.max(1, Math.min(preloadSpan, PRELOAD_BARS));
        // The whole stimulus as it will sound (Band, realism, lead sound and detuned pitches included).
        ahead?.cancel();
        ahead = null;
        if (effective) {
          const checked = inspectPattern(code, effective, loadedBars, repl.scheduler.cps);
          if (!checked.ok) {
            effective = undefined;
            raw = undefined;
            return { ...base, diagnostics: [checked.diagnostic, ...lint.diagnostics, ...extra], lint };
          }
          const warm = rt.preloadPattern(atTempo(effective, repl.scheduler.cps), 0, loadedBars);
          const cancelledLoad = new Promise<void>((resolve) => {
            releaseLoad = resolve;
          });
          try {
            await Promise.race([warm, cancelledLoad]);
          } finally {
            releaseLoad = null;
          }
        }
        // The user may have changed clips or left the page while these samples loaded. A disposed
        // player must not start another preload or take the transport back from its successor.
        if (disposed) return closed();
        // A source longer than the bars warmed up front: the rest is warmed in order while it plays.
        const form = session.song ? songLengthBars(session.song.built.band.def) : formBarsOf(code);
        const pieceBars = comparison
          ? Math.min(preloadSpan, WARM_AHEAD_BARS)
          : loop
            ? Math.min(loop.bars, WARM_AHEAD_BARS)
            : Math.min(Math.max(opts.bars, form ?? 0), WARM_AHEAD_BARS);
        if (effective && pieceBars > loadedBars)
          ahead = rt.warmAhead(atTempo(effective, repl.scheduler.cps), loadedBars, pieceBars);
        // A comparison can load while the editor plays. The transport must keep
        // following what is audible until this player actually starts.
        if (!rt.transport.get().playing) rt.transport.setActive(source);
        return {
          ...base,
          ok: true,
          cps: repl.scheduler.cps,
          diagnostics: [...lint.diagnostics, ...extra],
          lint,
          miniLocations: (repl.state.miniLocations ?? []).map(([a, b]) => [a, b] as [number, number]),
          tracks: [...loadedTracks],
          ...(panels.length ? { panels } : {}),
        };
      });
    },
    async play() {
      if (disposed || !raw || preparing || repl.scheduler.started) return;
      const epoch = ++playEpoch;
      const stop = rt.coordinator.stopSignal;
      const request = rt.coordinator.requestStart(id);
      preparing = true;
      try {
        await warming;
        if (disposed || epoch !== playEpoch || stop.aborted || request.aborted) return;
        applyRate();
        await repl.start();
        // A stop can also arrive between the scheduler's async beforeStart
        // hook and its first tick. Do not steal a newer play request.
        if (disposed || (epoch === playEpoch ? stop.aborted : !preparing)) repl.stop();
      } catch (error) {
        if (error !== cancelled) throw error;
      } finally {
        if (epoch === playEpoch) preparing = false;
      }
    },
    stop() {
      ++playEpoch;
      preparing = false;
      ahead?.cancel();
      ahead = null;
      if (!disposed) repl.stop();
    },
    setRate(next) {
      rate = clampRate(next);
      applyRate();
    },
    setTranspose(semitones) {
      const next = clampTranspose(semitones);
      if (next === transpose) return;
      transpose = next;
      warmChangedPitches();
    },
    setLoop(next) {
      // `fromBar` may be fractional, and negative for own audio looped in its lead-in (before bar 1).
      loop = next && next.bars > 0 && Number.isFinite(next.fromBar) ? { ...next } : null;
      effective = build();
    },
    setEnd(bar) {
      end = bar !== null && Number.isFinite(bar) && bar > 0 ? bar : null;
      effective = build();
    },
    setMutes(next) {
      const restoring = mutes.muted.size > 0 || mutes.solo !== null;
      mutes = copyMutes(next);
      if (restoring) warmChangedPitches();
    },
    setRealism(spec) {
      realism = { ...spec };
      effective = build();
      // A lead sound or detuned pitches the clean pattern never asked for: warm them before they are due.
      if (!isCleanRealism(realism)) warmChangedPitches();
    },
    // The scheduler counts up from a negative lead-in. Wrapping that small
    // negative position would flash the last bar before the first downbeat.
    position: () => barPosition(repl.scheduler.started ? Math.max(0, repl.scheduler.now()) : 0, loop),
    dispose() {
      if (disposed) return;
      disposed = true;
      releaseLoad?.();
      ++playEpoch;
      preparing = false;
      ahead?.cancel();
      ahead = null;
      try {
        repl.stop();
      } catch {
        // ignore
      }
      const r = release;
      release = null;
      r?.();
      rt.transport.clearActive(id);
      removeCaptured(constructed.captured);
      for (const t of [...intervals]) {
        intervals.delete(t);
        WT.clearInterval(t);
      }
    },
  };
}
