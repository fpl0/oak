import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act } from "react";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const { createRoot } = await import("react-dom/client");

let stopAllCalls = 0;
let meterDisposeCalls = 0;
let outputSignals: (AbortSignal | undefined)[] = [];
let resolveOutput: (() => void) | null = null;
let rejectMeasure: ((e: Error) => void) | null = null;
const volumeCalls: number[] = [];
let pendingSettingSave: ReturnType<typeof Promise.withResolvers<unknown>> | null = null;
const settingPuts: { key: string; value: unknown }[] = [];

const fakeOak = {
  ctx: { currentTime: 1 },
  master: {
    input: {},
    analyser: {},
    setVolume: (v: number) => {
      volumeCalls.push(v);
    },
  },
  unlock: async () => {},
  stopAll: () => {
    stopAllCalls++;
  },
  sounds: () => [],
};

mock.module("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: unknown) => opts,
  Link: ({ children }: { children?: unknown }) => children ?? null,
}));

const realQueries = await import("../../lib/queries.ts");
mock.module("../../lib/queries.ts", () => ({
  ...realQueries,
  useBootstrap: () => ({
    status: "success",
    isPending: false,
    isError: false,
    data: {
      settings: { volume: 0.8, clickVolume: 0.6, editorFontSize: 15 },
      profile: {
        outputKind: "wired",
        tapLatencyMs: null,
        tapJitterMs: null,
        singLatencyMs: null,
        outputLatencyMs: null,
      },
    },
  }),
  useSettingsPut: () => ({
    isPending: false,
    mutateAsync: (input: { params: { key: string }; body: { value: unknown } }) => {
      settingPuts.push({ key: input.params.key, value: input.body.value });
      pendingSettingSave = Promise.withResolvers();
      return pendingSettingSave.promise;
    },
  }),
}));

mock.module(new URL("../../voice/panels.tsx", import.meta.url).pathname, () => ({
  OutputMeter: () => null,
}));

mock.module(new URL("../../voice/use-output-device.ts", import.meta.url).pathname, () => ({
  useOutputDevice: () => null,
}));

mock.module(new URL("../../voice/pack-status.ts", import.meta.url).pathname, () => ({
  browserPackDeps: () => ({}),
  readPackStatus: async () => null,
  packLine: () => null,
}));

mock.module("@oak/audio", () => ({
  classifyDeviceLabel: () => null,
  cleanDeviceLabel: (s: string) => s,
  outputKindOf: () => null,
  createMasterMeter: () => ({
    prepare: async () => {},
    measure: () =>
      new Promise((_resolve, reject) => {
        rejectMeasure = reject;
      }),
    dispose: () => {
      meterDisposeCalls++;
      rejectMeasure?.(new Error("@oak/audio: the meter was disposed"));
      rejectMeasure = null;
    },
  }),
}));

mock.module(new URL("../../lib/oak.ts", import.meta.url).pathname, () => ({
  getOak: async () => fakeOak,
  peekOak: () => fakeOak,
}));

mock.module(new URL("../../voice/services.ts", import.meta.url).pathname, () => ({
  playAt: () => () => {},
  voiceAudio: async () => ({
    oak: fakeOak,
    calibration: {
      outputCheck: (signal?: AbortSignal) => {
        outputSignals.push(signal);
        return new Promise<void>((resolve) => {
          resolveOutput = resolve;
          signal?.addEventListener("abort", () => resolve(), { once: true });
        });
      },
    },
  }),
}));

const { AudioSettings, OutputCheck, TestPhrase } = await import("./-audio-view.tsx");
const { getClickVolume, getMasterVolume, setClickVolume, setMasterVolume } = await import(
  "../../lib/settings.ts"
);
const { useShell } = await import("../../lib/shell-store.ts");
const { useToasts } = await import("../../ui/kit/Toast.tsx");

let box: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

const flush = async () => {
  await act(async () => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
  });
};

beforeEach(() => {
  stopAllCalls = 0;
  meterDisposeCalls = 0;
  outputSignals = [];
  resolveOutput = null;
  rejectMeasure = null;
  volumeCalls.length = 0;
  settingPuts.length = 0;
  pendingSettingSave = null;
  setMasterVolume(0.8);
  setClickVolume(0.6);
  useShell.getState().setNowPlaying(null);
  for (const t of useToasts.getState().items) useToasts.getState().dismiss(t.id);
  box = document.createElement("div");
  document.body.appendChild(box);
  root = createRoot(box);
});

afterEach(() => {
  act(() => root.unmount());
  box.remove();
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

describe("Settings › Audio playback lifecycle & nowPlaying coordination", () => {
  test("unmounting TestPhrase stops oak, disposes the meter, clears nowPlaying, and does not toast", async () => {
    const readouts: (string | null)[] = [];
    act(() => {
      root.render(<TestPhrase onMeasured={(r) => readouts.push(r)} />);
    });

    const btn = box.querySelector<HTMLButtonElement>('[data-testid="audio-phrase"]');
    expect(btn).not.toBeNull();
    act(() => btn?.click());
    await flush();

    expect(useShell.getState().nowPlaying?.label).toBe("Settings · Test phrase");

    act(() => root.unmount());
    await flush();

    expect(stopAllCalls).toBe(1);
    expect(meterDisposeCalls).toBeGreaterThanOrEqual(1);
    expect(useShell.getState().nowPlaying).toBeNull();
    expect(useToasts.getState().items).toHaveLength(0);
    // Only the initial null reset happened; no corrupted readout was reported after unmount.
    expect(readouts).toEqual([null]);
  });

  test("unmounting OutputCheck aborts outputCheck, stops oak, clears nowPlaying, and skips onPlayed", async () => {
    let played = 0;
    act(() => {
      root.render(<OutputCheck onPlayed={() => played++} />);
    });

    const btn = box.querySelector<HTMLButtonElement>('[data-testid="audio-lr"]');
    act(() => btn?.click());
    await flush();

    expect(useShell.getState().nowPlaying?.label).toBe("Settings · Left/right test");
    expect(outputSignals[0]?.aborted).toBe(false);

    act(() => root.unmount());
    await flush();

    expect(outputSignals[0]?.aborted).toBe(true);
    expect(stopAllCalls).toBe(1);
    expect(useShell.getState().nowPlaying).toBeNull();
    expect(played).toBe(0);
    expect(useToasts.getState().items).toHaveLength(0);
  });

  test("starting OutputCheck while TestPhrase is playing stops TestPhrase via shell nowPlaying", async () => {
    const readouts: (string | null)[] = [];
    let played = 0;
    act(() => {
      root.render(
        <>
          <TestPhrase onMeasured={(r) => readouts.push(r)} />
          <OutputCheck onPlayed={() => played++} />
        </>,
      );
    });

    const phraseBtn = box.querySelector<HTMLButtonElement>('[data-testid="audio-phrase"]');
    const lrBtn = box.querySelector<HTMLButtonElement>('[data-testid="audio-lr"]');

    act(() => phraseBtn?.click());
    await flush();
    expect(useShell.getState().nowPlaying?.label).toBe("Settings · Test phrase");

    // Clicking Left/right test stops the test phrase cleanly before starting.
    act(() => lrBtn?.click());
    await flush();

    expect(stopAllCalls).toBe(1);
    expect(meterDisposeCalls).toBeGreaterThanOrEqual(1);
    expect(useShell.getState().nowPlaying?.label).toBe("Settings · Left/right test");
    expect(useToasts.getState().items).toHaveLength(0);

    // Finishing OutputCheck clears nowPlaying and invokes onPlayed.
    act(() => resolveOutput?.());
    await flush();
    expect(played).toBe(1);
    expect(useShell.getState().nowPlaying).toBeNull();
  });

  test("volume and clickVolume sliders bind optimistically without snap-back and apply immediately", async () => {
    act(() => {
      root.render(<AudioSettings />);
    });
    await flush();

    const sliders = box.querySelectorAll<HTMLInputElement>('input[type="range"]');
    expect(sliders).toHaveLength(2);
    const [masterSlider, clickSlider] = [sliders[0] as HTMLInputElement, sliders[1] as HTMLInputElement];
    expect(masterSlider.value).toBe("80");
    expect(clickSlider.value).toBe("60");

    // Drag Master volume to 45% while the save mutation stays pending: value must stay at 45 (no snap-back)
    // and oak.master.setVolume(0.45) must fire immediately.
    const setInputValue = (el: HTMLInputElement, value: string) => {
      const desc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value");
      desc?.set?.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    };

    act(() => setInputValue(masterSlider, "45"));
    expect(masterSlider.value).toBe("45");
    expect(volumeCalls).toEqual([0.45]);
    expect(getMasterVolume()).toBeCloseTo(0.45, 9);
    expect(settingPuts).toContainEqual({ key: "volume", value: 0.45 });

    // Drag Click volume to 30% while save stays pending: value stays at 30 and clickVolume updates immediately.
    act(() => setInputValue(clickSlider, "30"));
    expect(clickSlider.value).toBe("30");
    expect(getClickVolume()).toBeCloseTo(0.3, 9);
    expect(settingPuts).toContainEqual({ key: "clickVolume", value: 0.3 });

    pendingSettingSave?.resolve({});
    await flush();
  });
});
