import { METER_IDS, type MeterId, type MeterSpec } from "@oak/content-kit";
import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { countedMeter, meterWithCount, practiceTempo } from "../lib/meter.ts";
import { peekOak } from "../lib/oak.ts";
import { Button } from "../ui/kit/Button.tsx";
import { auditionCount } from "./count-audition.ts";
import { GroupingSelect } from "./GroupingSelect.tsx";
import { type BarGrid, formatRate, type GridFeel } from "./grid.ts";
import {
  type CountPlan,
  countBpm,
  countedSpan,
  countPattern,
  countPlan,
  countQuestion,
  divisionPair,
  tapCue,
} from "./recording-count.ts";
import type { TranscribeTransport } from "./transport.ts";

export function RecordingCount({
  onListen,
  transport,
  grid,
  meter,
  grouping,
  buffer,
  feel,
  onUse,
  returnToCount,
  busy,
}: {
  transport: TranscribeTransport;
  grid: BarGrid;
  meter: MeterId;
  grouping: readonly number[] | undefined;
  onListen(): void;
  buffer: AudioBuffer;
  feel: GridFeel;
  onUse: (meter: MeterId, bpm: number, grouping: number[] | null) => void;
  busy: boolean;
  returnToCount: RefObject<boolean>;
}) {
  const saved = countedMeter(meter, grouping);
  const [preview, setPreview] = useState(saved);
  const chosen = preview.id;
  const sameCount = meterWithCount(preview) === meterWithCount(saved);
  const [offset, setOffset] = useState(0);
  const [position, setPosition] = useState<{ plan: CountPlan; bar: number; tick: number } | null>(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(false);
  const action = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (open || (returnToCount.current && document.activeElement === document.body))
      action.current?.focus({ preventScroll: true });
    returnToCount.current = false;
  }, [open, returnToCount]);
  const [anchor, setAnchor] = useState<number | null>(null);
  const request = useRef(0);
  const sound = useRef<(() => void) | null>(null);
  const now = () => transport.state.loop?.startS ?? transport.state.time;
  const span = countedSpan(grid, buffer.duration, anchor ?? now());
  const bpm = countBpm(grid, chosen);
  const pair = divisionPair(chosen);
  const rate = transport.state.rate;
  const current = position?.plan.frames[position.bar];
  const patternFeel = chosen === meter ? feel : "straight";
  const pattern = current?.ticks ?? countPattern(chosen, patternFeel, preview.grouping);
  const stop = () => {
    request.current++;
    sound.current?.();
    sound.current = null;
    setPosition(null);
  };
  useEffect(() => {
    setPosition(null);
    return () => {
      request.current++;
      sound.current?.();
      sound.current = null;
    };
  }, [buffer, transport, rate]);
  const play = async (trial: MeterSpec, at: number, compareAt?: number) => {
    const id = trial.id;
    const part = countedSpan(grid, buffer.duration, at);
    if (!part) return;
    stop();
    setError(false);
    setOpen(true);
    setPreview(trial);
    setAnchor(at);
    const seq = request.current;
    transport.pause();
    const oak = peekOak();
    const plan = countPlan(
      part,
      id,
      id === meter ? feel : "straight",
      rate,
      compareAt !== undefined,
      compareAt,
      trial.grouping,
    );
    setOffset(plan.index);
    setPosition({ plan, bar: -1, tick: -1 });
    try {
      if (!oak || !(await oak.unlock())) throw new Error();
      if (seq !== request.current) return;
      onListen();
      sound.current = auditionCount(
        oak,
        buffer,
        plan,
        (bar, tick) => {
          if (seq === request.current) setPosition({ plan, bar, tick });
        },
        () => {
          if (seq === request.current) {
            sound.current = null;
            setPosition(null);
          }
        },
        () => {
          if (seq === request.current) setError(true);
        },
      );
    } catch {
      if (seq === request.current) {
        setError(true);
        setPosition(null);
      }
    }
  };
  if (!span) return null;
  const label = span.bars === 1 ? `bar ${span.bar + 1}` : `bars ${span.bar + 1}–${span.bar + span.bars}`;
  if (!open)
    return (
      <Button size="sm" ref={action} aria-expanded={false} onClick={() => void play(saved, now())}>
        Hear count over recording
      </Button>
    );
  return (
    <section
      aria-label="Count over recording"
      className="w-full space-y-2 rounded-control border border-border p-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="primary"
          ref={action}
          onClick={() => (position ? stop() : void play(preview, anchor ?? now()))}
        >
          {position ? "Stop count" : "Hear count again"}
        </Button>
        <label className="flex items-center gap-1">
          Try a count
          <select
            className="rounded-control border border-border bg-control px-2 py-1 text-text"
            value={chosen}
            onChange={(e) => {
              const id = e.currentTarget.value as MeterId;
              void play(id === meter ? saved : countedMeter(id), anchor ?? now());
            }}
          >
            {METER_IDS.map((m) => (
              <option key={m} value={m}>
                {meterWithCount(m === chosen ? preview : m === meter ? saved : countedMeter(m))}
                {meter === m && (m !== chosen || sameCount) ? " · current" : ""}
              </option>
            ))}
          </select>
        </label>
        <GroupingSelect meter={preview} audition change={(m) => void play(m, anchor ?? now())} />
        <Button
          size="sm"
          disabled={span.bar === 0}
          onClick={() => void play(preview, span.start - 2 * span.sec)}
        >
          Earlier bars
        </Button>
        <Button
          size="sm"
          disabled={span.start + (span.bars + 1) * span.sec > buffer.duration + 0.000001}
          onClick={() => void play(preview, span.start + span.bars * span.sec)}
        >
          Later bars
        </Button>
        <Button
          variant="link"
          size="sm"
          onClick={() => {
            stop();
            returnToCount.current = true;
            setOpen(false);
            setAnchor(null);
            setPreview(saved);
          }}
        >
          Close count
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <strong
          className={`text-text ${position?.plan.repeat ? "min-w-[12rem]" : "min-w-[7rem]"}`}
          role="status"
        >
          {position ? (current?.label ?? "Preparing…") : label}
        </strong>
        <div className={position?.plan.repeat ? "flex w-80 max-w-full" : "flex flex-wrap gap-1"}>
          {pattern.map(({ label, accent, at }, i) => (
            <span
              key={at}
              data-count-weight={accent}
              aria-current={position?.tick === i ? "step" : undefined}
              className={`${position?.plan.repeat ? "min-w-0 flex-1" : "min-w-6 px-1"} rounded-control text-center tabular-nums aria-current:bg-accent aria-current:text-on-accent ${accent === "division" ? "text-text-3" : accent === "down" || accent === "group" ? "font-bold text-text" : "text-text-2"}`}
            >
              {label}
            </span>
          ))}
        </div>
      </div>
      {pair && (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => void play(preview, anchor ?? now(), offset)}>
            Hear 2 then 3 per beat
          </Button>
          {span.bars > 1 && (
            <Button size="sm" variant="link" onClick={() => void play(preview, anchor ?? now(), 1 - offset)}>
              Try bar {span.bar + 2 - offset} instead
            </Button>
          )}
          <p className="min-w-0 flex-1 basis-64">
            Tap along to bar {span.bar + 1 + offset} twice at {formatRate(rate)}. Do the quick notes fit{" "}
            {pair[0]} “1 &amp;” or {pair[1] === "9/8" ? "9/8 (3+3+3)" : pair[1]} “1 la li”?
          </p>
        </div>
      )}
      {position?.plan.repeat ? (
        <p>
          Listen between taps. If notes only land on beats, both can fit. Try a busier bar or pick the closer
          count above. Your grid stays put.
        </p>
      ) : (
        <p>
          One bar of clicks, then {label} at {rate === 1 ? "original speed" : formatRate(rate)}.{" "}
          {tapCue(chosen, preview.grouping)} {countQuestion(chosen)}
        </p>
      )}
      {!sameCount && (
        <div className="flex flex-wrap items-center gap-2">
          {bpm !== null ? (
            <>
              <Button
                size="sm"
                disabled={busy || position?.plan.repeat}
                onClick={() => {
                  stop();
                  returnToCount.current = true;
                  onUse(chosen, bpm, preview === countedMeter(chosen) ? null : [...preview.grouping]);
                }}
              >
                Use{" "}
                {chosen === meter
                  ? preview.grouping.join("+")
                  : practiceTempo(Math.round(bpm * 10) / 10, chosen)}
              </Button>
              <span>Keeps the bar length. Your own Strudel edits stay as written.</span>
            </>
          ) : (
            <span>This count falls outside the 30–300 BPM range for this bar.</span>
          )}
          <Button
            size="sm"
            variant="link"
            onClick={() => {
              action.current?.focus({ preventScroll: true });
              void play(saved, anchor ?? now());
            }}
          >
            Hear {meterWithCount(saved)} again
          </Button>
        </div>
      )}
      {error && <p role="alert">Couldn’t play the count. Stop any recording and try again.</p>}
    </section>
  );
}
