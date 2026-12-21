// Static analysis mode (architecture §2.2 "Analysis path"): evaluate WITHOUT playing through the browser
// grader host, so the roll and the staff show code that has not been run. Debounced on edits (300 ms),
// immediate after an evaluation. A failed analysis keeps the last good model on screen (Strudel keeps
// playing the last good pattern too) and reports the error beside it. The Band is what the editor plays: a plain
// Band through `bandCodeFor` (key and form follow, register fold) with its tracks kept by label, a unit song
// composed in the grader's realm by the adapter's own composer (spec §5.2).

import type { KeySpec, LintContext, MeterId, MeterSpec, PickupSpec, SwingSpec } from "@oak/content-kit";
import type { GraderErrorInfo, GraderHost } from "@oak/grader";
import type { StaffKind } from "@oak/notation";
import { type BandSetup, bandCodeFor, type SongBand, songBandToWire } from "@oak/strudel";
import { useCallback, useEffect, useRef, useState } from "react";
import { atEditorTempo } from "../lib/meter.ts";
import { buildModel, type WorkbenchModel } from "./model.ts";

export interface AnalysisOptions {
  prelude?: string;
  bars: number;
  meter: MeterId;
  guideMeter?: MeterSpec;
  key: KeySpec | null;
  lint: LintContext;
  band: BandSetup | null;
  staff: StaffKind | false;
  staffLabels: "none" | "degree" | "solfege" | "counts";
  debounceMs: number;
  /** A declared pickup (Wave 4): the harmony's bars and the staff's first bar follow it. */
  pickup?: PickupSpec | null;
  /** A declared swing (contracts §6.10): prints "Swing 8ths" / "Swing 16ths" above plain eighths on the staff. */
  swing?: SwingSpec | null;
  /** The Band parts heard (the step's tracks less the muted ones); the harmony reads only these. */
  bandHeard?: readonly string[] | null;
  /** The editor pulse used by the Band, transport, practice speed and score if the code sets none. */
  defaultBpm?: number;
  /** Wave 7: chord symbols on the staff in jazz glyphs (`tb.feature.jazz-glyphs`). */
  chordStyle?: "lead-sheet" | "jazz";
}

export interface AnalysisState {
  model: WorkbenchModel | null;
  /** The code the model was built from. */
  code: string | null;
  error: GraderErrorInfo | null;
  /** The code the error belongs to. */
  errorCode: string | null;
  pending: boolean;
}

const INITIAL: AnalysisState = { model: null, code: null, error: null, errorCode: null, pending: false };

/** What makes a song analyse differently: its version and style, tempo, takes, who owns each cell, today's Make. */
function songShape(song: SongBand): string {
  const grid = [...song.grid].map(([cell, owner]) => `${cell}=${owner}`).join(",");
  const live = song.live ? `${song.live.step.lesson}:${[song.live.sections].flat().join("+")}` : "";
  const takes = song.sources.map((s) => `${s.sourceId}:${s.code.length}`).join(",");
  return `${song.def.id}@${song.def.version}|${song.flavour}|${song.bpm}|${takes}|${grid}|${live}|${song.oakCode?.length ?? ""}`;
}

export function useAnalysis(
  grader: GraderHost | null,
  code: string,
  opts: AnalysisOptions,
): AnalysisState & { analyzeNow(code: string): void } {
  const [state, setState] = useState<AnalysisState>(INITIAL);
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const seq = useRef(0);
  const abort = useRef<AbortController | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastRunRef = useRef<{ code: string; shape: string } | null>(null);

  const lintKey = `${opts.lint.profile}|${opts.lint.allowPreview}|${JSON.stringify("extraNames" in opts.lint ? opts.lint.extraNames : [])}|${[...opts.lint.unlocked].sort().join(",")}`;
  const shape = `${opts.bars}|${opts.meter}:${opts.guideMeter?.grouping.join("+") ?? ""}|${opts.defaultBpm}|${opts.key?.tonic}:${opts.key?.mode}|${opts.band?.code ?? ""}:${opts.band?.tracks.join("+") ?? ""}|${opts.band?.song ? songShape(opts.band.song) : ""}|${opts.staff}|${opts.staffLabels}|${opts.pickup ? opts.pickup.units.join("/") : ""}|${opts.swing ? `${opts.swing.subdivision}:${opts.swing.amount}` : ""}|${opts.bandHeard?.join("+") ?? "*"}|${opts.chordStyle ?? ""}|${lintKey}|${opts.prelude ?? ""}`;
  const shapeRef = useRef(shape);
  shapeRef.current = shape;

  const clearTimer = useCallback(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const run = useCallback(
    (src: string) => {
      if (!grader) return;
      clearTimer();
      lastRunRef.current = { code: src, shape: shapeRef.current };
      const o = optsRef.current;
      abort.current?.abort();
      const ctl = new AbortController();
      abort.current = ctl;
      const my = ++seq.current;
      setState((s) => ({ ...s, pending: true }));
      const evalOpts = {
        mode: "lesson" as const,
        ...(o.prelude === undefined ? {} : { prelude: o.prelude }),
        bars: o.bars,
        lint: o.lint,
        meter: o.meter,
        // What the editor plays: the roll, the chips and the harmony show it. A plain Band keeps only the parts
        // the step asked for (by label); a unit song is composed around this code as the live Make.
        ...(o.band?.song
          ? { song: songBandToWire(o.band.song) }
          : o.band
            ? {
                band: bandCodeFor(o.band, {
                  key: o.key,
                  defaultBpm: o.defaultBpm ?? 120,
                  meter: o.meter,
                  learnerCode: src,
                }),
                bandTracks: o.band.tracks,
              }
            : {}),
      };
      grader
        .analyze(src, evalOpts, ctl.signal)
        .then((result) => {
          // A newer run owns the state; an aborted run with no replacement clears pending.
          if (my !== seq.current) return;
          if (ctl.signal.aborted) {
            setState((s) => (s.pending ? { ...s, pending: false } : s));
            return;
          }
          const timed = result.ok ? atEditorTempo(result, o.meter, o.defaultBpm) : result;
          const songSections = o.band?.song
            ? (() => {
                let startBar = 0;
                return o.band.song.def.sections.map((s) => {
                  const span = {
                    startBar,
                    bars: s.bars,
                    text: s.type.replace(/^./, (c) => c.toUpperCase()),
                  };
                  startBar += s.bars;
                  return span;
                });
              })()
            : undefined;
          const out = buildModel(src, timed, {
            meter: o.guideMeter ?? o.meter,
            key: o.key,
            staff: o.staff,
            staffLabels: o.staffLabels,
            pickup: o.pickup ?? null,
            ...(o.swing ? { swing: o.swing } : {}),
            bandHeard: o.bandHeard ?? null,
            ...(songSections ? { songSections } : {}),
            ...(o.chordStyle ? { chordStyle: o.chordStyle } : {}),
          });
          if (out.ok) setState({ model: out.model, code: src, error: null, errorCode: null, pending: false });
          else setState((s) => ({ ...s, error: out.error, errorCode: src, pending: false }));
        })
        .catch((err: unknown) => {
          if (my !== seq.current) return;
          if (ctl.signal.aborted) {
            setState((s) => (s.pending ? { ...s, pending: false } : s));
            return;
          }
          const message = err instanceof Error ? err.message : String(err);
          setState((s) => ({ ...s, error: { kind: "internal", message }, errorCode: src, pending: false }));
        });
    },
    [grader, clearTimer],
  );

  // First analysis of a mounted workbench and any shape change run at once; code edits debounce.
  // Shape covers key, meter, bars, band, staff kind and lint unlocks (which often arrive after mount).
  useEffect(() => {
    if (!grader) {
      clearTimer();
      abort.current?.abort();
      abort.current = null;
      lastRunRef.current = null;
      setState((s) => (s.pending ? { ...s, pending: false } : s));
      return;
    }
    const prev = lastRunRef.current;
    if (prev && prev.code === code && prev.shape === shape) return;
    if (!prev || prev.shape !== shape) {
      run(code);
      return;
    }
    clearTimer();
    timer.current = setTimeout(() => {
      timer.current = null;
      run(code);
    }, optsRef.current.debounceMs);
    return clearTimer;
  }, [grader, code, shape, run, clearTimer]);

  useEffect(
    () => () => {
      clearTimer();
      abort.current?.abort();
      abort.current = null;
      // A remount (StrictMode in dev, or a kept-alive view) analyses at once again instead of waiting for
      // the debounce with the aborted run's state on screen.
      lastRunRef.current = null;
      setState((s) => (s.pending ? { ...s, pending: false } : s));
    },
    [clearTimer],
  );

  return { ...state, analyzeNow: run };
}
