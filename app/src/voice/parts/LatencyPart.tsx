// `latency.tap` and `latency.sing` (ux §4.7, contracts §8.4, §8.6): tap along to 16 clicks (Space, or the pad with
// a pointer), then sing "da" on 8 clicks. Stores the median offsets (and the tap jitter, which widens the tap
// window when it is large). The sing half needs the mic and is left out in Quiet mode.
//
// Two sub-steps, one card and one footer at a time (docs/design/retry.md §6.3): "1 of 2: tapping", "2 of 2:
// singing". Every result can be measured again; an implausible one ("Not enough taps", a voice that lands before
// the click) is "unclear" and never saved; a measurement saved earlier (a reload, Back) opens in its result.
import type { TapInput } from "@oak/audio";
import { clsx } from "clsx";
import { Mic, MousePointerClick } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MEASURE_LINE } from "../../lib/retry.ts";
import { Button } from "../../ui/kit/Button.tsx";
import { Kbd } from "../../ui/kit/basics.tsx";
import { Callout } from "../../ui/kit/Controls.tsx";
import { latencyResumeAt, latencyWords, micErrorNotice, singLatencyVerdict, tapVerdict } from "../logic.ts";
import { closeInput, voiceAudio } from "../services.ts";
import { createTapStream, type TapStream } from "../tap-stream.ts";
import { useQuietChosen } from "../use-voice.ts";
import { PartActions, PartFrame, type PartProps, ResultRow, StatusSlot, useSaveRun } from "./common.tsx";

const TAP_CLICKS = 16;
const SING_CLICKS = 8;

type StepPhase = "ready" | "saving" | "unsaved" | "result";
type TapPhase = StepPhase | "tapping";
type SingPhase = StepPhase | "singing";
type Sub = "tap" | "sing";

export interface LatencyPartProps extends PartProps {
  only?: "tap" | "sing";
}

interface TapResult {
  latencyMs: number;
  jitterMs: number;
  taps: number | null;
  matches?: number;
}

function ClickDots({ total, at, label }: { total: number; at: number; label: string }) {
  return (
    <ol aria-label={label} className="flex flex-wrap gap-1.5">
      {Array.from({ length: total }, (_, i) => (
        <li
          // Fixed positions: the index is the key.
          key={i}
          aria-current={i === at ? "step" : undefined}
          className={clsx(
            "size-3 rounded-full border",
            i <= at ? "border-accent bg-accent" : "border-border bg-surface-2",
            i % 4 === 0 && "ml-1 first:ml-0",
          )}
        />
      ))}
    </ol>
  );
}

/** The sub-step names, as the progress in the header shows them. */
export const LATENCY_SUBS: Readonly<Record<Sub, string>> = {
  tap: "1 of 2: tapping",
  sing: "2 of 2: singing",
};

export function LatencyPart({ profile, onDone, onSkip, only, context, back, onSub }: LatencyPartProps) {
  // Quiet mode as chosen anywhere (Settings › Voice "just for today" included): timing keeps tapping only.
  const quiet = useQuietChosen(profile);
  const withSing = only !== "tap" && !quiet && profile.inputKind !== "none";
  const withTap = only !== "sing";
  // Onboarding opens on a measurement saved earlier (a reload, Back); Settings' re-run measures afresh.
  const resume = context === "onboarding";
  const savedTap: TapResult | null =
    !resume || profile.tapLatencyMs === null
      ? null
      : { latencyMs: profile.tapLatencyMs, jitterMs: profile.tapJitterMs ?? 0, taps: null };
  const savedSing = resume ? profile.singLatencyMs : null;
  const [sub, setSub] = useState<Sub>(() =>
    latencyResumeAt({ withTap, withSing, tapSaved: savedTap !== null, singSaved: savedSing !== null }),
  );
  const [tap, setTap] = useState<TapPhase>(savedTap ? "result" : "ready");
  const [sing, setSing] = useState<SingPhase>(savedSing !== null ? "result" : "ready");
  // The latest attempt can be unusable. Keep showing the actual saved
  // offsets in the summary, even after a failed retry or a failed save.
  const [keptTapMs, setKeptTapMs] = useState(savedTap?.latencyMs ?? null);
  const [keptSingMs, setKeptSingMs] = useState(savedSing);
  const tapSaved = keptTapMs !== null;
  const singSaved = keptSingMs !== null;
  const [click, setClick] = useState(-1);
  const [taps, setTaps] = useState(0);
  const [flash, setFlash] = useState(false);
  const [tapResult, setTapResult] = useState<TapResult | null>(savedTap);
  const [singMs, setSingMs] = useState<number | null>(savedSing);
  const [takes, setTakes] = useState(0);
  const [error, setError] = useState<{ title: string; body: string } | null>(null);
  const input = useRef<(TapInput & { tapAt(v: 0 | 1, ts?: number): unknown }) | null>(null);
  const stream = useRef<TapStream | null>(null);
  const stop = useRef<AbortController | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pad = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  const run = useSaveRun();

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (flashTimer.current !== null) {
        clearTimeout(flashTimer.current);
        flashTimer.current = null;
      }
      stop.current?.abort();
      input.current?.dispose();
      input.current = null;
      closeInput();
    };
  }, []);

  // The header's progress names the sub-step when there are two.
  useEffect(() => {
    onSub?.(withTap && withSing ? LATENCY_SUBS[sub] : null);
    return () => onSub?.(null);
  }, [sub, withTap, withSing, onSub]);

  // Quiet mode can arrive from another tab during the singing sub-step.
  // Returning to the tap screen must also end the microphone measurement.
  useEffect(() => {
    if (!withSing && sing === "singing") {
      stop.current?.abort();
      closeInput();
    }
  }, [withSing, sing]);

  const saveTap = async (r: TapResult) => {
    setTap("saving");
    const saved = await run.save({
      kind: "tap-latency",
      result: {
        latencyMs: r.latencyMs,
        jitterMs: r.jitterMs,
        taps: r.taps,
        matches: r.matches,
        high: r.latencyMs > 120,
      },
      patch: { tapLatencyMs: Math.round(r.latencyMs), tapJitterMs: Math.round(r.jitterMs * 10) / 10 },
    });
    if (!alive.current) return;
    if (saved) setKeptTapMs(r.latencyMs);
    setTap(saved ? "result" : "unsaved");
  };

  const saveSing = async (ms: number) => {
    setSing("saving");
    const saved = await run.save({
      kind: "sing-latency",
      result: { latencyMs: ms },
      patch: { singLatencyMs: Math.round(ms) },
    });
    if (!alive.current) return;
    if (saved) setKeptSingMs(ms);
    setSing(saved ? "result" : "unsaved");
  };

  const startTaps = async () => {
    if (stop.current) return;
    setError(null);
    setClick(-1);
    setTaps(0);
    const ctl = new AbortController();
    stop.current = ctl;
    setTap("tapping");
    let got = 0;
    try {
      const [{ oak, calibration }, audio] = await Promise.all([voiceAudio(), import("@oak/audio")]);
      await oak.unlock();
      if (!alive.current) return;
      if (ctl.signal.aborted) {
        setTap(tapResult ? "result" : "ready");
        return;
      }
      input.current?.dispose();
      const ti = audio.createTapInput(oak.ctx, { latencyMs: 0 });
      input.current = ti;
      const s = createTapStream();
      stream.current = s;
      ti.onTap((t) => {
        s.push(t);
        got++;
        setTaps((n) => n + 1);
        setFlash(true);
        if (flashTimer.current !== null) clearTimeout(flashTimer.current);
        flashTimer.current = setTimeout(() => {
          flashTimer.current = null;
          setFlash(false);
        }, 90);
      });
      ti.arm();
      requestAnimationFrame(() => pad.current?.focus());
      let r: TapResult;
      try {
        r = await calibration.tapLatency(s, (i) => setClick(i), ctl.signal);
      } catch (e) {
        // Fewer than four taps on clicks: not a fault, a take with too few taps to measure.
        if (ctl.signal.aborted || !(e instanceof RangeError)) throw e;
        r = { latencyMs: Number.NaN, jitterMs: 0, taps: got };
      }
      s.end();
      ti.disarm();
      if (!alive.current) return;
      if (ctl.signal.aborted) {
        setTap(tapResult ? "result" : "ready");
        return;
      }
      setTapResult(r);
      setTakes((n) => n + 1);
      if (tapVerdict(r).ok) await saveTap(r);
      else setTap("result");
    } catch (e) {
      stream.current?.end();
      input.current?.disarm();
      if (!alive.current) return;
      setTap(tapResult ? "result" : "ready");
      if (!ctl.signal.aborted) setError(micErrorNotice(e, "Sound didn't start"));
    } finally {
      if (stop.current === ctl) stop.current = null;
    }
  };

  const startSing = async () => {
    if (stop.current) return;
    setError(null);
    setClick(-1);
    const ctl = new AbortController();
    stop.current = ctl;
    setSing("singing");
    try {
      const { oak, calibration } = await voiceAudio();
      await oak.unlock();
      if (!alive.current) return;
      if (ctl.signal.aborted) {
        setSing(singMs !== null ? "result" : "ready");
        return;
      }
      let ms: number;
      try {
        ms = await calibration.singLatency((i) => setClick(i), ctl.signal);
      } catch (e) {
        if (ctl.signal.aborted || !(e instanceof RangeError)) throw e;
        ms = Number.NaN;
      }
      if (!alive.current) return;
      if (ctl.signal.aborted) {
        setSing(singMs !== null ? "result" : "ready");
        return;
      }
      setSingMs(ms);
      setTakes((n) => n + 1);
      if (singLatencyVerdict(ms).ok) await saveSing(ms);
      else setSing("result");
    } catch (e) {
      if (!alive.current) return;
      setSing(singMs !== null ? "result" : "ready");
      if (!ctl.signal.aborted) setError(micErrorNotice(e, "Sound didn't start"));
    } finally {
      if (stop.current === ctl) stop.current = null;
    }
  };

  const stopTake = () => {
    stop.current?.abort();
    stream.current?.end();
  };

  const tv = tapResult ? tapVerdict(tapResult) : null;
  const sv = singMs === null ? null : singLatencyVerdict(singMs);
  const bluetooth = profile.outputKind === "bluetooth";

  // --- the footer of the sub-step on screen ---
  // Quiet mode switched on while singing was next: back to tapping (the mic is never asked for in Quiet mode).
  const onTap = sub === "tap" || (!withSing && only !== "sing");
  const phaseNow = onTap ? tap : sing;
  const shown = phaseNow === "result";
  const unsaved = phaseNow === "unsaved";
  const retry = () => {
    if (!unsaved) return void (onTap ? startTaps() : startSing());
    if (onTap && tapResult) void saveTap(tapResult);
    if (!onTap && singMs !== null) void saveSing(singMs);
  };
  const savedNow = onTap ? tapSaved : singSaved;
  const goOn = () => {
    setError(null);
    if (onTap && withSing) setSub("sing");
    else onDone();
  };
  // "Set up later": on tapping, the whole step; on singing, just the singing (tapping is measured).
  const skip = onTap ? onSkip : only === "sing" ? onSkip : onDone;

  return (
    <PartFrame
      testId="part-latency"
      context={context}
      title="Timing"
      instruction={
        onTap ? "Press Space on each of the 16 clicks." : "Sing a short 'da' on each of the 8 clicks."
      }
      lead={
        onTap
          ? "Every computer and pair of headphones adds a little delay. Oak measures yours once, so your taps and notes are judged by when you meant them."
          : "Short and steady, right on each click. Any note will do."
      }
    >
      {onTap && (
        <div
          className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4"
          data-testid="latency-tap"
        >
          <h2 className="text-h3">Tapping</h2>
          <p className="text-sm text-text-2">
            Press <Kbd>Space</Kbd> on each click, or click the pad. Start after the first few if you need to
            find the beat.
          </p>
          <ClickDots
            total={TAP_CLICKS}
            at={tap === "tapping" ? click : tap === "result" ? TAP_CLICKS : -1}
            label="Clicks played"
          />
          {/* A tap pad, not a button: Space must not click it. */}
          <div
            ref={pad}
            role="application"
            aria-label="Tap pad: press Space or click on each click"
            tabIndex={-1}
            data-keyscope="tap"
            data-testid="tap-pad"
            onPointerDown={(e) => {
              if (tap !== "tapping") return;
              e.preventDefault();
              input.current?.tapAt(0, e.timeStamp);
            }}
            className={clsx(
              "flex h-20 select-none items-center justify-center gap-2 rounded-card border-2 border-dashed text-text-2 outline-none",
              tap === "tapping" ? "cursor-pointer border-accent" : "border-border",
              flash && "bg-lane-in",
            )}
          >
            <MousePointerClick aria-hidden className="size-5" />
            {tap === "tapping"
              ? `Tapping… ${taps} so far`
              : tap === "result" && tapResult
                ? tapResult.taps === null
                  ? "Saved timing"
                  : `${tapResult.taps} ${tapResult.taps === 1 ? "tap" : "taps"}`
                : "The pad listens once you start"}
          </div>
        </div>
      )}

      {!onTap && (
        <div
          className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4"
          data-testid="latency-sing"
        >
          <h2 className="text-h3">Singing</h2>
          <ClickDots
            total={SING_CLICKS}
            at={sing === "singing" ? click : sing === "result" ? SING_CLICKS : -1}
            label="Clicks played"
          />
        </div>
      )}

      {onTap && !withSing && only !== "tap" && (quiet || profile.inputKind === "none") && (
        <p className="text-sm text-text-3">
          Singing timing is measured when the mic is on (Settings › Voice).
        </p>
      )}

      <StatusSlot>
        {unsaved && (
          <Callout tone="issue" title="Oak couldn’t save your timing.">
            Choose Try again to save this measurement. You don’t need to {onTap ? "tap" : "sing"} again.
          </Callout>
        )}
        {onTap && tap === "result" && tv && (
          <Callout tone={tv.ok ? "success" : "attention"} title={tv.title}>
            <span data-testid="tap-result" data-ok={tv.ok ? "1" : "0"}>
              {tv.body}
              {tv.ok && bluetooth && tapResult && tapResult.latencyMs <= 120
                ? " With Bluetooth, Oak judges taps a little more loosely."
                : ""}
              {!tv.ok && tapSaved ? " Your saved timing stays until a new one works." : ""}
            </span>
          </Callout>
        )}
        {!onTap && sing === "result" && sv && (
          <Callout tone={sv.ok ? "success" : "attention"} title={sv.title}>
            <span data-testid="sing-result" data-ok={sv.ok ? "1" : "0"}>
              {sv.body}
              {!sv.ok && singSaved ? " Your saved timing stays until a new one works." : ""}
            </span>
          </Callout>
        )}
        {!onTap && tapSaved && (
          <div className="rounded-card border border-border px-3">
            <ResultRow label="Tapping" value={latencyWords(keptTapMs)} />
            {singSaved && <ResultRow label="Singing" value={latencyWords(keptSingMs)} />}
          </div>
        )}
        {error && (
          <Callout tone="issue" title={error.title}>
            {error.body}
          </Callout>
        )}
      </StatusSlot>

      <PartActions
        context={context}
        back={!onTap && withTap ? { label: "Tapping", onBack: () => setSub("tap") } : back}
        onSkip={savedNow && !unsaved ? null : skip}
        running={
          phaseNow === "tapping"
            ? { label: "Measuring…", onStop: stopTake }
            : phaseNow === "singing"
              ? { label: "Listening…", onStop: stopTake }
              : phaseNow === "saving"
                ? { label: "Saving…" }
                : null
        }
        resultKey={shown || unsaved ? `${sub}-${phaseNow}-${takes}` : null}
        onRetry={shown || unsaved ? retry : null}
        {...(onTap && !unsaved ? { retryFocus: () => pad.current } : {})}
        onContinue={shown || unsaved ? goOn : null}
        continueDisabled={!savedNow || !shown}
        continueNote={
          unsaved
            ? "Save your timing to continue."
            : onTap
              ? "Try tapping again or choose Set up later."
              : "Try singing again or choose Set up later."
        }
        line={shown && savedNow ? MEASURE_LINE : null}
        action={
          phaseNow === "ready" ? (
            onTap ? (
              <Button variant="primary" onClick={() => void startTaps()} data-testid="tap-start" autoFocus>
                Start tapping
              </Button>
            ) : (
              <Button
                variant="primary"
                onClick={() => void startSing()}
                icon={<Mic aria-hidden className="size-4" />}
                data-testid="sing-start"
                autoFocus
              >
                Start singing
              </Button>
            )
          ) : null
        }
      />
    </PartFrame>
  );
}
