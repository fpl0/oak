import { afterAll, beforeAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const createdInputs: {
  armed: boolean;
  disposed: boolean;
  armOpts: unknown;
  recorded: { time: number; voice: 0 | 1 }[];
  listeners: Set<(t: { time: number; voice: 0 | 1 }) => void>;
  emit: (t: { time: number; voice: 0 | 1 }) => void;
  arm: (o?: unknown) => void;
  disarm: () => void;
  dispose: () => void;
}[] = [];

mock.module("@oak/audio", () => ({
  createTapInput: () => {
    const listeners = new Set<(t: { time: number; voice: 0 | 1 }) => void>();
    const recorded: { time: number; voice: 0 | 1 }[] = [];
    const fake = {
      armed: false,
      disposed: false,
      armOpts: undefined as unknown,
      recorded,
      listeners,
      emit(t: { time: number; voice: 0 | 1 }) {
        recorded.push(t);
        for (const cb of listeners) cb(t);
      },
      arm(o?: unknown) {
        this.armed = true;
        this.armOpts = o;
        recorded.length = 0;
      },
      disarm() {
        this.armed = false;
      },
      dispose() {
        this.armed = false;
        this.disposed = true;
        listeners.clear();
      },
      onTap: (cb: (t: { time: number; voice: 0 | 1 }) => void) => {
        listeners.add(cb);
        return () => listeners.delete(cb);
      },
      taps: () => [...recorded],
      tapAt: () => {},
    };
    createdInputs.push(fake);
    return fake;
  },
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { AnswerEnvProvider } = await import("../env.tsx");
const { TapPadAnswer } = await import("./TapPad.tsx");

let container: HTMLDivElement;
beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
beforeEach(() => {
  createdInputs.length = 0;
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
  });

describe("TapPad async start lifecycle guards", () => {
  test("unmounting while awaiting audio.context() creates no TapInput", async () => {
    let resolveCtx!: (c: AudioContext) => void;
    const ctxPromise = new Promise<AudioContext>((r) => {
      resolveCtx = r;
    });
    const root = createRoot(container);
    act(() =>
      root.render(
        <AnswerEnvProvider
          value={{
            audio: { context: () => ctxPromise, click: () => {}, playNote: () => {} } as never,
            tap: { bpm: 100, bars: 1 },
          }}
        >
          <TapPadAnswer
            idBase="t1"
            label="Tap"
            value={[]}
            onChange={() => {}}
            feedback={{ state: "idle" }}
            onSubmit={() => {}}
          />
        </AnswerEnvProvider>,
      ),
    );
    const btn = container.querySelector("button") as HTMLButtonElement;
    act(() => btn.click());
    act(() => root.unmount());
    resolveCtx({ currentTime: 0 } as AudioContext);
    await settle();
    expect(createdInputs).toHaveLength(0);
  });

  test("unmounting while awaiting setup.start() disposes TapInput without throwing", async () => {
    let resolveStart!: (at: number) => void;
    const startPromise = new Promise<number>((r) => {
      resolveStart = r;
    });
    const root = createRoot(container);
    act(() =>
      root.render(
        <AnswerEnvProvider
          value={{
            audio: {
              context: async () => ({ currentTime: 0 }) as AudioContext,
              click: () => {},
              playNote: () => {},
            } as never,
            tap: { bpm: 100, bars: 1, start: () => startPromise },
          }}
        >
          <TapPadAnswer
            idBase="t2"
            label="Tap"
            value={[]}
            onChange={() => {}}
            feedback={{ state: "idle" }}
            onSubmit={() => {}}
          />
        </AnswerEnvProvider>,
      ),
    );
    const btn = container.querySelector("button") as HTMLButtonElement;
    act(() => btn.click());
    await settle();
    expect(createdInputs).toHaveLength(1);
    expect(createdInputs[0]?.armed).toBe(true);
    act(() => root.unmount());
    resolveStart(1.5);
    await settle();
    expect(createdInputs[0]?.disposed).toBe(true);
    expect(createdInputs[0]?.armed).toBe(false);
  });

  test("an error in setup.start() disposes TapInput so armed listeners never leak", async () => {
    const root = createRoot(container);
    act(() =>
      root.render(
        <AnswerEnvProvider
          value={{
            audio: {
              context: async () => ({ currentTime: 0 }) as AudioContext,
              click: () => {},
              playNote: () => {},
            } as never,
            tap: {
              bpm: 100,
              bars: 1,
              start: async () => {
                throw new Error("count-in failed");
              },
            },
          }}
        >
          <TapPadAnswer
            idBase="t3"
            label="Tap"
            value={[]}
            onChange={() => {}}
            feedback={{ state: "idle" }}
            onSubmit={() => {}}
          />
        </AnswerEnvProvider>,
      ),
    );
    const btn = container.querySelector("button") as HTMLButtonElement;
    act(() => btn.click());
    await settle();
    expect(createdInputs).toHaveLength(1);
    expect(createdInputs[0]?.disposed).toBe(true);
    expect(createdInputs[0]?.armed).toBe(false);
    expect(container.textContent).toContain("Sound did not start: count-in failed");
    act(() => root.unmount());
  });

  test("Stop button aborts during starting and taking phases and returns to idle", async () => {
    let resolveStart!: (at: number) => void;
    const startPromise = new Promise<number>((r) => {
      resolveStart = r;
    });
    const ctx = { currentTime: 0 };
    const root = createRoot(container);
    act(() =>
      root.render(
        <AnswerEnvProvider
          value={{
            audio: { context: async () => ctx as AudioContext, click: () => {}, playNote: () => {} } as never,
            tap: { bpm: 120, bars: 1, start: () => startPromise },
          }}
        >
          <TapPadAnswer
            idBase="t-stop"
            label="Tap"
            value={[]}
            onChange={() => {}}
            feedback={{ state: "idle" }}
            onSubmit={() => {}}
          />
        </AnswerEnvProvider>,
      ),
    );
    const startBtn = container.querySelector("button") as HTMLButtonElement;
    act(() => startBtn.click());
    await settle();
    expect(container.querySelector('[data-phase="starting"]')).not.toBeNull();
    const stopBtn = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Stop"));
    expect(stopBtn).toBeDefined();
    act(() => stopBtn?.click());
    expect(container.querySelector('[data-phase="idle"]')).not.toBeNull();
    expect(createdInputs[0]?.disposed).toBe(true);
    // Resolving the aborted start does not restart the take.
    resolveStart(2);
    await settle();
    expect(container.querySelector('[data-phase="idle"]')).not.toBeNull();
    act(() => root.unmount());
  });

  test("custom lane keys are passed to tin.arm and displayed instead of hardcoded F/J", async () => {
    const ctx = { currentTime: 0 };
    const root = createRoot(container);
    act(() =>
      root.render(
        <AnswerEnvProvider
          value={{
            audio: { context: async () => ctx as AudioContext, click: () => {}, playNote: () => {} } as never,
            tap: {
              bpm: 120,
              bars: 1,
              lanes: [
                { label: "Left hand", key: "d", targets: [0, 0.5] },
                { label: "Right hand", key: "k", targets: [0, 1 / 3, 2 / 3] },
              ],
            },
          }}
        >
          <TapPadAnswer
            idBase="t-lanes"
            label="Tap"
            value={[]}
            onChange={() => {}}
            feedback={{ state: "idle" }}
            onSubmit={() => {}}
          />
        </AnswerEnvProvider>,
      ),
    );
    const surface = container.querySelector("[data-tap-surface]");
    expect(surface?.getAttribute("aria-label")).toContain("D for Left hand, K for Right hand");
    expect(container.textContent).toContain("D: Left hand");
    expect(container.textContent).toContain("K: Right hand");
    expect(container.querySelector('[data-lane="0"]')?.textContent).toContain("D");
    expect(container.querySelector('[data-lane="1"]')?.textContent).toContain("K");
    const btn = container.querySelector("button") as HTMLButtonElement;
    act(() => btn.click());
    await settle();
    expect(createdInputs[0]?.armOpts).toEqual({ twoVoices: true, keys: ["d", "k"] });
    act(() => root.unmount());
  });

  test("listenBars excludes accidental taps during listen bars and moves playhead smoothly via rAF", async () => {
    const rafQueue: FrameRequestCallback[] = [];
    const origRaf = globalThis.requestAnimationFrame;
    const origCancel = globalThis.cancelAnimationFrame;
    globalThis.requestAnimationFrame = (cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    };
    globalThis.cancelAnimationFrame = () => {};
    try {
      const ctx = { currentTime: 0 };
      let submitted: number[] = [];
      let took: { taps: number[] } | null = null;
      const root = createRoot(container);
      // 120 BPM, 4/4 => barSec = 2s, listenBars = 1 => responseStart = startAt + 2, lo = startAt + 1.5
      act(() =>
        root.render(
          <AnswerEnvProvider
            value={{
              audio: {
                context: async () => ctx as AudioContext,
                click: () => {},
                playNote: () => {},
              } as never,
              tap: {
                bpm: 120,
                bars: 2,
                listenBars: 1,
                start: async () => 1.0,
                onTake: (t) => {
                  took = t;
                },
              },
            }}
          >
            <TapPadAnswer
              idBase="t-listen"
              label="Tap"
              value={[]}
              onChange={(v) => {
                submitted = v;
              }}
              feedback={{ state: "idle" }}
              onSubmit={() => {}}
            />
          </AnswerEnvProvider>,
        ),
      );
      const btn = container.querySelector("button") as HTMLButtonElement;
      act(() => btn.click());
      await settle();

      const flushRaf = () => {
        const pending = rafQueue.splice(0);
        for (const cb of pending) cb(0);
      };

      // Enter taking phase at t = 0.25s (12.5% of bar 0, sub-beat position).
      ctx.currentTime = 1.25;
      act(flushRaf);
      expect(container.querySelector('[data-phase="taking"]')).not.toBeNull();
      // Next rAF at t = 0.25s sets smooth playhead CSS left on bar 0.
      act(flushRaf);
      const head0 = container.querySelectorAll<HTMLSpanElement>("[data-tap-playhead]")[0];
      expect(head0?.style.display).toBe("");
      expect(head0?.style.left).toBe("12.5%");

      // Advance sub-beat to t = 0.375s (still beat 0, 18.75% of bar 0) — playhead moves smoothly!
      ctx.currentTime = 1.375;
      act(flushRaf);
      expect(head0?.style.left).toBe("18.75%");

      // Accidental tap during listen bar (t = 1.4, well before responseStart - barSec/4 = 2.5)
      act(() => createdInputs[0]?.emit({ time: 1.4, voice: 0 }));
      // Valid pickup tap near bar 2 (t = 2.95 >= 2.5) and beat 1 of bar 2 (t = 3.5)
      act(() => createdInputs[0]?.emit({ time: 2.95, voice: 0 }));
      act(() => createdInputs[0]?.emit({ time: 3.5, voice: 0 }));

      // Finish take (t >= bars * barSec + 0.35 => ctx.currentTime >= 5.35)
      ctx.currentTime = 5.5;
      act(flushRaf);
      expect(container.querySelector('[data-phase="done"]')).not.toBeNull();
      expect(submitted).toEqual([2.95, 3.5]);
      expect(took?.taps).toEqual([2.95, 3.5]);
      act(() => root.unmount());
    } finally {
      globalThis.requestAnimationFrame = origRaf;
      globalThis.cancelAnimationFrame = origCancel;
    }
  });

  test("slotsPerBar: 6 draws six numbered slots (1–6) instead of 16th-note 1 e & a", () => {
    const ctx = { currentTime: 0 };
    const root = createRoot(container);
    act(() =>
      root.render(
        <AnswerEnvProvider
          value={{
            audio: { context: async () => ctx as AudioContext, click: () => {}, playNote: () => {} } as never,
            tap: {
              bpm: 66,
              bars: 1,
              slotsPerBar: 6,
              lanes: [
                { label: "Left hand: the two", key: "f", targets: [0, 0.5] },
                { label: "Right hand: the three", key: "j", targets: [0, 1 / 3, 2 / 3] },
              ],
            },
          }}
        >
          <TapPadAnswer
            idBase="t-six"
            label="Tap"
            value={[]}
            onChange={() => {}}
            feedback={{ state: "idle" }}
            onSubmit={() => {}}
          />
        </AnswerEnvProvider>,
      ),
    );
    const lane0 = container.querySelector('[data-lane="0"]');
    const text = lane0?.textContent ?? "";
    expect(text).toContain("123456");
    expect(text).not.toContain("e&a");
    act(() => root.unmount());
  });

  test("Stop and unmount invoke setup.stop() and cancel fallback count-in click handles", async () => {
    let setupStops = 0;
    let resolveStart!: (at: number) => void;
    const startPromise = new Promise<number>((r) => {
      resolveStart = r;
    });
    const root = createRoot(container);
    act(() =>
      root.render(
        <AnswerEnvProvider
          value={{
            audio: {
              context: async () => ({ currentTime: 0 }) as AudioContext,
              click: () => {},
              playNote: () => {},
            } as never,
            tap: {
              bpm: 120,
              bars: 1,
              start: () => startPromise,
              stop: () => {
                setupStops += 1;
              },
            },
          }}
        >
          <TapPadAnswer
            idBase="t-stop-cb"
            label="Tap"
            value={[]}
            onChange={() => {}}
            feedback={{ state: "idle" }}
            onSubmit={() => {}}
          />
        </AnswerEnvProvider>,
      ),
    );
    const startBtn = container.querySelector("button") as HTMLButtonElement;
    act(() => startBtn.click());
    await settle();
    const stopBtn = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Stop"));
    act(() => stopBtn?.click());
    expect(setupStops).toBe(1);
    resolveStart(1.0);
    await settle();
    act(() => root.unmount());

    // Fallback count-in clicks without setup.start: Stop and unmount cancel all click handles.
    let cancelledClicks = 0;
    const root2 = createRoot(container);
    act(() =>
      root2.render(
        <AnswerEnvProvider
          value={{
            audio: {
              context: async () => ({ currentTime: 0 }) as AudioContext,
              click: () => () => {
                cancelledClicks += 1;
              },
              playNote: () => {},
            } as never,
            tap: { bpm: 120, bars: 1, countInBars: 1 },
          }}
        >
          <TapPadAnswer
            idBase="t-click-cancel"
            label="Tap"
            value={[]}
            onChange={() => {}}
            feedback={{ state: "idle" }}
            onSubmit={() => {}}
          />
        </AnswerEnvProvider>,
      ),
    );
    const startBtn2 = container.querySelector("button") as HTMLButtonElement;
    act(() => startBtn2.click());
    await settle();
    const stopBtn2 = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Stop"));
    act(() => stopBtn2?.click());
    expect(cancelledClicks).toBe(4);
    act(() => root2.unmount());
  });

  test("two-voice touch pads render as semantic buttons with accessible labels and active press state", async () => {
    const root = createRoot(container);
    act(() =>
      root.render(
        <AnswerEnvProvider
          value={{
            audio: {
              context: async () => ({ currentTime: 0 }) as AudioContext,
              click: () => {},
              playNote: () => {},
            } as never,
            tap: { bpm: 120, bars: 1, twoVoices: true },
          }}
        >
          <TapPadAnswer
            idBase="t-voice-btns"
            label="Tap two voices"
            value={[]}
            onChange={() => {}}
            feedback={{ state: "idle" }}
            onSubmit={() => {}}
          />
        </AnswerEnvProvider>,
      ),
    );
    const pad0 = container.querySelector<HTMLButtonElement>('[data-voice-pad="0"]');
    const pad1 = container.querySelector<HTMLButtonElement>('[data-voice-pad="1"]');
    expect(pad0?.tagName).toBe("BUTTON");
    expect(pad1?.tagName).toBe("BUTTON");
    expect(pad0?.getAttribute("type")).toBe("button");
    expect(pad0?.getAttribute("aria-label")).toBe("Tap low voice (key F)");
    expect(pad1?.getAttribute("aria-label")).toBe("Tap high voice (key J)");
    act(() => root.unmount());
  });

  test("4-bar 6/8 uses 2-column grid with concise status line, 4-bar 4/4 compacts bars, and clearing value resets done phase to idle", async () => {
    const { METERS } = await import("@oak/theory");
    const root = createRoot(container);
    const renderPad = (opts: { bars: number; meter: (typeof METERS)["6/8" | "4/4"]; value: number[] }) =>
      act(() =>
        root.render(
          <AnswerEnvProvider
            value={{
              audio: {
                context: async () => ({ currentTime: 0 }) as AudioContext,
                click: () => {},
                playNote: () => {},
              } as never,
              tap: { bpm: 66, bars: opts.bars, meter: opts.meter, countInBars: 1 },
            }}
          >
            <TapPadAnswer
              idBase="t-4bar"
              label="Tap"
              value={opts.value}
              onChange={() => {}}
              feedback={{ state: "idle" }}
              onSubmit={() => {}}
            />
          </AnswerEnvProvider>,
        ),
      );

    // 4-bar 6/8 (6 steps <= 8, no lanes): 2-column grid and shortened compound-meter idle line.
    renderPad({ bars: 4, meter: METERS["6/8"], value: [] });
    const barsWrap = container.querySelector<HTMLElement>("[data-tap-bars]");
    expect(barsWrap?.getAttribute("data-tap-bars")).toBe("grid");
    expect(barsWrap?.className).toContain("sm:grid-cols-2");
    expect(container.querySelector('[data-testid="tap-phase"]')?.textContent).toBe(
      "4 bars of 6/8 · 66 BPM (dotted quarter) · 1-bar count-in",
    );

    // 4-bar 4/4 (16 steps > 8): stacked with compact h-10 bars.
    renderPad({ bars: 4, meter: METERS["4/4"], value: [] });
    expect(container.querySelector("[data-tap-bars]")?.getAttribute("data-tap-bars")).toBe("stack");
    expect(container.querySelector(".h-10.rounded-\\[6px\\]")).not.toBeNull();
    act(() => root.unmount());

    // Starting with recorded taps mounts in "done"; clearing value back to [] syncs phase to "idle".
    const root2 = createRoot(container);
    const renderDone = (value: number[]) =>
      act(() =>
        root2.render(
          <AnswerEnvProvider
            value={{
              audio: {
                context: async () => ({ currentTime: 0 }) as AudioContext,
                click: () => {},
                playNote: () => {},
              } as never,
              tap: { bpm: 100, bars: 1 },
            }}
          >
            <TapPadAnswer
              idBase="t-sync"
              label="Tap"
              value={value}
              onChange={() => {}}
              feedback={{ state: "idle" }}
              onSubmit={() => {}}
            />
          </AnswerEnvProvider>,
        ),
      );
    renderDone([0.5, 1.0]);
    expect(container.querySelector('[data-phase="done"]')).not.toBeNull();
    renderDone([]);
    expect(container.querySelector('[data-phase="idle"]')).not.toBeNull();
    act(() => root2.unmount());
  });

  test("uses valid keyscope='tap-pad' and compacts 4-bar triplet echo listen/tap bars (U13.L05 S2)", async () => {
    const { METERS } = await import("@oak/theory");
    const root = createRoot(container);
    act(() =>
      root.render(
        <AnswerEnvProvider
          value={{
            audio: {
              context: async () => ({ currentTime: 0 }) as AudioContext,
              click: () => {},
              playNote: () => {},
            } as never,
            tap: {
              bpm: 90,
              bars: 4,
              meter: METERS["4/4"],
              stepsPerBeat: 3,
              listenBars: 2,
              countInBars: 1,
            },
          }}
        >
          <TapPadAnswer
            idBase="t-echo-triplets"
            label="Tap"
            value={[]}
            onChange={() => {}}
            feedback={{ state: "idle" }}
            onSubmit={() => {}}
          />
        </AnswerEnvProvider>,
      ),
    );
    const frame = container.querySelector("[data-answer='tap']");
    expect(frame?.getAttribute("data-keyscope")).toBe("tap-pad");

    const listenRows = [...container.querySelectorAll<HTMLElement>('[data-tap-bar-role="listen"]')];
    const tapRows = [...container.querySelectorAll<HTMLElement>('[data-tap-bar-role="tap"]')];
    expect(listenRows).toHaveLength(2);
    expect(tapRows).toHaveLength(2);
    for (const row of listenRows) {
      expect(row.className).toContain("h-7");
      expect(row.textContent).not.toContain("trip");
    }
    for (const row of tapRows) {
      expect(row.className).toContain("h-8");
      expect(row.textContent).toContain("trip");
    }
    act(() => root.unmount());

    // Without setup, keyscope is still "tap-pad".
    const root2 = createRoot(container);
    act(() =>
      root2.render(
        <AnswerEnvProvider value={{}}>
          <TapPadAnswer
            idBase="t-empty"
            label="Tap"
            value={[]}
            onChange={() => {}}
            feedback={{ state: "idle" }}
            onSubmit={() => {}}
          />
        </AnswerEnvProvider>,
      ),
    );
    expect(container.querySelector("[data-answer='tap']")?.getAttribute("data-keyscope")).toBe("tap-pad");
    act(() => root2.unmount());
  });
});
