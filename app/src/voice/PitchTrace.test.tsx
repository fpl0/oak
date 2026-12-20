import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { PitchTrace } from "./PitchTrace.tsx";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

describe("PitchTrace RAF lifecycle", () => {
  let host: HTMLDivElement;
  let root: Root;
  let nextId = 1;
  const queued = new Map<number, FrameRequestCallback>();
  const cancelledIds: number[] = [];
  const origRaf = globalThis.requestAnimationFrame;
  const origCaf = globalThis.cancelAnimationFrame;
  const origRO = globalThis.ResizeObserver;
  const origGetCtx = HTMLCanvasElement.prototype.getContext;

  let roCount = 0;
  const moveTos: [number, number][] = [];
  const lineTos: [number, number][] = [];
  let drawCount = 0;

  const fakeCtx = {
    setTransform() {},
    fillRect() {
      drawCount++;
    },
    beginPath() {},
    moveTo(x: number, y: number) {
      moveTos.push([x, y]);
    },
    lineTo(x: number, y: number) {
      lineTos.push([x, y]);
    },
    stroke() {},
    fillText() {},
    setLineDash() {},
    measureText: () => ({ width: 20 }),
    fillStyle: "",
    strokeStyle: "",
    font: "",
    textBaseline: "",
    globalAlpha: 1,
    lineWidth: 1,
    lineJoin: "",
  };

  beforeEach(() => {
    nextId = 1;
    roCount = 0;
    drawCount = 0;
    moveTos.length = 0;
    lineTos.length = 0;
    queued.clear();
    cancelledIds.length = 0;
    globalThis.requestAnimationFrame = (cb: FrameRequestCallback) => {
      const id = nextId++;
      queued.set(id, cb);
      return id;
    };
    globalThis.cancelAnimationFrame = (id: number) => {
      cancelledIds.push(id);
      queued.delete(id);
    };
    globalThis.ResizeObserver = class {
      constructor() {
        roCount++;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    HTMLCanvasElement.prototype.getContext = (() => fakeCtx) as unknown as typeof origGetCtx;
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    globalThis.requestAnimationFrame = origRaf;
    globalThis.cancelAnimationFrame = origCaf;
    globalThis.ResizeObserver = origRO;
    HTMLCanvasElement.prototype.getContext = origGetCtx;
  });

  test("schedules a single RAF chain while live and cancels cleanly on unmount", () => {
    act(() => {
      root.render(<PitchTrace frames={() => []} live={true} label="Live pitch trace" />);
    });
    // Exactly one pending animation frame — never a duplicate second loop.
    expect(queued.size).toBe(1);
    const [firstId, firstCb] = [...queued.entries()][0] as [number, FrameRequestCallback];

    // Advancing one frame schedules exactly one next frame.
    queued.delete(firstId);
    firstCb(16);
    expect(queued.size).toBe(1);
    const [secondId, secondCb] = [...queued.entries()][0] as [number, FrameRequestCallback];

    // Unmounting cancels the pending frame and stops any stale callback from rescheduling.
    act(() => root.unmount());
    expect(cancelledIds).toContain(secondId);
    expect(queued.size).toBe(0);

    secondCb(32);
    expect(queued.size).toBe(0);
  });

  test("uses a single ResizeObserver, redraws when target changes while idle, and breaks stroke across octave-fold wrap", () => {
    // Two voiced frames: F#4 (66) and F4 (65) — when folded to target C4 (60), 66 folds to 54 (-6) or 66 (+6);
    // using F4 (65 -> 65, +5) then G4 (67 -> 55, -5) jumps 10 semitones across the ±6 boundary.
    const frames = [
      { t: 1, hz: 440 * 2 ** ((65 - 69) / 12), clarity: 0.98, rms: 0.1 },
      { t: 1.05, hz: 440 * 2 ** ((67 - 69) / 12), clarity: 0.98, rms: 0.1 },
    ];
    act(() => {
      root.render(
        <PitchTrace
          frames={() => frames}
          live={false}
          lowMidi={48}
          highMidi={72}
          target={{ midi: 60, cents: 50, hit: false }}
          label="Still trace"
        />,
      );
    });
    expect(roCount).toBe(1);
    const drawsAfterFirst = drawCount;
    // The 10-semitone octave-fold wrap breaks the trace: both trace points use moveTo, not lineTo between them.
    // Grid lines also call moveTo/lineTo, so check that no lineTo hits x of the second frame (t=1.05 -> right edge).
    const traceMoveXs = moveTos.map(([x]) => x);
    const traceLineXs = lineTos.map(([x]) => x);
    expect(traceMoveXs.some((x) => x > 590)).toBe(true);
    expect(traceLineXs.filter((x) => x > 590 && x < 600)).toHaveLength(0);

    // Updating target while live === false triggers a redraw (e.g., green target ribbon on pass or cleared on done).
    act(() => {
      root.render(
        <PitchTrace
          frames={() => frames}
          live={false}
          lowMidi={48}
          highMidi={72}
          target={{ midi: 60, cents: 50, hit: true }}
          label="Still trace"
        />,
      );
    });
    expect(drawCount).toBeGreaterThan(drawsAfterFirst);
  });

  test("honors clarityMin and rmsMinDb props for low-voice and noise-floor gating", () => {
    const lowVoiceFrame = {
      t: 1,
      hz: 440 * 2 ** ((45 - 69) / 12),
      clarity: 0.87,
      rms: 0.05,
    };
    act(() => {
      root.render(
        <PitchTrace
          frames={() => [lowVoiceFrame]}
          live={false}
          lowMidi={36}
          highMidi={72}
          label="Default gate"
        />,
      );
    });
    // Default clarityMin 0.90 skips the 0.87 frame (only grid lines draw moveTo at x = 36).
    expect(moveTos.every(([x]) => x === 36)).toBe(true);

    moveTos.length = 0;
    act(() => {
      root.render(
        <PitchTrace
          frames={() => [lowVoiceFrame]}
          live={false}
          lowMidi={36}
          highMidi={72}
          clarityMin={0.85}
          rmsMinDb={-45}
          label="Low-voice gate"
        />,
      );
    });
    // With clarityMin 0.85, the trace point at t = now draws at the right edge (x = 600).
    expect(moveTos.some(([x]) => x > 590)).toBe(true);

    // Raising rmsMinDb above the frame's level (-26 dBFS) suppresses it.
    moveTos.length = 0;
    act(() => {
      root.render(
        <PitchTrace
          frames={() => [lowVoiceFrame]}
          live={false}
          lowMidi={36}
          highMidi={72}
          clarityMin={0.85}
          rmsMinDb={-20}
          label="High floor gate"
        />,
      );
    });
    expect(moveTos.every(([x]) => x === 36)).toBe(true);
  });
});
