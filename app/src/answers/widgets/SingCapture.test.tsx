import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { PitchFrame } from "@oak/pitch";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let nextFrames: PitchFrame[] = [];
let micCloses = 0;
let openMicError: unknown = null;
let singingWindows: { on: number; off: number }[] = [];
const ctx = { currentTime: 10, sampleRate: 48000 };

mock.module(new URL("../../lib/mic.ts", import.meta.url).pathname, () => ({
  openMic: async () => {
    if (openMicError) throw openMicError;
    const subs = new Set<(f: PitchFrame) => void>();
    return {
      sampleRate: ctx.sampleRate,
      openedAt: ctx.currentTime,
      deviceId: "fake",
      interrupted: new AbortController().signal,
      singing(w: { on: number; off: number }) {
        singingWindows.push(w);
      },
      onFrame(cb: (f: PitchFrame) => void) {
        subs.add(cb);
        for (const f of nextFrames) cb(f);
        return () => subs.delete(cb);
      },
      frames: () => [...nextFrames],
      levelDb: () => -20,
      close() {
        micCloses++;
        subs.clear();
      },
    };
  },
}));

mock.module(new URL("../../lib/oak.ts", import.meta.url).pathname, () => ({
  getOak: async () => ({ ctx, unlock: async () => true }),
  peekOak: () => null,
  onAudioStop: () => () => {},
  stopAllAudio: () => {},
}));

const { act, useState } = await import("react");
const { createRoot } = await import("react-dom/client");
const { AnswerEnvProvider } = await import("../env.tsx");
const { SingCaptureAnswer } = await import("./SingCapture.tsx");

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  nextFrames = [];
  micCloses = 0;
  openMicError = null;
  singingWindows = [];
  ctx.currentTime = 10;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0));
  });

const fakeAudio = {
  context: async () => ctx as unknown as AudioContext,
  click: () => {},
  playNote: () => {},
};

const hop = 512 / 48000;
function makeFrames(start: number, seconds: number, fn: (t: number) => Partial<PitchFrame>): PitchFrame[] {
  const n = Math.floor(seconds / hop);
  return Array.from({ length: n }, (_, i) => {
    const t = start + (i + 1) * hop;
    return { t, hz: 0, clarity: 0, rms: 0.0001, peak: 0.0002, ...fn(t) };
  });
}

function Harness({ env }: { env: Parameters<typeof AnswerEnvProvider>[0]["value"] }) {
  const [val, setVal] = useState<{ midi: number | null; cents: number | null; credit: number }[]>([]);
  return (
    <AnswerEnvProvider value={{ audio: fakeAudio, ...env }}>
      <SingCaptureAnswer
        idBase="s1"
        spec={{ ui: "mic" }}
        label="Sing"
        value={val}
        onChange={setVal}
        feedback={{ state: "idle" }}
        onSubmit={() => {}}
      />
    </AnswerEnvProvider>
  );
}

describe("SingCapture fixes", () => {
  test("tol.lenient displays LENIENT_CENTS (100¢) in idle copy and canvas aria-label", () => {
    act(() =>
      root.render(
        <Harness
          env={{
            sing: {
              notes: [{ midi: 60, at: 0, dur: 1, degree: "1" }],
              mode: "pitch",
              tolCents: 50,
              tol: {
                cents: "learner",
                octave: "per-note",
                driftCompCents: 0,
                minCoverage: 0.4,
                passHitRate: 0.8,
                lenient: true,
              },
            },
          }}
        />,
      ),
    );
    expect(container.querySelector('[data-testid="sing-phase"]')?.textContent).toContain("within ±100¢");
    expect(container.querySelector("canvas")?.getAttribute("aria-label")).toContain("band ±100¢");
  });

  test("surfaces take-quality issues (no-voice, too-noisy, clipped) in done status line before Check", async () => {
    const origSetInterval = window.setInterval;
    const origClearInterval = window.clearInterval;
    let tickCb: (() => void) | null = null;
    window.setInterval = ((fn: () => void) => {
      tickCb = fn;
      return 1;
    }) as unknown as typeof window.setInterval;
    window.clearInterval = (() => {
      tickCb = null;
    }) as unknown as typeof window.clearInterval;

    try {
      const cases = [
        {
          name: "no-voice",
          frames: () => makeFrames(10, 2.5, () => ({ hz: 0, clarity: 0, rms: 0.0001, peak: 0.0002 })),
          match: /didn't hear a voice/i,
        },
        {
          name: "too-noisy",
          frames: () => makeFrames(10, 2.5, () => ({ hz: 200, clarity: 0.3, rms: 0.08, peak: 0.15 })),
          match: /too much noise/i,
        },
        {
          name: "clipped",
          frames: () => makeFrames(10, 2.5, () => ({ hz: 261.63, clarity: 0.96, rms: 0.5, peak: 0.999 })),
          match: /too loud/i,
        },
      ];

      for (const c of cases) {
        ctx.currentTime = 10;
        nextFrames = c.frames();
        act(() =>
          root.render(
            <Harness
              env={{
                sing: {
                  notes: [
                    { midi: 60, at: 0, dur: 0.8, degree: "1" },
                    { midi: 64, at: 0.8, dur: 0.8, degree: "3" },
                  ],
                  mode: "pitch",
                  leadIn: 0.2,
                },
              }}
            />,
          ),
        );
        const singBtn = [...container.querySelectorAll("button")].find(
          (b) => b.textContent?.trim() === "Sing",
        );
        expect(singBtn).toBeDefined();
        act(() => singBtn?.click());
        await settle();
        // Advance past span (0.2 + 1.6 + 0.4 = 2.2s) so stop(true) grades the take.
        ctx.currentTime = 13;
        act(() => tickCb?.());
        const status = container.querySelector('[data-testid="sing-phase"]')?.textContent ?? "";
        expect(status, c.name).toMatch(/^Done\./);
        expect(status, c.name).toMatch(c.match);
        expect(status, c.name).not.toContain("0 of 2 in tune");
        act(() => root.unmount());
        root = createRoot(container);
      }
    } finally {
      window.setInterval = origSetInterval;
      window.clearInterval = origClearInterval;
    }
  });

  test("checkpoint mode (submitVerb === 'save') hides per-note verdicts and shows neutral 'Take recorded.'", async () => {
    const origSetInterval = window.setInterval;
    const origClearInterval = window.clearInterval;
    let tickCb: (() => void) | null = null;
    window.setInterval = ((fn: () => void) => {
      tickCb = fn;
      return 1;
    }) as unknown as typeof window.setInterval;
    window.clearInterval = (() => {
      tickCb = null;
    }) as unknown as typeof window.clearInterval;

    try {
      ctx.currentTime = 10;
      nextFrames = makeFrames(10, 2.5, () => ({ hz: 261.63, clarity: 0.98, rms: 0.2, peak: 0.3 }));
      act(() =>
        root.render(
          <Harness
            env={{
              submitVerb: "save",
              sing: {
                notes: [
                  { midi: 60, at: 0, dur: 0.8, degree: "1" },
                  { midi: 64, at: 0.8, dur: 0.8, degree: "3" },
                ],
                mode: "pitch",
                leadIn: 0.2,
              },
            }}
          />,
        ),
      );
      const singBtn = [...container.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Sing");
      act(() => singBtn?.click());
      await settle();
      ctx.currentTime = 13;
      act(() => tickCb?.());

      const status = container.querySelector('[data-testid="sing-phase"]')?.textContent ?? "";
      expect(status).toBe("Take recorded.");
      expect(status).not.toContain("in tune");
      const items = [...container.querySelectorAll('[data-testid="sing-targets"] li')];
      expect(items).toHaveLength(2);
      for (const li of items) {
        expect(li.getAttribute("data-mark")).toBe("open");
        expect(li.querySelector("svg")).toBeNull();
        expect(li.textContent).not.toContain("¢");
      }
    } finally {
      window.setInterval = origSetInterval;
      window.clearInterval = origClearInterval;
    }
  });

  test("clicking 'Can't sing now' cancels active cue/playback and switches to quiet mode", async () => {
    let cueAborted = false;
    act(() =>
      root.render(
        <Harness
          env={{
            sing: {
              notes: [{ midi: 60, at: 0, dur: 1, degree: "1" }],
              mode: "pitch",
              playCue: (signal) =>
                new Promise<void>((resolve) => {
                  signal.addEventListener("abort", () => {
                    cueAborted = true;
                    resolve();
                  });
                }),
            },
          }}
        />,
      ),
    );
    const singBtn = [...container.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Sing");
    act(() => singBtn?.click());
    await settle();
    const quietBtn = [...container.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "Can't sing now",
    );
    expect(quietBtn).toBeDefined();
    act(() => quietBtn?.click());
    expect(cueAborted).toBe(true);
    expect(micCloses).toBe(0);
    expect(container.textContent).toContain("Listen and self-check");
  });

  test("denied mic shows macOS System Settings copy in Oak Desktop and browser copy on web", async () => {
    openMicError = Object.assign(new Error("denied"), { reason: "denied" });
    const origUA = navigator.userAgent;
    try {
      Object.defineProperty(navigator, "userAgent", {
        value: "Mozilla/5.0 Electron/35.0.0",
        configurable: true,
      });
      act(() =>
        root.render(
          <Harness
            env={{
              sing: {
                notes: [{ midi: 60, at: 0, dur: 1, degree: "1" }],
                mode: "pitch",
              },
            }}
          />,
        ),
      );
      const singBtn = [...container.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Sing");
      act(() => singBtn?.click());
      await settle();
      const alertText = container.querySelector('[role="alert"]')?.textContent ?? "";
      expect(alertText).toContain("System Settings › Privacy & Security › Microphone");
      expect(alertText).not.toContain("in your browser");

      Object.defineProperty(navigator, "userAgent", {
        value: "Mozilla/5.0 Chrome/130.0.0.0",
        configurable: true,
      });
      const retryBtn = [...container.querySelectorAll("button")].find(
        (b) => b.textContent?.trim() === "Sing it after all",
      );
      act(() => retryBtn?.click());
      await settle();
      const singBtn2 = [...container.querySelectorAll("button")].find(
        (b) => b.textContent?.trim() === "Sing",
      );
      act(() => singBtn2?.click());
      await settle();
      const webAlert = container.querySelector('[role="alert"]')?.textContent ?? "";
      expect(webAlert).toContain("in your browser");
    } finally {
      Object.defineProperty(navigator, "userAgent", { value: origUA, configurable: true });
    }
  });

  test("registers s.singing windows covering target notes so BleedWatch does not falsely trip", async () => {
    ctx.currentTime = 10;
    act(() =>
      root.render(
        <Harness
          env={{
            sing: {
              notes: [
                { midi: 60, at: 0, dur: 0.8, degree: "1" },
                { midi: 64, at: 0.8, dur: 0.8, degree: "3" },
              ],
              mode: "pitch",
              leadIn: 0.5,
            },
          }}
        />,
      ),
    );
    const singBtn = [...container.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Sing");
    act(() => singBtn?.click());
    await settle();
    expect(singingWindows).toHaveLength(2);
    expect(singingWindows[0]?.on).toBeCloseTo(10.5, 6);
    expect(singingWindows[0]?.off).toBeCloseTo(11.3, 6);
    expect(singingWindows[1]?.on).toBeCloseTo(11.3, 6);
    expect(singingWindows[1]?.off).toBeCloseTo(12.1, 6);
  });
});
