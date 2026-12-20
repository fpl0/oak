// The song beside the code (contracts §6.6 X1: "worked phrase by phrase with A/B"): Oak's rendition of the chosen
// song as a pattern source, through Transcribe's public pieces — its pattern transport (one pattern with the
// learner's code, A/B as a mute switch, rate, transposition, the A–B loop in bars), its bar timeline and its
// transport controls and keys (ux §7.10 "Transcription"). The answer key is played, never shown.
import type { SongDef } from "@oak/api";
import { type RealismLevelId, type RealismSpec, realismSpec } from "@oak/strudel";
import { bpmToCps } from "@oak/theory";
import { useEffect, useMemo, useRef, useState } from "react";
import { getOak } from "../../lib/oak.ts";
import {
  loopOf,
  loopOfBars,
  setLoopPoint,
  shiftLoop,
  stepRate,
  stepSemitones,
} from "../../transcribe/grid.ts";
import { type TranscribeAction, transcribeBindings } from "../../transcribe/keys.ts";
import { BarTimeline } from "../../transcribe/SourceView.tsx";
import { REF_PREFIX, type StimulusCode } from "../../transcribe/stimulus-code.ts";
import { TransportControls } from "../../transcribe/TransportControls.tsx";
import { createPatternTransport, type TranscribeTransport } from "../../transcribe/transport.ts";
import { useTransportState } from "../../transcribe/use-transport.ts";
import { keyScope, useHotkeys } from "../../ui/keys/KeymapProvider.tsx";
import { Button } from "../../ui/kit/Button.tsx";
import { Skeleton } from "../../ui/kit/basics.tsx";
import { Callout } from "../../ui/kit/Controls.tsx";
import { arrangementWindow, compareFrom } from "./arrangement.ts";
import { songCycles } from "./phrases.ts";

export type SongLayer = "melody" | "bass" | "chords" | "drums";
const LABEL: Record<SongLayer, string> = { melody: "mel", bass: "bass", chords: "chords", drums: "drums" };

/** Swing units per bar for `swingBy(amount, unitsPerBar)` given meter and subdivision (8 or 16). */
function swingUnitsPerBar(meter: SongDef["meter"], subdivision: number): number {
  const [num, den] = meter.split("/").map(Number) as [number, number];
  const quarters = (num * 4) / den;
  return subdivision === 16 ? quarters * 2 : quarters;
}

/** Deterministic seed from a song id so replays of the same song sound identical. */
function songSeed(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Realism spec for a capstone song source: the song's own swing from R0, plus any capstone realism level. */
export function songRealism(
  song: Pick<SongDef, "id" | "meter" | "swing">,
  level: RealismLevelId = 0,
): RealismSpec {
  return realismSpec(level, {
    seed: songSeed(song.id),
    ...(song.swing
      ? {
          songSwing: {
            amount: song.swing.amount,
            unitsPerBar: swingUnitsPerBar(song.meter, song.swing.subdivision),
          },
        }
      : {}),
  });
}

/** The answer key's layers as one hidden pattern (`ref_mel: …`), each with a sound if its layer names none. */
export function songStimulus(song: Pick<SongDef, "answerKey">, layers: readonly SongLayer[]): StimulusCode {
  const lines: string[] = [];
  const tracks: string[] = [];
  const want: SongLayer[] =
    song.answerKey.layers.drums && layers.length > 1 && !layers.includes("drums")
      ? [...layers, "drums"]
      : [...layers];
  for (const l of want) {
    const code = song.answerKey.layers[l];
    if (!code) continue;
    const label = `${REF_PREFIX}${LABEL[l]}`;
    const sound =
      l === "drums" || /\.s\(|\.sound\(|^\s*s\(/.test(code)
        ? ""
        : l === "bass"
          ? '.s("piano").gain(0.9)'
          : '.s("piano")';
    lines.push(`${label}: ${code}${sound}`);
    tracks.push(label);
  }
  return { code: lines.join("\n"), tracks };
}

export interface SongSourceHandle {
  loopBars(fromBar: number, bars: number): void;
}

export function SongSource({
  song,
  layers,
  realismLevel = 0,
  focus,
  code,
  onReady,
}: {
  song: SongDef;
  layers: readonly SongLayer[];
  /** Capstone realism level (0 by default; CF-T uses fixed R2 per CF.ts). */
  realismLevel?: RealismLevelId;
  /** A part that still differs after an attempt. A fresh section starts with the whole band. */
  focus: { key: string; layer: SongLayer } | null;
  /** The learner's code now (A/B compares with it). */
  code: string;
  onReady?(h: SongSourceHandle | null): void;
}) {
  const [load, setLoad] = useState<
    { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; t: TranscribeTransport }
  >({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [pendingA, setPendingA] = useState<number | null>(null);
  const cycles = songCycles(song);
  const layerKey = layers.join(",");
  const { total, offset } = useMemo(
    () =>
      arrangementWindow(
        code,
        cycles,
        (song.answerKey.sections ?? []).map((s) => s.bars[1] - s.bars[0] + 1),
      ),
    [code, cycles, song],
  );
  const [custom, setCustom] = useState<{ total: number; start: number } | null>(null);
  const start = custom?.total === total ? custom.start : offset;
  const mine = useMemo(() => compareFrom(code, start), [code, start]);
  const codeRef = useRef(mine);
  codeRef.current = mine;

  useEffect(() => {
    let live = true;
    let made: TranscribeTransport | null = null;
    setLoad({ kind: "loading" });
    (async () => {
      const oak = await getOak();
      if (!live) return;
      await oak.preload({ sounds: [{ s: "piano" }] }).catch(() => undefined);
      if (!live) return;
      made = await createPatternTransport({
        player: oak.createPatternPlayer(),
        ref: songStimulus(song, layerKey.split(",") as SongLayer[]),
        bars: cycles,
        cps: bpmToCps(song.bpm, song.meter),
        realism: songRealism(song, realismLevel),
        // The hidden player lints as the Studio does: the rendition's `ref_…` parts and anything the learner
        // writes are heard, never blocked (a locked tool is a hint there).
        lint: {
          profile: "studio",
          unlocked: new Set(),
          allowPreview: true,
          meter: song.meter,
          key: song.key,
        },
      });
      if (!live) {
        made.dispose();
        return;
      }
      setLoad({ kind: "ready", t: made });
    })().catch((e: unknown) => {
      if (live) setLoad({ kind: "error", message: e instanceof Error ? e.message : String(e) });
    });
    return () => {
      live = false;
      made?.dispose();
    };
  }, [song, layerKey, cycles, attempt, realismLevel]);

  const transport = load.kind === "ready" ? load.t : null;
  const state = useTransportState(transport);
  useEffect(() => {
    void transport?.setMineCode(mine);
  }, [transport, mine]);

  useEffect(() => {
    if (!transport) {
      onReady?.(null);
      return;
    }
    const barSec = transport.state.durationS / Math.max(1, cycles);
    onReady?.({
      loopBars: (fromBar, bars) => transport.setLoop(loopOfBars({ downbeatS: 0, barSec }, fromBar, bars)),
    });
    return () => onReady?.(null);
  }, [transport, cycles, onReady]);

  useEffect(() => {
    if (transport?.state.sourceMuted?.length) transport.setSourceMutes([]);
  }, [transport, focus?.key]);
  useEffect(() => {
    if (state?.loop) setPendingA(null);
  }, [state?.loop]);
  const grid = { downbeatS: 0, barSec: (state?.durationS ?? 0) / Math.max(1, cycles) };
  const syncMine = () => transport?.setMineCode(codeRef.current);
  const act = (a: TranscribeAction) => {
    if (!transport || !state) return;
    switch (a) {
      case "play":
        if (!state.playing && state.side !== "source") void syncMine();
        void transport.toggle();
        return;
      case "setA":
      case "setB": {
        const { time, loop, durationS } = transport.state;
        if (a === "setA" && !loop) {
          setPendingA(time);
          return;
        }
        const span =
          a === "setB" && pendingA !== null
            ? loopOf(pendingA, time, durationS)
            : setLoopPoint(loop, a === "setA" ? "A" : "B", time, durationS, grid);
        if (span) {
          transport.setLoop(span);
          setPendingA(null);
        }
        return;
      }
      case "prevBar":
      case "nextBar": {
        setPendingA(null);
        const here = state.loop ?? loopOfBars(grid, Math.floor(state.time / grid.barSec), 1);
        transport.setLoop(shiftLoop(here, grid, a === "prevBar" ? -1 : 1, state.durationS));
        return;
      }
      case "loop":
        setPendingA(null);
        transport.setLoop(state.loop ? null : loopOfBars(grid, Math.floor(state.time / grid.barSec), 1));
        return;
      case "rateDown":
      case "rateUp":
        transport.setRate(stepRate(state.rate, a === "rateUp" ? 1 : -1));
        return;
      case "semiDown":
      case "semiUp":
        transport.setSemitones(stepSemitones(state.semitones, a === "semiUp" ? 1 : -1));
        return;
      case "abToggle":
        void syncMine()?.then(() => transport.setSide(transport.state.side === "source" ? "mine" : "source"));
        return;
      case "overlay":
        void syncMine()?.then(() => transport.setSide(transport.state.side === "both" ? "source" : "both"));
        return;
      default:
        return;
    }
  };
  const usable: readonly TranscribeAction[] = [
    "play",
    "setA",
    "setB",
    "prevBar",
    "nextBar",
    "loop",
    "rateDown",
    "rateUp",
    "semiDown",
    "semiUp",
    "abToggle",
    "overlay",
  ];
  useHotkeys(transcribeBindings(act, (a) => transport !== null && usable.includes(a)));

  if (load.kind === "error")
    return (
      <Callout
        tone="attention"
        title="The song didn't load"
        actions={
          <Button size="sm" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </Button>
        }
      >
        {load.message}
      </Callout>
    );
  if (!transport || !state)
    return (
      <div className="flex flex-col gap-2" role="status" aria-busy="true" aria-label="Loading the song">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-[112px] w-full" />
      </div>
    );
  const parts = state.sourceTracks ?? [];
  const target = focus ? REF_PREFIX + LABEL[focus.layer] : null;
  const muted = Boolean(state.sourceMuted?.length);
  return (
    <section
      aria-label="The song"
      className="flex flex-col gap-2"
      data-testid="song-source"
      data-song={song.id}
      {...keyScope("transcription")}
    >
      <TransportControls
        onPlay={() => act("play")}
        onSide={(side) => void syncMine()?.then(() => transport.setSide(side))}
        state={state}
        grid={grid}
        pendingA={pendingA}
        pickup={song.pickup !== undefined}
        setRate={(value) => transport.setRate(value)}
        setSemitones={(value) => transport.setSemitones(value)}
        onRate={(d) => transport.setRate(stepRate(transport.state.rate, d))}
        onSemitones={(d) => transport.setSemitones(stepSemitones(transport.state.semitones, d))}
        onCents={() => {}}
        onToggleLoop={() => act("loop")}
        onSetPoint={(point) => act(point === "A" ? "setA" : "setB")}
      />
      {total > cycles && (
        <div
          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-2"
          data-testid="song-window"
        >
          <label className="flex items-center gap-2">
            Compare source bar 1 with my bar
            <select
              className="rounded-control border border-border bg-surface px-2 py-1 text-text"
              value={start}
              onChange={(event) => setCustom({ total, start: Number(event.target.value) })}
            >
              {Array.from({ length: total - cycles + 1 }, (_, i) => (
                <option key={i} value={i}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
          <span>Use Play in the editor to hear all {total} bars.</span>
          {custom?.total === total && (
            <Button size="sm" variant="ghost" onClick={() => setCustom(null)}>
              Reset to bar {offset + 1}
            </Button>
          )}
        </div>
      )}
      {focus && target && parts.length > 1 && parts.includes(target) && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-text-2" data-testid="focus-layer">
          <span>Source</span>
          {([false, true] as const).map((solo) => (
            <Button
              key={String(solo)}
              size="sm"
              variant={solo === muted ? "secondary" : "ghost"}
              aria-pressed={solo === muted}
              onClick={() => {
                transport.setSourceMutes(solo ? parts.filter((t) => t !== target) : []);
                if (transport.state.side === "mine") transport.setSide("source");
              }}
            >
              {solo
                ? focus.layer === "melody"
                  ? "Melody only"
                  : focus.layer === "bass"
                    ? "Bass only"
                    : focus.layer === "drums"
                      ? "Drums only"
                      : "Chords only"
                : "Full mix"}
            </Button>
          ))}
          <span>Follow one part, then check it against the band.</span>
        </div>
      )}
      <BarTimeline
        transport={transport}
        state={state}
        bars={cycles}
        meter={song.meter}
        swing={!!song.swing}
        pickup={song.pickup !== undefined}
      />
    </section>
  );
}
