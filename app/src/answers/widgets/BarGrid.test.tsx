import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { AnswerSpecOf } from "../types.ts";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { AnswerEnvProvider } = await import("../env.tsx");
const { BarGridAnswer } = await import("./BarGrid.tsx");

let container: HTMLDivElement;
beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const JAZZ_SPEC: AnswerSpecOf<"bar-grid"> = {
  ui: "bar-grid",
  bars: 12,
  perRow: 4,
  entry: "symbol",
  qualities: ["maj7", "7", "m7", "m7b5", "dim7"],
  given: [1, 4, 11, 12],
};
const JAZZ_GRID = ["F7", "Bb7", "F7", "Cm7", "Bb7", "Bo7", "F7", "D7", "Gm7", "C7", "F7", "Gm7"];
const F_MAJOR = { tonic: "F", mode: "major" } as const;
const SILENT_AUDIO = { playNote: () => {} } as never;

describe("BarGridAnswer (#4 chord entry and editable initial selection)", () => {
  test("J4.L02 S3 renders B°7 (+4) and can place it in Bar 6 by click or keyboard (+4 / #4)", () => {
    let latest: string[] = ["F7", "", "", "Cm7", "", "", "", "", "", "", "F7", "Gm7"];
    const root = createRoot(container);
    const render = (value: string[]) =>
      act(() =>
        root.render(
          <AnswerEnvProvider value={{ audio: SILENT_AUDIO, harmony: { key: F_MAJOR } }}>
            <BarGridAnswer
              idBase="bg-j4"
              label="Chart"
              spec={JAZZ_SPEC}
              value={value}
              onChange={(next) => {
                latest = next;
              }}
              feedback={{ state: "idle" }}
              onSubmit={() => {}}
            />
          </AnswerEnvProvider>,
        ),
      );
    render(latest);

    const sharpBtn = container.querySelector<HTMLButtonElement>('[data-chord="Bo7"]');
    expect(sharpBtn).not.toBeNull();
    expect(sharpBtn?.textContent).toContain("B°7");
    expect(sharpBtn?.textContent).toContain("+4");
    expect(sharpBtn?.className).toContain("border-dashed");

    // Select Bar 6 (index 5) and click B°7.
    const bar6 = container.querySelector<HTMLButtonElement>('[data-bar="5"]');
    act(() => bar6?.click());
    act(() => sharpBtn?.click());
    expect(latest[5]).toBe("Bo7");

    // Keyboard entry: '+' then '4' places Bo7 on the selected editable bar (Bar 2, index 1).
    latest = ["F7", "", "", "Cm7", "", "", "", "", "", "", "F7", "Gm7"];
    render(latest);
    const bar2 = container.querySelector<HTMLButtonElement>('[data-bar="1"]');
    act(() => bar2?.click());
    act(() => {
      bar2?.dispatchEvent(new KeyboardEvent("keydown", { key: "+", bubbles: true }));
    });
    expect(container.querySelector('[aria-live="polite"]')?.textContent).toBe("sharp — now a digit");
    act(() => {
      bar2?.dispatchEvent(new KeyboardEvent("keydown", { key: "4", code: "Digit4", bubbles: true }));
    });
    expect(latest[1]).toBe("Bo7");

    // Keyboard entry: '#' then '4' also places Bo7.
    latest = ["F7", "", "", "Cm7", "", "", "", "", "", "", "F7", "Gm7"];
    render(latest);
    const bar3 = container.querySelector<HTMLButtonElement>('[data-bar="2"]');
    act(() => bar3?.click());
    act(() => {
      bar3?.dispatchEvent(new KeyboardEvent("keydown", { key: "#", code: "Digit3", bubbles: true }));
    });
    act(() => {
      bar3?.dispatchEvent(new KeyboardEvent("keydown", { key: "4", code: "Digit4", bubbles: true }));
    });
    expect(latest[2]).toBe("Bo7");

    act(() => root.unmount());
  });

  test("revisiting a filled chart with given Bar 1 lands on the first editable bar, not locked Bar 1", () => {
    const root = createRoot(container);
    act(() =>
      root.render(
        <AnswerEnvProvider value={{ audio: SILENT_AUDIO, harmony: { key: F_MAJOR } }}>
          <BarGridAnswer
            idBase="bg-revisit"
            label="Chart"
            spec={JAZZ_SPEC}
            value={JAZZ_GRID}
            onChange={() => {}}
            feedback={{ state: "idle" }}
            onSubmit={() => {}}
          />
        </AnswerEnvProvider>,
      ),
    );

    const bar1 = container.querySelector<HTMLButtonElement>('[data-bar="0"]');
    const bar2 = container.querySelector<HTMLButtonElement>('[data-bar="1"]');
    expect(bar1?.getAttribute("aria-pressed")).toBe("false");
    expect(bar2?.getAttribute("aria-pressed")).toBe("true");

    const chordBtn = container.querySelector<HTMLButtonElement>('[data-chord="Bo7"]');
    expect(chordBtn?.getAttribute("aria-disabled")).toBeNull();

    act(() => root.unmount());
  });

  test("disabled editing keys do not swallow events, empty playAll is a no-op, and Stop silences playEvents", async () => {
    let stoppedWithSilence: boolean | null = null;
    let playEventsCalls = 0;
    const fakeAudio = {
      context: async () => ({ currentTime: 0 }) as AudioContext,
      click: () => {},
      playNote: () => {},
      playEvents: async () => {
        playEventsCalls++;
        let doneRes!: () => void;
        return {
          startTime: 0,
          ctx: { currentTime: 0 } as AudioContext,
          done: new Promise<void>((r) => {
            doneRes = r;
          }),
          stop: (silence = false) => {
            stoppedWithSilence = silence;
            doneRes();
          },
        };
      },
    };
    const root = createRoot(container);
    const renderGrid = (value: string[], disabled: boolean) =>
      act(() =>
        root.render(
          <AnswerEnvProvider value={{ audio: fakeAudio, harmony: { key: F_MAJOR } }}>
            <BarGridAnswer
              idBase="bg-guards"
              label="Chart"
              spec={{ ...JAZZ_SPEC, given: [] }}
              value={value}
              disabled={disabled}
              onChange={() => {}}
              feedback={{ state: "idle" }}
              onSubmit={() => {}}
            />
          </AnswerEnvProvider>,
        ),
      );

    // 1. Disabled editing keys do not call preventDefault.
    renderGrid(JAZZ_GRID, true);
    const bar1 = container.querySelector<HTMLButtonElement>('[data-bar="0"]') as HTMLButtonElement;
    for (const evInit of [
      { key: "-", code: "Minus" },
      { key: "+", code: "Equal" },
      { key: "1", code: "Digit1" },
      { key: "q", code: "KeyQ" },
      { key: "Backspace", code: "Backspace" },
    ]) {
      const ev = new KeyboardEvent("keydown", { ...evInit, bubbles: true, cancelable: true });
      act(() => {
        bar1.dispatchEvent(ev);
      });
      expect(ev.defaultPrevented).toBe(false);
    }

    // 2. Pressing P on an empty chart (last < 0) does not invoke playEvents.
    renderGrid(Array(12).fill(""), false);
    const emptyBar = container.querySelector<HTMLButtonElement>('[data-bar="0"]') as HTMLButtonElement;
    await act(async () => {
      emptyBar.dispatchEvent(new KeyboardEvent("keydown", { key: "p", code: "KeyP", bubbles: true }));
      await Promise.resolve();
    });
    expect(playEventsCalls).toBe(0);

    // 3. Playing a filled chart and pressing Stop silences active ringing audio (stop(true)).
    renderGrid(JAZZ_GRID, false);
    const playBtn = [...container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Play the chart"),
    );
    await act(async () => {
      playBtn?.click();
      await Promise.resolve();
    });
    expect(playEventsCalls).toBe(1);
    const stopBtn = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Stop"));
    act(() => stopBtn?.click());
    expect(stoppedWithSilence).toBe(true);

    act(() => root.unmount());
  });
});
