// The one place a StrudelMirror is constructed (architecture §2.1, promoted from
// spikes/s2-editors/src/oakStrudel.ts with every gotcha of docs/spikes.md s2).
import { isolateHistory } from "@codemirror/commands";
import { setDiagnostics } from "@codemirror/lint";
import { Compartment, EditorState, Prec, StateEffect, Transaction } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import type { LintContext, LintDiagnostic, UnlockableId } from "@oak/content-kit";
import { StrudelMirror } from "@strudel/codemirror";
import * as draw from "@strudel/draw";
import { transpiler } from "@strudel/transpiler";
import * as webaudio from "@strudel/webaudio";
import * as WT from "worker-timers";
import { makeAuditioner } from "./audition.ts";
import { type PreparedBand, prepareBandFor } from "./band.ts";
import { formBarsOf } from "./band-form.ts";
import { type Downbeat, onDownbeat } from "./downbeat.ts";
import { DraftProblem, emptyDraft, inspectPattern } from "./draft.ts";
import { sameStarter } from "./editable-draft.ts";
import {
  type EvalSession,
  evaluatePreparedBand,
  finalizePattern,
  installTrackWrapper,
  newSession,
} from "./evaluation.ts";
import {
  aboveFloor,
  addFlashEffect,
  editableField,
  editableOf,
  focusRangesIn,
  oakExtensions,
  programmatic,
  relint,
  removeFlashEffect,
  setEditableEffect,
  setMarksEffect,
} from "./extensions.ts";
import { sortLiveHaps, TRACK_KEY, toLiveHap } from "./haps.ts";
import {
  ADAPTER_FEEDBACK,
  diagnostic,
  errorToDiagnostic,
  hasError,
  runLint,
  toCmDiagnostics,
} from "./lint-bridge.ts";
import { copyMutes, NO_MUTES } from "./mutes.ts";
import { withTimeout } from "./mutex.ts";
import { numberDrag } from "./number-drag.ts";
import { scopeRequests } from "./pack.ts";
import { playOnce } from "./play-once.ts";
import { atTempo, WARM_AHEAD_BARS, type WarmAhead } from "./preload.ts";
import { runCps } from "./run-tempo.ts";
import { captureMessageListeners, type Runtime, removeCaptured } from "./runtime.ts";
import { songLengthBars, songLintContext } from "./song-compose.ts";
import { type CyclistLike, queryLiveHaps } from "./transport.ts";
import type {
  BandSetup,
  EditorHandle,
  EditorOptions,
  EvalOutcome,
  EvaluateOptions,
  LintFloor,
  LiveHap,
  MuteMap,
  ScopePanel,
} from "./types.ts";
import { noteWalkthroughTempo, walkthroughCps } from "./walkthrough-scope.ts";

/** The most a play waits for its first two cycles of sounds before asking for another Play. */
const PRELOAD_BUDGET_MS = 4000;
const TRAILING_UNDERSCORE = /_$/;

interface MirrorLike {
  editor: EditorView;
  repl: {
    scheduler: CyclistLike & {
      stop(): void;
      start(): Promise<void>;
      pattern?: Strudel.Pattern;
      lastEnd: number;
    };
    state: { pattern?: Strudel.Pattern };
    evaluate(code: string, autostart: boolean): Promise<unknown>;
    start(): Promise<void>;
    setCps(cps: number): unknown;
  };
  drawer: {
    visibleHaps: Array<Strudel.Hap & { isActive(time: number): boolean }>;
    stop(): void;
  };
  evaluate(autostart?: boolean): Promise<void>;
  clear(): void;
  flash(ms?: number): void;
  highlight(haps: Strudel.Hap[], time: number): void;
}

/** Cycle window calm highlighting queries at `time`, clamped so a wrapped pickup bar never reads the prior pass. */
export function calmHighlightWindow(
  time: number,
  pickupWindow: { from: number; bars: number } | null,
): { cycle: number; start: number; end: number } {
  const pass = pickupWindow ? Math.floor(Math.max(0, time) / pickupWindow.bars) : 0;
  const passStart = pickupWindow ? pass * pickupWindow.bars : 0;
  const pad = pickupWindow ? pickupWindow.from * (1 + pass) : 0;
  const cycle = Math.floor(time + pad) - pad;
  return { cycle, start: Math.max(passStart, cycle), end: cycle + 1 };
}

/** Cycles to hand `playOnce` when a pickup ribbon shifts score cycle `from` to scheduler cycle 0. */
export function onceCyclesFor(once: number, pickupWindow: { from: number; bars: number } | null): number {
  if (!pickupWindow) return once;
  return Math.min(pickupWindow.bars, Math.max(0, once - pickupWindow.from));
}

export type InternalEditor = EditorHandle & {
  evict(): void;
  auditionPattern(): Strudel.Pattern | undefined;
};

export function createEditor(rt: Runtime, root: HTMLElement, opts: EditorOptions): InternalEditor {
  if (!TRAILING_UNDERSCORE.test(opts.id))
    throw new Error(`@oak/strudel: editor id must end with '_' (got ${opts.id})`);
  if (rt.editors.has(opts.id)) throw new Error(`@oak/strudel: an editor with id ${opts.id} already exists`);
  rt.beforeFirstMirror();

  // Live-mirror budget: make room before building (a playing or focused editor is never evicted).
  for (const victim of rt.budget.overflow((key) => {
    const e = rt.editors.get(key);
    return !e || e.playing || e.view.hasFocus;
  })) {
    rt.editors.get(victim)?.evict();
  }

  let disposed = false;
  let playing = false;
  let stopEpoch = 0;
  let releaseWarm: (() => void) | null = null;
  const cancelled = new Error("Playback was cancelled");
  let mutes: MuteMap = NO_MUTES;
  /** Oak 2.0 W1 listening aid: read live by `finalizePattern` per hap; never touches the code. */
  let plain = false;
  /** Oak 2.0 W1 (jam): the lowest lint severity the editor displays. */
  let lintFloor: LintFloor = "info";
  let band: BandSetup | null = opts.band ?? null;
  let lintCtx: LintContext = { ...opts.lint };
  let external: LintDiagnostic[] = [];
  let session: EvalSession = newSession();
  let evaluatingCode = "";
  let hasOnsets = false;
  let lastPattern: Strudel.Pattern | undefined;
  let transition: Downbeat | undefined;
  let deferTempo = false;
  let runningText: string | null = null;
  let dial: { key: string; track: string | null; initial: number; value: number } | null = null;
  let tempoBeforeDrag: number | null = null;
  const gestures: [string, string][] = [];
  let pendingDial: string | null = null;
  const knownGesture = (before: string, after: string) =>
    gestures.some((pair) => pair.includes(before) && pair.includes(after));
  let pickupWindow: { from: number; bars: number } | null = null;
  let tracks: string[] = [];
  let flashId = 0;
  const flashTimers = new Set<ReturnType<typeof setTimeout>>();
  const intervals = new Set<number>();
  const offscreen = document.createElement("canvas").getContext("2d");
  const readOnly = new Compartment();
  let permissions = opts.readOnly;
  const drawWindow = opts.drawWindow ?? [-2, 2];
  const releaseCoordinator: { fn: (() => void) | null } = { fn: null };
  let pendingBand: PreparedBand | null = null;
  let bandFailure: unknown = null;
  /** Practice tempo scale applied before eval, during tempo calls, and before start. */
  let cpsScale = 1;
  /** Unscaled tempo of the last successful evaluation (cps at rate 1). */
  let baseCps: number | null = null;
  let evalBaseCps: number | null = null;
  let restoreTempo: (() => void) | null = null;
  /** The background warm of a long piece's later bars (cancelled by the next evaluation and by dispose). */
  let ahead: WarmAhead | null = null;

  const numericTempo = (v: unknown): number | null => {
    const raw = v && typeof v === "object" && "_Pattern" in v ? (v as { __pure?: unknown }).__pure : v;
    return typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? raw : null;
  };

  const installScaledTempo = (): (() => void) => {
    const g = globalThis as Record<string, unknown>;
    const names = ["setcpm", "setCpm", "setcps", "setCps"] as const;
    const saved = names.map((name) => [name, Object.getOwnPropertyDescriptor(g, name)] as const);
    const wrap = (orig: unknown, divisor: number) => (val: unknown) => {
      const n = numericTempo(val);
      if (n !== null) {
        const unscaled = n / divisor;
        evalBaseCps = unscaled;
        if (deferTempo) return;
        return mirror.repl.setCps(unscaled * cpsScale);
      }
      return typeof orig === "function" ? (orig as (x: unknown) => unknown)(val) : undefined;
    };
    g.setcpm = wrap(g.setcpm, 60);
    g.setCpm = wrap(g.setCpm, 60);
    g.setcps = wrap(g.setcps, 1);
    g.setCps = wrap(g.setCps, 1);
    return () => {
      for (const [name, desc] of saved) {
        if (desc) Object.defineProperty(g, name, desc);
        else delete g[name];
      }
    };
  };

  root.classList.add("oak-editor");

  const paint = (time: number, haps: Strudel.Hap[]): void => {
    if (disposed || !opts.onPaint) return;
    // Workbench only needs the playhead. Defer event conversion and sorting
    // until a consumer actually reads the frame's notes.
    const order = tracks;
    let live: LiveHap[] | undefined;
    const heard = rt.transport.audibleCycle();
    // The scheduler plays the short first bar. Paint the same position in
    // the original score, in which the first complete bar starts at cycle 1.
    const audibleCycle = pickupWindow ? pickupWindow.from + (Math.max(0, heard) % pickupWindow.bars) : heard;
    opts.onPaint({
      get haps() {
        live ??= sortLiveHaps(
          haps.filter((h) => h.hasOnset()).map((h) => toLiveHap(h)),
          order,
        );
        return live;
      },
      cycle: time,
      audibleCycle,
    });
  };

  const constructed = captureMessageListeners(
    () =>
      new StrudelMirror({
        root,
        id: opts.id,
        initialCode: opts.initialCode,
        // Strudel main's output hook (`defaultOutput` until 1.2.6): `t` is the absolute onset in AudioContext time.
        onSchedule: (hap: Strudel.Hap, t: number, cps: number) => {
          if ((hap.value as { oakTempo?: boolean } | null)?.oakTempo) {
            queueMicrotask(() => rt.transport.refresh());
            return;
          }
          if (
            dial &&
            (hap.context[TRACK_KEY] ?? "main") === dial.track &&
            (hap.value as Record<string, unknown> | null)?.[dial.key] === dial.initial
          ) {
            const { key, value } = dial;
            hap = hap.withValue((v) => ({ ...(v as Record<string, unknown>), [key]: value }));
          }
          rt.noteTrigger(hap.value);
          return webaudio.webaudioOutput(hap, t, cps);
        },
        getTime: () => rt.ctx.currentTime,
        transpiler,
        prebake: () => rt.prebake(),
        setInterval: (cb: () => void, ms: number) => {
          const id = WT.setInterval(cb, ms);
          intervals.add(id);
          return id;
        },
        clearInterval: (id: number) => {
          if (intervals.delete(id)) WT.clearInterval(id);
        },
        drawTime: drawWindow,
        drawContext: offscreen,
        bgFill: false,
        solo: true,
        autodraw: false,
        editPattern: (pat: Strudel.Pattern) => {
          const out = finalizePattern(pat, {
            session,
            mutes: () => mutes,
            scopeTrack: rt.scope.track,
            plain: () => plain,
          });
          const { pickupStart: from = 0, loopBars } = opts.lessonCtx;
          // editPattern runs before Strudel commits the new pattern to its
          // scheduler. A failed edit leaves the previous take running.
          const cycles = Math.max(1, Math.min(loopBars || 1, 16));
          const checked = inspectPattern(
            evaluatingCode,
            out,
            cycles,
            evalBaseCps === null ? mirror.repl.scheduler.cps : evalBaseCps * cpsScale,
          );
          if (!checked.ok) throw new DraftProblem(checked.diagnostic);
          hasOnsets = checked.haps.some((h) => h.hasOnset());
          // Run can beat the editor's debounced analysis. Never mute an earlier
          // note the learner just put in the previously empty lead-in.
          pickupWindow =
            from > 0 &&
            from < 1 &&
            loopBars > from &&
            !pat
              .queryArc(0, from, { _cps: mirror.repl.scheduler.cps })
              .some((h) => h.hasOnset() && Number(h.whole?.begin.valueOf()) < from - 1e-9)
              ? { from, bars: loopBars - from }
              : null;
          const play = pickupWindow
            ? (out.ribbon as (offset: number, cycles: number) => Strudel.Pattern)(
                pickupWindow.from,
                pickupWindow.bars,
              )
            : out;
          return (play.onPaint as (fn: unknown) => Strudel.Pattern)(
            (_ctx: unknown, time: number, haps: Strudel.Hap[]) => paint(time, haps),
          );
        },
        beforeEval: async () => {
          // A unit song keeps its own tempo and meter until the learner's `setcpm` runs (spec §5.2). Inside a
          // walkthrough the scope's tempo comes first: her helper's `setCpm`, or the last a step set (run-tempo.ts).
          const song = pendingBand?.kind === "song" ? pendingBand.song : null;
          const { defaultBpm, meter } = opts.lessonCtx;
          const cps = runCps({
            scopeCps: walkthroughCps(),
            song: song ? { bpm: song.bpm, meter: song.def.meter } : null,
            defaultBpm,
            meter,
          });
          if (cps !== null) {
            evalBaseCps = cps;
            if (!deferTempo) mirror.repl.setCps(evalBaseCps * cpsScale);
          }
          installTrackWrapper(session, () => mutes);
          if (pendingBand) {
            try {
              await evaluatePreparedBand(pendingBand, session, bandCheck);
            } catch (err) {
              session.band = [];
              session.song = null;
              bandFailure = err;
            }
          }
          restoreTempo?.();
          restoreTempo = installScaledTempo();
        },
        beforeStart: async () => {
          const epoch = stopEpoch;
          const stop = rt.coordinator.stopSignal;
          const ok = await rt.unlock();
          if (epoch !== stopEpoch || stop.aborted) throw cancelled;
          if (!ok) throw new Error("oak: audio is locked (needs a user gesture)");
          if (disposed) throw new Error("oak: editor was disposed before start");
        },
        afterEval: () => {
          // nothing: the locked evaluate reads the repl state after evaluation
        },
        onEvalError: (err: unknown) => {
          session.error = err;
        },
        onToggle: (started: boolean) => {
          // Solo is noisy (the mirror's own 'start-repl' event and the coordinator both stop): forward
          // transitions only.
          if (disposed || started === playing) return;
          playing = started;
          if (started) {
            rt.budget.touch(opts.id);
            rt.transport.setActive(clockSource);
            releaseCoordinator.fn = rt.coordinator.claim({
              id: opts.id,
              kind: "editor",
              stop: () => mirror.repl.scheduler.stop(),
            });
          } else {
            ahead?.cancel();
            ahead = null;
            const release = releaseCoordinator.fn;
            releaseCoordinator.fn = null;
            release?.();
            rt.transport.refresh();
          }
          opts.onToggle?.(started);
        },
      }) as MirrorLike,
  );
  const mirror = constructed.value;
  const captured = constructed.captured;
  const view = mirror.editor;
  const audition = makeAuditioner(rt, {
    code: () => view.state.doc.toString(),
    lint: () => lintCtx,
    mutes: () => mutes,
    disposed: () => disposed,
  });
  rt.afterMirror();
  function cancelDial() {
    dial = null;
    if (tempoBeforeDrag !== null && !disposed) {
      mirror.repl.setCps(tempoBeforeDrag);
      rt.transport.refresh();
    }
    tempoBeforeDrag = null;
  }
  function liveControlChange(before: string, after: string) {
    cancelDial();
    if (
      !playing ||
      disposed ||
      before !== (pendingDial ?? runningText) ||
      before === after ||
      (transition && rt.transport.audibleCycle() < transition.at)
    )
      return;
    if (!knownGesture(before, after)) {
      gestures.push([before, after]);
      if (gestures.length > 32) gestures.shift();
    }
    // Key repeat and consecutive undos can arrive before evaluation has
    // caught up. Only follow a contiguous chain of number changes.
    pendingDial = after;
    void evaluate({ autostart: false, audition: true }).then((result) => {
      if (pendingDial === after) pendingDial = null;
      if (result.ok && !disposed && playing && runningText === after) opts.onLiveEdit?.(after);
    });
  }

  // Calm highlighting: instead of the haps active this frame (an outline that blinks with every `~`), light
  // every token that plays somewhere in the current cycle; it changes only at cycle boundaries.
  const rawHighlight = mirror.highlight.bind(mirror);
  let calmKey: { cycle: number; start: number; pattern: Strudel.Pattern | undefined } | null = null;
  let calmHaps: Strudel.Hap[] = [];
  mirror.highlight = (haps: Strudel.Hap[], scheduled: number) => {
    // Strudel selects the current frame at scheduler.now(), ahead of the sound. Use the same
    // clock as the roll and staff and the drawer's existing window, without re-querying the
    // pattern on every frame. These haps are already in playback time, including a pickup.
    const active = playing && rt.transport.activeEditorId === opts.id;
    const time = active ? rt.transport.audibleCycle() : scheduled;
    // Strudel replaces the location table as soon as evaluation succeeds.
    // Until the switch, old haps at identical offsets can light up entirely
    // different pitches in the new text.
    if (time < 0 || (transition && time < transition.at)) {
      rawHighlight([], time);
      return;
    }
    if (!rt.calm()) {
      calmKey = null;
      rawHighlight(active ? mirror.drawer.visibleHaps.filter((h) => h.isActive(time)) : haps, time);
      return;
    }
    // A shortened opening bar shifts every following whole-bar boundary.
    const { cycle, start, end } = calmHighlightWindow(time, pickupWindow);
    if (!calmKey || calmKey.cycle !== cycle || calmKey.start !== start || calmKey.pattern !== lastPattern) {
      calmKey = { cycle, start, pattern: lastPattern };
      try {
        calmHaps = lastPattern
          ? lastPattern.queryArc(start, end, { _cps: mirror.repl.scheduler.cps }).filter((h) => h.hasOnset())
          : [];
      } catch {
        calmHaps = [];
      }
    }
    rawHighlight(calmHaps, time);
  };

  const clockSource = {
    id: opts.id,
    scheduler: mirror.repl.scheduler,
    pattern: () => lastPattern,
    meter: () => session.song?.built.band.def.meter ?? opts.lessonCtx.meter,
    trackOrder: () => tracks,
  };

  // Oak's CM6 extensions (and the change listener: user edits only, not setCode).
  const onChange = opts.onChange;
  view.dispatch({
    effects: StateEffect.appendConfig.of([
      opts.wrap ? EditorView.lineWrapping : [],
      opts.liveEditing
        ? numberDrag({
            preview(d, value, track) {
              if (
                !playing ||
                runningText !== view.state.doc.toString() ||
                (transition && rt.transport.audibleCycle() < transition.at)
              )
                return;
              if (d.key === "setcpm" || d.key === "setcps") {
                tempoBeforeDrag ??= mirror.repl.scheduler.cps;
                mirror.repl.setCps((value * cpsScale) / (d.key === "setcpm" ? 60 * d.divisor : 1));
                rt.transport.refresh();
              } else dial = { key: d.key, track, initial: d.initial, value };
            },
            finish: liveControlChange,
            cancel: cancelDial,
          })
        : [],
      oakExtensions({
        vocabulary: () => rt.vocabulary,
        unlocked: () => lintCtx.unlocked,
        hooks: opts.hooks,
        lint: (code) => runLintCached(code),
        external: () => external,
        clearExternal: () => {
          external = [];
        },
        lintFloor: () => lintFloor,
        readOnly,
        initialReadOnly: opts.readOnly,
      }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) audition.stop();
        if (
          gestures.length &&
          update.docChanged &&
          update.transactions.some((t) => t.isUserEvent("undo") || t.isUserEvent("redo"))
        ) {
          const before = update.startState.doc.toString(),
            after = update.state.doc.toString();
          if (knownGesture(before, after)) liveControlChange(before, after);
        }
        if (onChange && update.docChanged && !update.transactions.some((t) => t.annotation(programmatic))) {
          onChange(update.state.doc.toString());
        }
      }),
      // Strudel binds the literal Ctrl-Enter / Ctrl-. only; on macOS Cmd must work too (ux §7.10). "Mod" is
      // Cmd on a Mac and Ctrl elsewhere (where Strudel's own binding already answers first).
      Prec.highest(
        keymap.of([
          {
            key: "Mod-Enter",
            run: () => {
              void evaluate({ autostart: true });
              return true;
            },
          },
          {
            key: "Mod-.",
            preventDefault: true,
            run: () => {
              if (!disposed) stopAndCut();
              return true;
            },
          },
        ]),
      ),
    ]),
  });

  // Every evaluation goes through the one mutex, including StrudelMirror's own entry points (the
  // Ctrl-Enter keymap, toggle() and the 'repl-evaluate' document event all call `this.evaluate`).
  mirror.evaluate = (autostart = true) => evaluate({ autostart }).then(() => undefined);

  function lintNow(code: string) {
    return runLint(rt.lint, code, lintCtx);
  }
  /**
   * The Band's own lint (profile `band`, previews allowed) for Band code and Oak's code of a unit song; a song's
   * saved take is linted as the learner's own code (`songLintContext`).
   */
  function bandCheck(bandCode: string, who: "oak" | "source" = "oak"): boolean {
    const linted = runLint(rt.lint, bandCode, songLintContext(lintCtx, who));
    return linted.ok && linted.result.ok;
  }
  let lintCache: { code: string; diagnostics: LintDiagnostic[] } | null = null;
  function runLintCached(code: string): LintDiagnostic[] {
    if (lintCache?.code === code) return lintCache.diagnostics;
    const out = lintNow(code);
    const diagnostics = out.ok ? out.result.diagnostics : [out.diagnostic];
    lintCache = { code, diagnostics };
    return diagnostics;
  }

  function outcomeOf(code: string, partial: Partial<EvalOutcome>): EvalOutcome {
    const outcome: EvalOutcome = {
      ok: false,
      code,
      cps: null,
      diagnostics: [],
      lint: null,
      miniLocations: [],
      tracks: [],
      ...partial,
    };
    return outcome;
  }

  function pushExternal(diagnostics: readonly LintDiagnostic[]): void {
    if (disposed) return;
    external = [...diagnostics];
    try {
      view.dispatch(
        setDiagnostics(view.state, toCmDiagnostics(aboveFloor(external, lintFloor), view.state.doc.length)),
      );
    } catch {
      // view destroyed meanwhile
    }
    relint(view);
  }

  function evaluate(evalOpts: EvaluateOptions = {}): Promise<EvalOutcome> {
    audition.stop();
    cancelDial();
    if (!evalOpts.audition) {
      gestures.length = 0;
      pendingDial = null;
    }
    const autostart = evalOpts.autostart ?? true;
    const code = view.state.doc.toString();
    // Stop can precede this editor's turn in the mutex or arrive during
    // sample loading. Keep the evaluation, but cancel its request to play.
    const epoch = stopEpoch;
    const stop = rt.coordinator.stopSignal;
    const request = autostart && !disposed ? rt.coordinator.requestStart(opts.id) : null;
    const stopped = () => epoch !== stopEpoch || stop.aborted || request?.aborted;
    return rt.mutex.run(async (): Promise<EvalOutcome> => {
      const done = (outcome: EvalOutcome): EvalOutcome => {
        if (!disposed && (!evalOpts.audition || !outcome.ok)) opts.onEvaluated?.(outcome);
        return outcome;
      };
      if (disposed) {
        return outcomeOf(code, {
          diagnostics: [diagnostic(ADAPTER_FEEDBACK.disposed, "error", "The editor was closed.", code)],
        });
      }
      // 1. The one lint pass. An error-severity finding means the code is not run.
      const linted = lintNow(code);
      if (!linted.ok) {
        pushExternal([linted.diagnostic]);
        return done(outcomeOf(code, { diagnostics: [linted.diagnostic] }));
      }
      const lint = linted.result;
      lintCache = { code, diagnostics: lint.diagnostics };
      if (!code.trim()) {
        const d = emptyDraft(code);
        pushExternal([d]);
        return done(outcomeOf(code, { diagnostics: [d, ...lint.diagnostics], lint }));
      }
      if (!lint.ok || hasError(lint.diagnostics)) {
        relint(view);
        return done(outcomeOf(code, { diagnostics: [...lint.diagnostics], lint }));
      }
      // 2. The real async waits, inside the mutex but before the repl, checking `disposed` in between.
      try {
        await rt.prebake();
      } catch (err) {
        const d = diagnostic(
          ADAPTER_FEEDBACK.runtime,
          "error",
          `Sounds could not be loaded: ${String(err)}`,
          code,
        );
        return done(outcomeOf(code, { diagnostics: [d], lint }));
      }
      const extra: LintDiagnostic[] = [];
      let start = autostart && !stopped();
      if (start && !(await rt.unlock())) {
        start = false;
        extra.push(
          diagnostic(
            ADAPTER_FEEDBACK.audioLocked,
            "warn",
            "Audio is locked: click Play or press a key to start it.",
            code,
          ),
        );
      }
      if (disposed) {
        return outcomeOf(code, {
          diagnostics: [diagnostic(ADAPTER_FEEDBACK.disposed, "error", "The editor was closed.", code)],
        });
      }
      // 3. The Band, prepared outside the repl; evaluated in beforeEval with a private collector.
      pendingBand = null;
      bandFailure = null;
      if (band) {
        const prepared = prepareBandFor(band, {
          key: opts.lessonCtx.key,
          defaultBpm: opts.lessonCtx.defaultBpm,
          meter: opts.lessonCtx.meter,
          learnerCode: code,
        });
        // A song checks each of its codes as it evaluates them (`bandCheck`); a broken take falls back to Oak.
        if (prepared.kind === "song" || bandCheck(prepared.code)) pendingBand = prepared;
        else bandFailure = new Error("the Band code did not pass its check");
      }
      // 4. Evaluate without starting; then warm what the first two cycles trigger; then start.
      const previousSession = session;
      const previousWindow = pickupWindow;
      evaluatingCode = code;
      session = newSession();
      scopeRequests.clear();
      const prevCps = mirror.repl.scheduler.cps;
      const queue = Boolean(
        evalOpts.nextBar &&
          start &&
          playing &&
          lastPattern &&
          !stopped() &&
          !pickupWindow &&
          !opts.lessonCtx.pickupStart,
      );
      deferTempo = start && playing;
      evalBaseCps = null;
      // StrudelMirror.evaluate reads the current document again. An edit
      // during unlock must not play unchecked text or save the wrong take.
      if (!evalOpts.audition && view.state.doc.toString() === code) mirror.flash();
      try {
        await mirror.repl.evaluate(code, false);
      } finally {
        deferTempo = false;
        restoreTempo?.();
        restoreTempo = null;
      }
      pendingBand = null;
      if (bandFailure) {
        extra.push(
          diagnostic(
            ADAPTER_FEEDBACK.band,
            "warn",
            `The Band could not play (${String(bandFailure)}); your code still runs.`,
            code,
          ),
        );
      }
      const repl = mirror.repl;
      if (session.error) {
        const d =
          session.error instanceof DraftProblem
            ? session.error.diagnostic
            : errorToDiagnostic(session.error, code);
        session = previousSession;
        repl.setCps(prevCps);
        rt.transport.refresh();
        if (view.state.doc.toString() === code) pushExternal([d]);
        return done(outcomeOf(code, { diagnostics: [d, ...lint.diagnostics, ...extra], lint }));
      }
      const tempo = evalBaseCps ?? (cpsScale > 0 ? repl.scheduler.cps / cpsScale : repl.scheduler.cps);
      const candidate = repl.state.pattern;
      const from = queue
        ? Math.floor(repl.scheduler.lastEnd) + 1
        : repl.scheduler.started
          ? repl.scheduler.now()
          : 0;
      const upcoming = candidate && atTempo(candidate, tempo * cpsScale);
      if (start && upcoming && !disposed && !stopped()) {
        // The REPL sets scheduler.pattern synchronously. Keep the prior
        // performance (including any pending switch) until decode succeeds.
        if (lastPattern && playing) repl.scheduler.pattern = lastPattern;
        const cancelled = new Promise<void>((resolve) => {
          releaseWarm = resolve;
        });
        const cancelWait = () => releaseWarm?.();
        request?.addEventListener("abort", cancelWait, { once: true });
        try {
          const report = await withTimeout(
            Promise.race([rt.preloadPattern(upcoming, from, from + 2), cancelled]),
            PRELOAD_BUDGET_MS,
            () => new Error("The sounds are taking too long to load."),
          );
          if (report?.failed?.length) throw new Error(`Couldn’t load ${report.failed.join(", ")}.`);
        } catch (error) {
          session = previousSession;
          pickupWindow = previousWindow;
          repl.setCps(prevCps);
          rt.transport.refresh();
          const reason = error instanceof Error ? error.message : "Couldn’t prepare the sounds.";
          const d = diagnostic(ADAPTER_FEEDBACK.runtime, "error", `${reason} Press Play to retry.`, code);
          return done(outcomeOf(code, { diagnostics: [d, ...lint.diagnostics, ...extra], lint }));
        } finally {
          request?.removeEventListener("abort", cancelWait);
          releaseWarm = null;
        }
      }
      baseCps = tempo;
      noteWalkthroughTempo(baseCps);
      runningText = code;
      // Replacing a pending change retains the part that is still scheduled.
      // Keep at most two patterns, even over hundreds of live edits.
      const previous = transition
        ? repl.scheduler.lastEnd <= transition.at
          ? transition.before
          : transition.after
        : lastPattern;
      transition = undefined;
      if (queue && previous && candidate && playing && !stopped()) {
        transition = {
          before: previous,
          after: candidate,
          at: Math.floor(repl.scheduler.lastEnd) + 1,
          rate: () => tempo * cpsScale,
        };
        repl.scheduler.pattern = onDownbeat(transition);
        lastPattern = repl.scheduler.pattern;
      } else {
        lastPattern = candidate;
        if (candidate) repl.scheduler.pattern = candidate;
        if (start && playing && baseCps > 0) repl.setCps(baseCps * cpsScale);
      }
      tracks = [...session.tracks, ...session.band.map((b) => b.track)];
      // Once (a take): the scheduler plays only what starts before the last bar's end, from a stopped start (cycle 0).
      // When a pickup ribbon shifts score cycle `from` to scheduler cycle 0, adjust and clamp to one pass.
      if (evalOpts.once !== undefined) playOnce(repl, onceCyclesFor(evalOpts.once, pickupWindow));
      if (mutes.muted.size === 0 && mutes.solo === null && !hasOnsets) {
        extra.push(
          diagnostic(ADAPTER_FEEDBACK.silent, "info", "The code ran, but it plays no notes yet.", code),
        );
      }
      const panels = [...scopeRequests] as ScopePanel[];
      rt.scope.setPanels(opts.id, panels);
      if (!rt.transport.active || !rt.transport.get().playing) rt.transport.setActive(clockSource);
      ahead?.cancel();
      ahead = null;
      if (start && upcoming && !disposed && !stopped()) {
        if (!repl.scheduler.started) {
          try {
            if (baseCps > 0) repl.setCps(baseCps * cpsScale);
            await repl.start();
            if (disposed || stopped()) repl.scheduler.stop();
          } catch (err) {
            if (err !== cancelled)
              extra.push(
                diagnostic(
                  ADAPTER_FEEDBACK.audioLocked,
                  "warn",
                  String((err as Error)?.message ?? err),
                  code,
                ),
              );
          }
        }
        if (playing && !disposed && !stopped()) {
          const form = session.song ? songLengthBars(session.song.built.band.def) : formBarsOf(code);
          const bars = Math.min(form ?? WARM_AHEAD_BARS, WARM_AHEAD_BARS);
          ahead = rt.warmAhead(
            upcoming,
            from + 2,
            from + Math.max(2, bars),
            form == null ? () => repl.scheduler.now() : undefined,
          );
        }
      }
      rt.transport.refresh();
      if (external.length > 0) pushExternal([]);
      const meta = (repl.state as { miniLocations?: [number, number][] }).miniLocations ?? [];
      const outcome = outcomeOf(code, {
        ok: true,
        cps: baseCps,
        diagnostics: [...lint.diagnostics, ...extra],
        lint,
        miniLocations: meta.map(([a, b]) => [a, b] as [number, number]),
        tracks: [...session.tracks],
      });
      if (panels.length > 0) outcome.panels = panels;
      if (transition && !stopped() && playing) outcome.switchCycle = transition.at;
      return done(outcome);
    });
  }

  function staticize(): void {
    const pre = document.createElement("pre");
    pre.className = "oak-static-code";
    pre.textContent = view.state.doc.toString();
    teardown();
    root.replaceChildren(pre);
  }

  function teardown(): void {
    if (disposed) return;
    const wasPlaying = playing;
    disposed = true;
    audition.stop();
    releaseWarm?.();
    playing = false;
    ahead?.cancel();
    ahead = null;
    restoreTempo?.();
    restoreTempo = null;
    rt.editors.delete(opts.id);
    rt.budget.delete(opts.id);
    const release = releaseCoordinator.fn;
    releaseCoordinator.fn = null;
    try {
      mirror.repl.scheduler.stop(); // -> onToggle(false) -> drawer.stop + updateMiniLocations + cleanupDraw
    } catch {
      // ignore
    }
    release?.();
    // Closing a playing editor (leaving the page) must not leave its last chords ringing for seconds:
    // cut the voices already scheduled, as the panic key does. A stopped editor leaves the others alone.
    if (wasPlaying && !rt.disposed()) rt.coordinator.panic();
    rt.transport.clearActive(opts.id);
    try {
      mirror.drawer.stop();
      mirror.clear(); // the 4 document listeners
    } catch {
      // ignore
    }
    removeCaptured(captured); // kabelsalat's window 'message' listener
    for (const id of [...intervals]) {
      intervals.delete(id);
      WT.clearInterval(id);
    }
    for (const t of flashTimers) clearTimeout(t);
    flashTimers.clear();
    try {
      view.destroy();
    } catch {
      // ignore
    }
    root.replaceChildren();
    root.removeAttribute("style"); // StrudelMirror sets display, font-size and font-family inline
    root.classList.remove("oak-editor");
    try {
      draw.cleanupDraw(true, opts.id);
    } catch {
      // ignore
    }
    if (wasPlaying) opts.onToggle?.(false);
  }

  // The learner's Stop: the scheduler stops, and the notes it already started stop with it (a 4-second pad no
  // longer rings on for seconds; review:surfaces). Only when this editor was playing, so a Stop on a silent
  // editor never cuts another source's tail; the master ducks for 40 ms, so the cut does not click.
  function stopAndCut(): void {
    cancelDial();
    audition.stop();
    stopEpoch++;
    releaseWarm?.();
    ahead?.cancel();
    ahead = null;
    const wasPlaying = playing;
    mirror.repl.scheduler.stop();
    const active = rt.coordinator.get().activeId;
    if (wasPlaying && !rt.disposed() && (active === null || active === opts.id)) rt.coordinator.panic();
  }

  const handle: InternalEditor = {
    id: opts.id,
    audition,
    auditionPattern: () => lastPattern,
    view,
    get playing() {
      return playing && !disposed;
    },
    get disposed() {
      return disposed;
    },
    getCode: () => view.state.doc.toString(),
    recordingSource: () => ({
      code: view.state.doc.toString(),
      band,
      lint: lintCtx,
      lessonCtx: opts.lessonCtx,
    }),
    setCode(code, setOpts) {
      if (disposed) return;
      const undoable = setOpts?.undoable ?? true;
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: code },
        ...(typeof permissions === "object" && permissions.starter !== undefined
          ? { effects: setEditableEffect.of(editableOf(permissions, code)) }
          : {}),
        // A whole-draft change touches every recent edit. Without a history boundary,
        // typing just before or after an Apply can disappear with that Apply on Undo.
        annotations: [
          programmatic.of(true),
          Transaction.addToHistory.of(undoable),
          ...(undoable ? [isolateHistory.of("full")] : []),
        ],
      });
      opts.onChange?.(code);
    },
    evaluate,
    play: (playOpts) =>
      evaluate({ autostart: true, ...(playOpts?.once !== undefined ? { once: playOpts.once } : {}) }),
    stop() {
      if (!disposed) stopAndCut();
    },
    async toggle() {
      if (disposed) return;
      if (mirror.repl.scheduler.started) stopAndCut();
      else await evaluate({ autostart: true });
    },
    setDiagnostics(diagnostics) {
      pushExternal(diagnostics);
    },
    focusRanges(ranges) {
      if (!disposed) focusRangesIn(view, ranges);
    },
    setMarks(marks) {
      if (!disposed) view.dispatch({ effects: setMarksEffect.of(marks) });
    },
    flashRanges(ranges, ms = 600) {
      if (disposed || ranges.length === 0) return;
      const id = ++flashId;
      view.dispatch({ effects: addFlashEffect.of({ id, ranges }) });
      const timer = setTimeout(() => {
        flashTimers.delete(timer);
        if (!disposed) view.dispatch({ effects: removeFlashEffect.of(id) });
      }, ms);
      flashTimers.add(timer);
    },
    queryHaps(from, to) {
      // Static views and probes read the code's own sounds: plain sounds change only what is heard (Oak 2.0 W1).
      const wasPlain = plain;
      plain = false;
      try {
        return queryLiveHaps(lastPattern, from, to, tracks, mirror.repl.scheduler.cps);
      } finally {
        plain = wasPlain;
      }
    },
    editableRanges() {
      const st = view.state.field(editableField);
      if (st.kind === "all") return null;
      if (st.kind === "none") return [];
      return st.ranges.map((r) => ({ from: r.from, to: r.to }));
    },
    setEditable(next) {
      if (disposed || sameStarter(permissions, next)) return;
      permissions = next;
      view.dispatch({
        effects: [
          setEditableEffect.of(editableOf(next, view.state.doc.toString())),
          readOnly.reconfigure(EditorState.readOnly.of(next === true)),
        ],
      });
    },
    setUnlocked(unlocked: ReadonlySet<UnlockableId>) {
      lintCtx = { ...lintCtx, unlocked };
      lintCache = null;
      if (!disposed) relint(view);
    },
    setMutes(next) {
      mutes = copyMutes(next);
    },
    getMutes: () => copyMutes(mutes),
    setBand(next) {
      band = next;
    },
    setPlainSounds(on) {
      plain = on;
    },
    plainSounds: () => plain,
    setLintFloor(floor) {
      if (floor === lintFloor) return;
      lintFloor = floor;
      if (disposed) return;
      try {
        view.dispatch(
          setDiagnostics(view.state, toCmDiagnostics(aboveFloor(external, lintFloor), view.state.doc.length)),
        );
      } catch {
        // view destroyed meanwhile
      }
      relint(view);
    },
    setCpsScale(scale) {
      const next = Number.isFinite(scale) && scale > 0 ? scale : 1;
      if (next === cpsScale) return;
      const prev = cpsScale;
      cpsScale = next;
      if (disposed) return;
      // The next pattern's base tempo takes effect at its bar boundary.
      // Until then practice speed scales the tempo already in the clock.
      const current = mirror.repl.scheduler.cps / prev;
      const unscaled =
        transition && mirror.repl.scheduler.lastEnd <= transition.at ? current : (baseCps ?? current);
      if (unscaled !== null && unscaled > 0) {
        mirror.repl.setCps(unscaled * cpsScale);
        rt.transport.refresh();
      }
    },
    dispose() {
      teardown();
    },
    evict() {
      if (disposed) return;
      staticize();
      opts.onEvicted?.();
    },
  };

  view.dom.addEventListener("focusin", () => rt.budget.touch(opts.id));

  rt.editors.set(opts.id, handle);
  rt.budget.touch(opts.id);
  return handle;
}
