// The source on top of the project (ux §9 Transcription Studio): own audio as a waveform (wavesurfer 8 through
// `@oak/audio/waveview`: zoom, the A–B loop as a draggable region, named sections, bar lines from the tempo
// and first downbeat, a spectrogram on request); a pattern source as a bar timeline (contracts §6.12: "a bar
// timeline replaces the waveform and spectrogram"). Drag across either to set the loop.
import type { TranscriptionPlayer } from "@oak/audio";
import type { WaveView } from "@oak/audio/waveview";
import { clsx } from "clsx";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { countedMeter, pulseWeight } from "../lib/meter.ts";
import {
  type BarGrid,
  barLabelEvery,
  barLines,
  beatTicks,
  type ClaveSpec,
  claveSideOfBar,
  claveStrokesInBar,
  claveText,
  draggedLoop,
  feelText,
  formatTime,
  type GridFeel,
  type GridTick,
  gridTicks,
  isCompound,
  type Loop,
} from "./grid.ts";
import type { KeyRibbonSegment } from "./keyplan.ts";
import type { TranscribeTransport, TransportState } from "./transport.ts";

export interface Section {
  id: string;
  label: string;
  startS: number;
  endS: number;
}

const cssVar = (name: string, fallback: string) => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
};
const withAlpha = (color: string, a: number) =>
  /^#[0-9a-f]{6}$/i.test(color)
    ? `rgba(${Number.parseInt(color.slice(1, 3), 16)}, ${Number.parseInt(color.slice(3, 5), 16)}, ${Number.parseInt(color.slice(5, 7), 16)}, ${a})`
    : color;

interface RegionsLike {
  addRegion(o: Record<string, unknown>): {
    id: string;
    start: number;
    end: number;
    element?: HTMLElement | null;
    remove(): void;
  };
  enableDragSelection(o: Record<string, unknown>, threshold?: number): () => void;
  on(ev: string, cb: (r: { id: string; start: number; end: number; remove(): void }) => void): () => void;
  getRegions(): { id: string; remove(): void }[];
}

export function Waveform({
  transport,
  state,
  buffer,
  grid,
  sections,
  zoom,
  spectrogram,
  theme,
  unitsPerBar = 4,
  swing = false,
  meter,
  feel,
  grouping = null,
  clave = null,
  checkBar = null,
}: {
  transport: TranscribeTransport;
  state: TransportState;
  buffer: AudioBuffer;
  grid: BarGrid | null;
  sections: readonly Section[];
  /** Pixels per second; 0 = fit. */
  zoom: number;
  spectrogram: boolean;
  theme: string;
  /** Beats in a bar (the meter's tempo units): beat ticks once zoomed in far enough. */
  unitsPerBar?: number;
  /** The recording swings: off-beat eighths are marked at two thirds of the beat (contracts §6.10). */
  swing?: boolean;
  /**
   * Wave 6: the meter and feel of the grid (`gridTicks`): triplets, and a compound meter's dotted-quarter beats in
   * three. Given, they replace `unitsPerBar` and `swing`.
   */
  meter?: string | null;
  feel?: GridFeel;
  /** Wave 7: an odd meter's declared grouping (7/8 as 3+2+2); default the meter's own. */
  grouping?: readonly number[] | null;
  /** Wave 7: the two-bar clave grid laid over the bars (K cycles it), each stroke marked. */
  clave?: ClaveSpec | null;
  /** One-based downbeat being checked on a personal recording. */
  checkBar?: number | null;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<WaveView | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const regionsRef = useRef<RegionsLike | null>(null);
  const freeDrag = useRef(false);
  const ticks =
    meter !== undefined
      ? gridTicks(meter, feel ?? (swing ? "swing" : "straight"), grouping)
      : beatTicks(unitsPerBar, swing);
  const count = useRef({ grid, ticks });
  count.current = { grid, ticks };
  const tRef = useRef(transport);
  tRef.current = transport;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let live = true;
    let v: WaveView | null = null;
    const offs: (() => void)[] = [];
    (async () => {
      const [{ createWaveView }, { computePeaks }] = await Promise.all([
        import("@oak/audio/waveview"),
        import("@oak/audio"),
      ]);
      if (!live) return;
      // The view needs a player only to seek, set the loop and read the playhead: the transport is that player.
      const player = {
        seek: (s: number) => tRef.current.seek(s),
        setLoop: (l: Loop | null) => tRef.current.setLoop(l),
        get state() {
          return { time: tRef.current.state.time };
        },
      } as unknown as TranscriptionPlayer;
      const accent = cssVar("--oak-accent", "#4a6b52");
      v = createWaveView({
        container: el,
        selectThroughLoop: true,
        player,
        peaks: computePeaks(buffer),
        durationS: buffer.duration,
        audio: buffer,
        spectrogram,
        height: 112,
        colors: {
          wave: cssVar("--oak-text-3", "#8a8f98"),
          progress: accent,
          cursor: cssVar("--oak-danger", "#c0392b"),
          loop: withAlpha(accent, 0.22),
          section: withAlpha(cssVar("--oak-text-3", "#8a8f98"), 0.12),
        },
      });
      const regions = v.wavesurfer
        .getActivePlugins()
        .find((p) => typeof (p as unknown as RegionsLike).enableDragSelection === "function") as unknown as
        | RegionsLike
        | undefined;
      if (regions) {
        regionsRef.current = regions;
        offs.push(regions.enableDragSelection({ color: withAlpha(accent, 0.22) }, 4));
        // A dragged-out span becomes the A–B loop (and the temporary region goes away).
        offs.push(
          regions.on("region-created", (r) => {
            if (!r.id.startsWith("region-")) return;
            const loop = draggedLoop(
              r.start,
              r.end,
              buffer.duration,
              freeDrag.current ? null : count.current.grid,
              count.current.ticks,
              v?.wavesurfer.getWrapper().scrollWidth ?? el.clientWidth,
            );
            r.remove();
            if (loop) tRef.current.setLoop(loop);
          }),
        );
      }
      setView(v);
    })().catch((e: unknown) => setFailed(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
      for (const off of offs) off();
      regionsRef.current = null;
      v?.dispose();
      setView(null);
    };
    // A new spectrogram setting or theme redraws the view (wavesurfer has no live colour or plugin swap).
  }, [buffer, spectrogram, theme]);

  const displayLoop = state.beatPreview ?? state.loop;
  useEffect(() => {
    view?.setLoopRegion(displayLoop);
  }, [view, displayLoop?.startS, displayLoop?.endS]);
  useEffect(() => {
    view?.setSections(
      sections.map((s) => ({ id: `sec-${s.id}`, startS: s.startS, endS: s.endS, label: s.label })),
    );
  }, [view, sections]);
  useEffect(() => {
    view?.zoom(zoom);
  }, [view, zoom]);
  // Bar lines as markers (a region with no length is a marker); bar numbers every bar, or every 4th when dense.
  useEffect(() => {
    const regions = regionsRef.current;
    if (!view || !regions) return;
    const made: ReturnType<RegionsLike["addRegion"]>[] = [];
    view.wavesurfer.once("ready", () => undefined);
    if (grid) {
      const lines = barLines(grid, buffer.duration);
      const width = host.current?.clientWidth ?? 1000;
      const pxPerSec = zoom > 0 ? zoom : width / Math.max(1e-3, buffer.duration);
      const every = barLabelEvery(pxPerSec * grid.barSec, lines.length);
      const color = cssVar("--oak-text-2", "#555");
      const accent = cssVar("--oak-accent", "#4a6b52");
      // Bar lines a few pixels apart would paint the waveform over: then only the numbered ones are drawn.
      const crowded = pxPerSec * grid.barSec < 6;
      for (const l of lines) {
        const selected = l.bar + 1 === checkBar;
        if (!selected && crowded && l.bar % every !== 0) continue;
        const nearCheck = checkBar !== null && Math.abs(checkBar - 1 - l.bar) * pxPerSec * grid.barSec < 28;
        const numbered = selected || (!nearCheck && l.bar % every === 0);
        made.push(
          regions.addRegion({
            id: `bar-${l.bar}`,
            start: l.t,
            drag: false,
            resize: false,
            color: selected ? accent : withAlpha(color, l.bar % 4 === 0 ? 0.55 : 0.25),
            ...(numbered ? { content: String(l.bar + 1) } : {}),
          }),
        );
      }
      // Beats (and the off-beat eighths, swung or straight) once there is room to see them.
      const all: readonly Pick<GridTick, "at" | "kind">[] =
        meter !== undefined
          ? gridTicks(meter, feel ?? (swing ? "swing" : "straight"), grouping)
          : beatTicks(unitsPerBar, swing);
      const beats = all.filter((t) => t.kind === "beat").length || unitsPerBar;
      const marked =
        meter !== undefined ? feel === "swing" || feel === "triplet" || all.length > beats * 2 : swing;
      const pxPerBeat = (pxPerSec * grid.barSec) / beats;
      // The clave's strokes, from the first downbeat on, once a bar is wide enough to tell its eighths apart.
      if (clave && pxPerSec * grid.barSec >= 48 && lines.length <= 400) {
        const strokeColor = cssVar("--oak-accent-2", "#b7791f");
        for (const l of lines)
          for (const at of claveStrokesInBar(clave, l.bar)) {
            const t = l.t + at * grid.barSec;
            if (t > buffer.duration) continue;
            made.push(
              regions.addRegion({
                id: `clave-${l.bar}-${at.toFixed(4)}`,
                start: t,
                end: t + Math.min(0.06, grid.barSec / 16),
                drag: false,
                resize: false,
                color: withAlpha(strokeColor, 0.55),
              }),
            );
          }
      }
      if (pxPerBeat >= 18 && lines.length * beats <= 1600) {
        const five = meter === "5/4" ? countedMeter(meter, grouping ?? undefined) : null;
        const ticks = all.filter((t) => t.at > 0 && (t.kind === "beat" || pxPerBeat >= 36));
        for (const l of lines)
          for (const t of ticks) {
            const at = l.t + t.at * grid.barSec;
            if (at > buffer.duration) continue;
            const group = five && t.kind === "beat" && pulseWeight(five, Math.round(t.at * 5)) === "group";
            made.push(
              regions.addRegion({
                id: `tick-${l.bar}-${t.at.toFixed(4)}`,
                start: at,
                drag: false,
                resize: false,
                color: withAlpha(color, group ? 0.3 : t.kind === "beat" ? 0.14 : marked ? 0.12 : 0.07),
              }),
            );
          }
      }
    }
    // Grid lines and clave strokes are also passive. A learner often
    // starts a selection exactly on one of these downbeats.
    for (const marker of made) if (marker.element) marker.element.style.pointerEvents = "none";
    return () => {
      for (const r of made) r.remove();
    };
  }, [
    view,
    grid?.barSec,
    grid?.downbeatS,
    checkBar,
    buffer,
    zoom,
    unitsPerBar,
    swing,
    meter,
    feel,
    grouping?.join("+"),
    clave?.type,
    clave?.direction,
  ]);

  return (
    <div className="relative">
      <div
        ref={host}
        className="oak-wave min-h-[128px] overflow-hidden rounded-control bg-surface-2"
        data-testid="waveform"
        onPointerDownCapture={(e) => {
          freeDrag.current = e.altKey;
        }}
        role="img"
        aria-label={`Waveform of your recording, ${formatTime(buffer.duration)} long. Drag across it to set a loop. Hold Alt when starting to drag for a free selection. Drag a loop edge to resize it, or its handle to move it.${clave ? ` ${claveText(clave)} marked over the bars.` : ""}`}
      />
      {failed ? <p className="mt-1 text-sm text-issue">The waveform could not be drawn: {failed}</p> : null}
    </div>
  );
}

/** A section, chorus or line mark over the timeline (song.ts `timelineMarks`). */
export interface TimelineMarkView {
  cycle: number;
  text: string;
  kind: "section" | "line";
}

/**
 * A pattern source's bar timeline: one cell per bar, the playhead, the loop; drag or click to loop bars. Wave 5:
 * section, chorus and line marks over the bars; beat ticks with the off-beat eighths at their swung place when
 * the item swings ("Swing 8ths"); the span being worked outlined; a check's result bar by bar.
 */
export function BarTimeline({
  transport,
  state,
  bars,
  pickup,
  marks = [],
  swing = false,
  unitsPerBar = 4,
  current = null,
  barMarks,
  meter,
  feel,
  keys = null,
  barButtons = true,
  height = 112,
  grouping = null,
  clave = null,
}: {
  transport: TranscribeTransport;
  state: TransportState;
  /** Cycles of the material (the pickup bar counts as one). */
  bars: number;
  /** Cycle 0 is a pickup bar: bars are numbered from the first full bar. */
  pickup: boolean;
  marks?: readonly TimelineMarkView[];
  swing?: boolean;
  unitsPerBar?: number;
  /** The phrase or line being worked, in cycles. */
  current?: { fromBar: number; bars: number } | null;
  /** The last check, per cycle: the bars it named and the ones it found right. */
  barMarks?: ReadonlyMap<number, "ok" | "issue">;
  /**
   * Wave 6: the meter and feel of the grid (`gridTicks`): triplets drawn three to the beat, a compound meter's
   * dotted-quarter beats in three. Given, they replace `unitsPerBar` and `swing` for the ticks.
   */
  meter?: string | null;
  feel?: GridFeel;
  /** Wave 6: the source's key plan as a ribbon over the bars (keyplan.ts `keyRibbon`); drawn when it changes key. */
  keys?: readonly KeyRibbonSegment[] | null;
  /**
   * The row of "loop this bar" buttons under the bars. Off for a whole tune (a standard's 32 bars), where the form
   * strip loops sections and the keys loop bars (L, Alt+←/→); a drag across the bars still sets any loop.
   */
  barButtons?: boolean;
  /** Pixels (default 112). */
  height?: number;
  /** Wave 7: an odd meter's declared grouping (7/8 as 3+2+2); default the meter's own. */
  grouping?: readonly number[] | null;
  /**
   * Wave 7: the two-bar clave grid (R3.L02, the CLAVE lens's strip): each bar's strokes marked and the side it
   * holds ("3" or "2"), counted from the first full bar.
   */
  clave?: ClaveSpec | null;
}) {
  const barSec = state.durationS / Math.max(1, bars);
  const drag = useRef<number | null>(null);
  const [hover, setHover] = useState<[number, number] | null>(null);
  const loopFrom = state.loop ? Math.round(state.loop.startS / barSec) : null;
  const loopTo = state.loop ? Math.round(state.loop.endS / barSec) : null;
  const pos = state.durationS > 0 ? Math.min(1, state.time / state.durationS) : 0;
  const barOf = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(bars - 1, Math.floor(((e.clientX - r.left) / r.width) * bars)));
  };
  const setBars = (a: number, b: number) => {
    const from = Math.min(a, b);
    const to = Math.max(a, b) + 1;
    transport.setLoop({ startS: from * barSec, endS: to * barSec });
  };
  const label = (b: number) => (pickup ? (b === 0 ? "pickup" : `bar ${b}`) : `bar ${b + 1}`);
  // Many bars: the cells and the loop buttons carry the bar number alone (the words would wrap).
  const dense = bars > 8;
  const short = (b: number) => (pickup ? (b === 0 ? "pickup" : String(b)) : String(b + 1));
  const theFeel: GridFeel = feel ?? (swing ? "swing" : "straight");
  const allTicks: readonly Pick<GridTick, "at" | "kind">[] =
    meter !== undefined ? gridTicks(meter, theFeel, grouping) : beatTicks(unitsPerBar, swing);
  const beatCount = allTicks.filter((t) => t.kind === "beat").length;
  // The divisions are drawn when they are the point: a swung or triplet feel, or a compound meter's three.
  const divided = theFeel !== "straight" || allTicks.length > beatCount * 2;
  // Many bars (a whole tune): the beats alone, so the bars stay readable; the feel is still named beside them.
  const ticks = allTicks.filter((t) => (divided && bars <= 16) || t.kind === "beat");
  let beatNum = 0;
  const numberedTicks = ticks.map((t) => ({ ...t, beatNo: t.kind === "beat" ? ++beatNum : null }));
  const compound = isCompound(meter ?? null);
  const named = meter !== undefined ? feelText(meter ?? null, theFeel, grouping) : null;
  const feelLabel = compound
    ? `${meter} · ${beatCount} beats, each in three`
    : theFeel === "swing"
      ? "Swing 8ths"
      : theFeel === "triplet"
        ? "Triplets"
        : named;
  const claveLabel = clave ? claveText(clave) : null;
  /** The clave's bar number of a cycle: counted from the first full bar. */
  const claveBar = (b: number) => (pickup ? b - 1 : b);
  const hasMarks = marks.length > 0 || feelLabel !== null || claveLabel !== null;
  const ribbon = keys && keys.length > 1 ? keys : null;
  return (
    <div>
      {hasMarks ? (
        <div className="mb-1 flex flex-col gap-0.5 text-sm" data-testid="timeline-marks">
          {feelLabel || claveLabel ? (
            <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-0.5 leading-5 text-text-2">
              {claveLabel ? <span data-testid="clave-label">{claveLabel}</span> : null}
              {feelLabel ? <span data-testid="swing-label">{feelLabel}</span> : null}
            </div>
          ) : null}
          {marks.length > 0 ? (
            <div className="relative h-5">
              {marks.map((m) => {
                const nextCycle = marks.reduce(
                  (best, o) => (o.cycle > m.cycle && o.cycle < best ? o.cycle : best),
                  bars,
                );
                const span = Math.max(1, nextCycle - m.cycle);
                return (
                  <span
                    key={`${m.cycle}-${m.text}`}
                    className={clsx(
                      "absolute top-0 truncate border-l-2 pl-1 leading-5",
                      m.kind === "section"
                        ? "border-accent font-medium text-text"
                        : "border-border text-text-3",
                    )}
                    style={{
                      left: `${(m.cycle / Math.max(1, bars)) * 100}%`,
                      maxWidth: `${(span / Math.max(1, bars)) * 100}%`,
                    }}
                  >
                    {m.text}
                  </span>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}
      {ribbon ? (
        <div
          className="relative mb-1 h-6 text-sm"
          data-testid="key-ribbon"
          role="img"
          aria-label={`The key: ${ribbon
            .map((k, i) =>
              i === 0
                ? k.text
                : `${k.text} from ${k.fromBar === 0 ? "the pickup" : `bar ${k.fromBar}`} (${k.change})`,
            )
            .join(
              ", then ",
            )}${ribbon[0]?.sounding ? `. Transposed, it sounds in ${ribbon.map((k) => k.sounding).join(", then ")}` : ""}`}
        >
          {ribbon.map((k, i) => (
            <span
              key={k.fromCycle}
              className={clsx(
                "absolute top-0 flex h-6 items-center gap-1.5 overflow-hidden whitespace-nowrap rounded-control px-1.5 leading-6",
                i % 2 === 0 ? "bg-lane-in text-text" : "bg-accent/15 text-text",
                i > 0 && "border-l-2 border-accent",
              )}
              style={{
                left: `${(k.fromCycle / Math.max(1, bars)) * 100}%`,
                width: `${(k.cycles / Math.max(1, bars)) * 100}%`,
              }}
              data-testid="key-span"
            >
              <span className="font-medium">{k.text}</span>
              {k.change ? <span className="text-text-2">{k.change}</span> : null}
              {k.sounding ? <span className="text-text-3">sounds in {k.sounding}</span> : null}
            </span>
          ))}
        </div>
      ) : null}
      <div
        className="relative flex touch-none select-none overflow-hidden rounded-control border border-text-3/75 bg-surface-2"
        style={{ height }}
        data-testid="bar-timeline"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = barOf(e);
          setHover([drag.current, drag.current]);
        }}
        onPointerMove={(e) => {
          if (drag.current !== null) setHover([drag.current, barOf(e)]);
        }}
        onPointerUp={(e) => {
          if (drag.current === null) return;
          const endBar = barOf(e);
          if (drag.current === endBar && loopFrom === endBar && loopTo === endBar + 1) {
            transport.setLoop(null);
          } else {
            setBars(drag.current, endBar);
          }
          drag.current = null;
          setHover(null);
        }}
        onPointerCancel={() => {
          drag.current = null;
          setHover(null);
        }}
      >
        {Array.from({ length: bars }, (_, b) => {
          const inLoop = loopFrom !== null && loopTo !== null && b >= loopFrom && b < loopTo;
          const inDrag = hover !== null && b >= Math.min(...hover) && b <= Math.max(...hover);
          const mark = barMarks?.get(b);
          const barNo = pickup ? b : b + 1;
          const section = marks.find((m) => m.cycle === b && b > 0);
          return (
            <div
              key={b}
              data-mark={mark}
              title={label(b)}
              className={clsx(
                "@container/bar relative flex min-w-0 flex-1 items-end justify-center pb-1.5 text-sm text-text-2",
                b > 0 &&
                  (section?.kind === "section"
                    ? "border-l-2 border-l-accent"
                    : "border-l border-l-text-3/75"),
                inLoop && "border-y-2 border-y-accent bg-accent/12",
                inDrag && "bg-accent/15",
              )}
            >
              {!dense && (
                <span aria-hidden className="pointer-events-none absolute inset-0">
                  {numberedTicks.map((t) =>
                    t.kind === "beat" && t.at > 0 ? (
                      <span
                        key={t.at}
                        className="absolute inset-y-0 w-px bg-text-3/20"
                        style={{ left: `${t.at * 100}%` }}
                      />
                    ) : null,
                  )}
                </span>
              )}
              {/* On a long strip, thin the labels instead of truncating every
                  two-digit number to “1…”. Loop targets always keep their full names. */}
              <span
                data-bar-label={barNo}
                className={clsx(
                  "shrink-0 whitespace-nowrap text-[0.8125rem] tabular-nums @[2rem]/bar:text-sm",
                  !dense && "@[4rem]/bar:hidden",
                  barNo === 0
                    ? "hidden @[1rem]/bar:block"
                    : (barNo - 1) % 4 === 0
                      ? "hidden @[0.375rem]/bar:block"
                      : (barNo - 1) % 2 === 0
                        ? "hidden @[0.625rem]/bar:block"
                        : "hidden @[1.125rem]/bar:block",
                )}
              >
                {barNo}
              </span>
              {!dense && <span className="hidden whitespace-nowrap @[4rem]/bar:block">{label(b)}</span>}
              <span aria-hidden className="pointer-events-none absolute inset-x-0 top-2.5 h-6">
                {numberedTicks.map((t) => (
                  <span key={t.at}>
                    <span
                      className={clsx(
                        "absolute top-0",
                        t.at === 0
                          ? "h-6 w-0.5 bg-text-2"
                          : t.kind === "beat"
                            ? "h-6 w-px bg-text-3/80"
                            : "h-3.5 w-px bg-text-3/65",
                      )}
                      style={{ left: t.at === 0 && b === 0 ? "3px" : `${t.at * 100}%` }}
                    />
                    {!dense && t.beatNo !== null ? (
                      <span
                        className={clsx(
                          "absolute top-0 hidden text-[0.7rem] leading-none font-medium tabular-nums @[5rem]/bar:inline",
                          t.at === 0 ? "text-text-2" : "text-text-3",
                        )}
                        style={{
                          left: t.at === 0 ? (b === 0 ? "8px" : "5px") : `calc(${t.at * 100}% + 4px)`,
                        }}
                      >
                        {t.beatNo}
                      </span>
                    ) : null}
                  </span>
                ))}
              </span>
              {clave && claveBar(b) >= 0 ? (
                <span aria-hidden className="absolute inset-x-0 top-10 h-3" data-testid="clave-strokes">
                  {claveStrokesInBar(clave, claveBar(b)).map((at) => (
                    <span
                      key={at}
                      className={clsx(
                        "absolute top-0 size-2.5 rounded-full bg-accent-2",
                        at > 0 && "-translate-x-1/2",
                      )}
                      style={{ left: `${at * 100}%` }}
                    />
                  ))}
                  <span className="absolute top-0 right-1 text-[0.7rem] leading-3 text-text-3">
                    {claveSideOfBar(clave, claveBar(b))}
                  </span>
                </span>
              ) : null}
              {mark ? (
                <span
                  aria-hidden
                  className={clsx(
                    "absolute inset-x-1 bottom-7 h-1.5 rounded-full",
                    mark === "issue" ? "bg-issue" : "bg-accent/60",
                  )}
                />
              ) : null}
            </div>
          );
        })}
        {current ? (
          <div
            aria-hidden
            className="pointer-events-none absolute bottom-0 border-b-2 border-dashed border-text-2"
            style={{
              left: `${(current.fromBar / Math.max(1, bars)) * 100}%`,
              width: `${(current.bars / Math.max(1, bars)) * 100}%`,
            }}
            data-testid="timeline-current"
          />
        ) : null}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 w-0.5 bg-danger"
          style={{ left: `calc(${pos * 100}% - 1px)` }}
        />
      </div>
      {state.loop && !state.playing && loopFrom !== null && loopTo !== null && (
        <p className="text-sm text-text-2" data-testid="loop-ready">
          {loopFrom === loopTo - 1
            ? `Selected ${label(loopFrom)}.`
            : `Selected ${label(loopFrom)} to ${label(loopTo - 1)}.`}{" "}
          Press Play to listen.
        </p>
      )}
      {current && (
        <p className="text-sm text-text-2" data-testid="timeline-task">
          <span
            className="mr-1 inline-block w-5 align-middle border-b-2 border-dashed border-text-2"
            aria-hidden
          />
          Practice from {label(current.fromBar)} to {label(current.fromBar + current.bars - 1)}.{" "}
          {state.loop && loopFrom !== null && loopTo !== null
            ? `Loop on from ${label(loopFrom)} to ${label(loopTo - 1)}.`
            : "Loop off. Press Space to play through."}
        </p>
      )}
      <p className="sr-only" aria-live="polite">
        {state.loop
          ? `${state.playing ? "Looping" : "Ready to play"} ${loopFrom !== null ? label(loopFrom) : ""} to ${loopTo !== null ? label(loopTo - 1) : ""}`
          : ""}
      </p>
      {barMarks && barMarks.size > 0 ? (
        <p className="sr-only" data-testid="bar-marks">
          {[...barMarks.entries()]
            .filter(([, m]) => m === "issue")
            .map(([b]) => label(b))
            .join(", ") || "Every checked bar is right"}
        </p>
      ) : null}
      <fieldset
        className={clsx(
          "m-0 mt-1 min-w-0 flex-wrap items-center gap-1 border-0 p-0",
          barButtons ? "flex" : "hidden",
        )}
      >
        <legend className={dense ? "float-left mr-1 text-sm text-text-3" : "sr-only"}>Loop a bar</legend>
        {Array.from({ length: bars }, (_, b) => (
          <button
            key={b}
            type="button"
            className={clsx(
              "rounded-control border border-border py-0.5 text-sm text-text-2 hover:bg-surface-2 aria-pressed:bg-lane-in aria-pressed:text-text",
              dense ? "min-w-8 px-1.5 text-center tabular-nums" : "px-2",
            )}
            aria-pressed={loopFrom === b && loopTo === b + 1}
            aria-label={`Loop ${label(b)}`}
            onClick={(e) => {
              if (e.shiftKey && loopFrom !== null) setBars(loopFrom, b);
              else if (loopFrom === b && loopTo === b + 1) transport.setLoop(null);
              else setBars(b, b);
            }}
          >
            {dense ? short(b) : `Loop ${label(b)}`}
          </button>
        ))}
      </fieldset>
    </div>
  );
}
