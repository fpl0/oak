// Play the exact offline performance once. Its temporary count starts on the same
// audio clock, before the first sample, so it cannot change the arrangement or WAV.
import type { KeySpec, MeterId, SketchVersion } from "@oak/api";
import { METER_GROUPINGS } from "@oak/content-kit";
import { type RenderedPiece, renderPiece } from "@oak/strudel/offline";
import { bpmToCps } from "@oak/theory";
import { Play, Square } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { bands } from "../../../content/bands/index.ts";
import { exportErrorText, versionBandOf } from "../capstone/export.ts";
import { countedMeter } from "../lib/meter.ts";
import { getOak, stopAllAudio } from "../lib/oak.ts";
import { leadClicks } from "../lib/pickup.ts";
import { useCourseProgress } from "../lib/queries.ts";
import { useShell } from "../lib/shell-store.ts";
import { countInUnit } from "../listen/count-in.ts";
import { CountChoice, PulseStrip } from "../listen/PulseStrip.tsx";
import { Button } from "../ui/kit/Button.tsx";
import { previewCount, previewPosition, rhythmCue } from "./b-side.ts";
import { bandReached } from "./model.ts";

export function BsidePreview({
  code,
  bars,
  meter,
  grouping,
  onGroupChange,
  saving,
  defaultBpm,
  pickupStart,
  title,
  band,
  keySpec,
}: {
  code: string;
  band: SketchVersion["band"];
  keySpec: KeySpec | null;
  bars: number;
  meter: MeterId;
  grouping?: readonly number[] | undefined;
  onGroupChange?(grouping: number[]): void;
  saving?: boolean;
  defaultBpm: number;
  pickupStart: number;
  title: string;
}) {
  const playId = `bside-preview-${useId()}`;
  const cue = rhythmCue(meter);
  const progress = useCourseProgress();
  const setup = versionBandOf(band, keySpec, { bands, capstone: null, reached: bandReached(progress.data) });
  const backing = JSON.stringify([setup?.code, setup?.tracks, keySpec]);
  const [count, setCount] = useState(() => (cue ? countedMeter(meter, grouping).grouping.join("+") : ""));
  // A different lead-in on an existing album track is local to this listen.
  // Keep the last chosen grid when the learner turns the lead-in off.
  const [guided, setGuided] = useState(grouping);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState<number | null>(null);
  const [error, setError] = useState("");
  const cached = useRef<RenderedPiece | null>(null);
  const active = useRef<{ stop(): void } | null>(null);

  useEffect(() => {
    cached.current = null;
    return () => active.current?.stop();
  }, [code, bars, meter, defaultBpm, backing, pickupStart]);

  async function toggle() {
    if (active.current) return active.current.stop();
    stopAllAudio();
    setError("");
    setPlaying(true);
    const ctrl = new AbortController();
    const { signal } = ctrl;
    let cleanUp = () => {};
    let releaseCoordinator = () => {};
    const item = {
      label: `Studio · ${title}`,
      stop() {
        if (signal.aborted) return;
        ctrl.abort();
        cleanUp();
        releaseCoordinator();
        if (useShell.getState().nowPlaying === item) useShell.getState().setNowPlaying(null);
        active.current = null;
        setPlaying(false);
        setAt(null);
      },
    };
    active.current = item;
    useShell.getState().setNowPlaying(item);
    try {
      const oak = await getOak();
      if (signal.aborted) return;
      releaseCoordinator = oak.coordinator.claim({ id: playId, kind: "external", stop: item.stop });
      if (signal.aborted) {
        releaseCoordinator();
        return;
      }
      if (!(await oak.unlock())) throw new Error("Try starting the sound again.");
      const piece =
        cached.current ??
        (await renderPiece({
          code,
          defaultCps: bpmToCps(defaultBpm, meter),
          loopBars: bars,
          pickupStart,
          band: setup,
          key: keySpec,
          signal,
        }));
      if (signal.aborted) return;
      cached.current = piece;
      const lead = previewCount(meter, count, piece.cps, pickupStart);
      if (lead) await oak.preload({ sounds: [{ s: "rim" }] });
      if (signal.aborted) return;
      const { ctx } = oak;
      const buffer = ctx.createBuffer(2, piece.left.length, piece.sampleRate);
      buffer.copyToChannel(piece.left as Float32Array<ArrayBuffer>, 0);
      buffer.copyToChannel(piece.right as Float32Array<ArrayBuffer>, 1);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(oak.master.input);
      const t0 = ctx.currentTime + 0.12;
      const start = t0 + (lead?.durationSec ?? 0);
      const clicks = lead ? oak.playEvents(lead, { at: t0, exclusive: false }) : null;
      const draw = () => {
        const pos = (ctx.currentTime - (ctx.outputLatency || 0) - (ctx.baseLatency || 0) - start) * piece.cps;
        if (pos >= 0 || lead) setAt(pos);
      };
      const tick = setInterval(draw, 40);
      cleanUp = () => {
        clearInterval(tick);
        clicks?.stop();
        source.onended = null;
        source.disconnect();
        if (source.buffer) {
          try {
            source.stop();
          } catch {
            /* already stopped */
          }
        }
      };
      source.onended = item.stop;
      source.start(start);
      draw();
    } catch (e) {
      if (signal.aborted) return;
      item.stop();
      setError(exportErrorText(e));
    }
  }

  const pos =
    at === null ? null : previewPosition(at < 0 ? at : at + pickupStart, meter, bars, pickupStart > 0);
  return (
    <div className="flex flex-col gap-3">
      {cue ? <p>{cue}</p> : null}
      <CountChoice
        meter={meter}
        value={count}
        change={(next) => {
          active.current?.stop();
          setCount(next);
          const chosen = METER_GROUPINGS[meter]?.find((g) => g.join("+") === next);
          if (chosen) {
            setGuided(chosen);
            onGroupChange?.([...chosen]);
          }
        }}
        disabled={saving === true}
        counting={at !== null && at < 0}
        leadClicks={leadClicks(meter, pickupStart)}
        countAt={at === null || at >= 0 ? null : countInUnit(at + (pickupStart || 1), meter)}
      />
      <PulseStrip bars={1} meter={meter} grouping={guided} pulse={pos?.pulse ?? null} />
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" variant="secondary" onClick={() => void toggle()}>
          {playing ? <Square size={15} aria-hidden /> : <Play size={15} aria-hidden />}
          {playing ? "Stop" : "Hear it once"}
        </Button>
        <span className="text-sm tabular-nums text-text-2">
          {pos?.text ?? (playing ? "Preparing sound…" : "")}
        </span>
      </div>
      {error && (
        <p role="alert" className="text-issue">
          {error}
        </p>
      )}
    </div>
  );
}
