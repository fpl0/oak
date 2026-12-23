import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { CalibrationRun, Profile } from "@oak/api";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

interface Deferred<T> {
  promise: Promise<T>;
  resolve(v: T): void;
  reject(e: unknown): void;
}
function deferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const savedRuns: CalibrationRun[] = [];
let failNextWrite = false;
let quiet = false;
let rangeSweepImpl: (
  onFrame: ((f: unknown) => void) | undefined,
  signal: AbortSignal | undefined,
  opts?: { noiseFloorDb?: number },
) => Promise<{ lowMidi: number; highMidi: number; comfortLowMidi: number; comfortHighMidi: number }>;
let lastRangeOpts: { noiseFloorDb?: number } | undefined;
let outputCheckCalls = 0;
let outputCheckSignal: AbortSignal | undefined;
let outputCheckGate: Deferred<void> | null = null;
let tapLatencyImpl: (
  s: AsyncIterable<number>,
  onClick: ((i: number) => void) | undefined,
  signal: AbortSignal | undefined,
) => Promise<{ latencyMs: number; jitterMs: number; taps: number; matches: number; high: boolean }>;
let singLatencyImpl: (
  onClick: ((i: number) => void) | undefined,
  signal: AbortSignal | undefined,
) => Promise<number>;
let voiceAudioGate: Deferred<void> | null = null;
let tapLatencyCalls = 0;

const fakeOak = {
  ctx: { currentTime: 0 },
  unlock: async () => true,
};
const fakeCalibration = {
  devices: async () => ({
    outputLabel: null,
    bluetoothOutput: false,
    inputKind: "builtin",
    inputDeviceId: null,
  }),
  outputCheck: (signal?: AbortSignal) => {
    outputCheckCalls++;
    outputCheckSignal = signal;
    return outputCheckGate ? outputCheckGate.promise : Promise.resolve();
  },
  rangeSweep: (onFrame?: (f: unknown) => void, signal?: AbortSignal, opts?: { noiseFloorDb?: number }) => {
    lastRangeOpts = opts;
    return rangeSweepImpl(onFrame, signal, opts);
  },
  tapLatency: (s: AsyncIterable<number>, onClick?: (i: number) => void, signal?: AbortSignal) => {
    tapLatencyCalls++;
    return tapLatencyImpl(s, onClick, signal);
  },
  singLatency: (onClick?: (i: number) => void, signal?: AbortSignal) => singLatencyImpl(onClick, signal),
};

mock.module(new URL("../../lib/content.ts", import.meta.url).pathname, () => ({
  useContent: () => ({ data: null }),
  contentQueryOptions: () => ({}),
  loadContent: async () => null,
}));
const realQueries = await import("../../lib/queries.ts");
mock.module(new URL("../../lib/queries.ts", import.meta.url).pathname, () => ({
  ...realQueries,
  useCalibrationRun: () => ({
    isPending: false,
    mutateAsync: async ({ body }: { body: CalibrationRun }) => {
      savedRuns.push(body);
      if (failNextWrite) {
        failNextWrite = false;
        throw new Error("Temporary save failure");
      }
      return PROFILE;
    },
  }),
  useCalibrations: () => ({ data: { items: [] }, isPending: false }),
}));
class MockMicError extends Error {
  readonly reason: string;
  constructor(reason: string, message: string) {
    super(message);
    this.reason = reason;
  }
}

let openInputImpl: () => Promise<unknown>;
let playAtImpl: () => (() => void) | undefined;

mock.module(new URL("../services.ts", import.meta.url).pathname, () => ({
  voiceAudio: async () => {
    if (voiceAudioGate) await voiceAudioGate.promise;
    return { oak: fakeOak, calibration: fakeCalibration };
  },
  closeInput: () => {},
  inputDevice: null,
  setInputDevice: () => {},
  listInputs: async () => [],
  micPermission: async () => "denied" as const,
  openInput: () => openInputImpl(),
  playAt: () => playAtImpl(),
}));
mock.module(new URL("../use-voice.ts", import.meta.url).pathname, () => ({
  useQuietChosen: () => quiet,
  useVoice: () => ({
    quiet: false,
    quietSession: false,
    setQuietSession: () => {},
    canSing: true,
    calibrated: true,
  }),
}));
mock.module("@oak/audio", () => ({
  MicError: MockMicError,
  createTapInput: () => ({
    onTap: () => () => {},
    arm: () => {},
    disarm: () => {},
    dispose: () => {},
    tapAt: () => {},
  }),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { KeymapProvider } = await import("../../ui/keys/KeymapProvider.tsx");
const { RangePart } = await import("./RangePart.tsx");
const { LatencyPart } = await import("./LatencyPart.tsx");
const { HeadphonesPart } = await import("./HeadphonesPart.tsx");
const { MicPart } = await import("./MicPart.tsx");
const { PitchMatchPart } = await import("./PitchMatchPart.tsx");
const { FirstSingPart } = await import("./FirstSingPart.tsx");

const PROFILE: Profile = {
  id: 1,
  targetMinutes: 15,
  quiet: false,
  onboardedAt: null,
  inputKind: "builtin",
  outputKind: "headphones",
  noiseFloorDb: null,
  tapLatencyMs: null,
  tapJitterMs: null,
  singLatencyMs: null,
  vocalLowMidi: null,
  vocalHighMidi: null,
  comfortLowMidi: null,
  comfortHighMidi: null,
  preferredTonic: "C",
  learningStyle: "balanced",
  solfege: "syllables",
  lenses: { degrees: true, solfege: true, noteNames: false },
  updatedAt: "2026-11-10T10:00:00.000Z",
} as unknown as Profile;

async function flush() {
  for (let i = 0; i < 6; i++) await Promise.resolve();
}

describe("calibration Stop and Start-race guards", () => {
  let host: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;
  const origRO = globalThis.ResizeObserver;

  beforeEach(() => {
    quiet = false;
    failNextWrite = false;
    savedRuns.length = 0;
    voiceAudioGate = null;
    tapLatencyCalls = 0;
    lastRangeOpts = undefined;
    outputCheckCalls = 0;
    outputCheckSignal = undefined;
    outputCheckGate = null;
    openInputImpl = async () => {
      throw new MockMicError("denied", "Permission denied");
    };
    playAtImpl = () => undefined;
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    globalThis.ResizeObserver = origRO;
  });

  test("RangePart: clicking Stop during sweep restores prior state without saving partial data", async () => {
    const wait = deferred<{
      lowMidi: number;
      highMidi: number;
      comfortLowMidi: number;
      comfortHighMidi: number;
    }>();
    rangeSweepImpl = (_onFrame, signal) => {
      signal?.addEventListener("abort", () => {
        // Simulates calibration.rangeSweep returning a partial range measured before Stop.
        wait.resolve({ lowMidi: 48, highMidi: 64, comfortLowMidi: 51, comfortHighMidi: 61 });
      });
      return wait.promise;
    };

    await act(async () => {
      root.render(
        <KeymapProvider>
          <RangePart profile={PROFILE} context="onboarding" onDone={() => {}} />
        </KeymapProvider>,
      );
      await flush();
    });

    const startBtn = host.querySelector<HTMLButtonElement>('[data-testid="range-start"]');
    expect(startBtn).not.toBeNull();
    await act(async () => {
      startBtn?.click();
      await flush();
    });
    expect(host.querySelector('[data-testid="range-sweeping"]')).not.toBeNull();

    const stopBtn = host.querySelector<HTMLButtonElement>('[data-testid="take-stop"]');
    expect(stopBtn).not.toBeNull();
    await act(async () => {
      stopBtn?.click();
      await flush();
    });

    expect(savedRuns).toEqual([]);
    expect(host.querySelector('[data-testid="range-start"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="range-result"]')).toBeNull();
    expect(host.querySelector('[data-testid="range-unclear"]')).toBeNull();
  });

  test("LatencyPart: double-clicking Start tapping before voiceAudio resolves launches only one run", async () => {
    voiceAudioGate = deferred<void>();
    const wait = deferred<{
      latencyMs: number;
      jitterMs: number;
      taps: number;
      matches: number;
      high: boolean;
    }>();
    tapLatencyImpl = (_s, _onClick, signal) => {
      signal?.addEventListener("abort", () => wait.reject(new RangeError("too few taps")));
      return wait.promise;
    };

    await act(async () => {
      root.render(
        <KeymapProvider>
          <LatencyPart profile={PROFILE} context="onboarding" only="tap" onDone={() => {}} />
        </KeymapProvider>,
      );
      await flush();
    });

    const startBtn = host.querySelector<HTMLButtonElement>('[data-testid="tap-start"]');
    expect(startBtn).not.toBeNull();
    // Two clicks in the same tick before React even commits the "tapping" state.
    await act(async () => {
      startBtn?.click();
      startBtn?.click();
      await flush();
    });
    expect(host.querySelector('[data-testid="take-stop"]')).not.toBeNull();

    await act(async () => {
      voiceAudioGate?.resolve();
      await flush();
    });
    expect(tapLatencyCalls).toBe(1);

    // Clicking Stop cancels cleanly without saving or writing NaN.
    const stopBtn = host.querySelector<HTMLButtonElement>('[data-testid="take-stop"]');
    await act(async () => {
      stopBtn?.click();
      await flush();
    });
    expect(savedRuns).toEqual([]);
    expect(host.querySelector('[data-testid="tap-start"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="tap-result"]')).toBeNull();
  });

  test("LatencyPart: clicking Stop during tapLatency or singLatency discards partial results", async () => {
    // 1) tapLatency returning a valid-looking partial measurement on abort.
    const tapWait = deferred<{
      latencyMs: number;
      jitterMs: number;
      taps: number;
      matches: number;
      high: boolean;
    }>();
    tapLatencyImpl = (_s, _onClick, signal) => {
      signal?.addEventListener("abort", () =>
        tapWait.resolve({ latencyMs: 55, jitterMs: 5, taps: 5, matches: 5, high: false }),
      );
      return tapWait.promise;
    };

    await act(async () => {
      root.render(
        <KeymapProvider>
          <LatencyPart profile={PROFILE} context="onboarding" only="tap" onDone={() => {}} />
        </KeymapProvider>,
      );
      await flush();
    });
    await act(async () => {
      host.querySelector<HTMLButtonElement>('[data-testid="tap-start"]')?.click();
      await flush();
    });
    await act(async () => {
      host.querySelector<HTMLButtonElement>('[data-testid="take-stop"]')?.click();
      await flush();
    });
    expect(savedRuns).toEqual([]);
    expect(host.querySelector('[data-testid="tap-start"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="tap-result"]')).toBeNull();

    // 2) singLatency returning a partial measurement on abort.
    const singWait = deferred<number>();
    singLatencyImpl = (_onClick, signal) => {
      signal?.addEventListener("abort", () => singWait.resolve(120));
      return singWait.promise;
    };
    await act(async () => {
      root.render(
        <KeymapProvider>
          <LatencyPart key="sing" profile={PROFILE} context="onboarding" only="sing" onDone={() => {}} />
        </KeymapProvider>,
      );
      await flush();
    });
    await act(async () => {
      host.querySelector<HTMLButtonElement>('[data-testid="sing-start"]')?.click();
      await flush();
    });
    await act(async () => {
      host.querySelector<HTMLButtonElement>('[data-testid="take-stop"]')?.click();
      await flush();
    });
    expect(savedRuns).toEqual([]);
    expect(host.querySelector('[data-testid="sing-start"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="sing-result"]')).toBeNull();
  });

  for (const part of ["range", "tap", "sing"] as const) {
    test(`a failed ${part} save retries the completed measurement without another take`, async () => {
      let takes = 0;
      failNextWrite = true;
      rangeSweepImpl = async () => {
        takes++;
        return { lowMidi: 48, highMidi: 67, comfortLowMidi: 50, comfortHighMidi: 65 };
      };
      tapLatencyImpl = async () => {
        takes++;
        return { latencyMs: 65, jitterMs: 8, taps: 16, matches: 15, high: false };
      };
      singLatencyImpl = async () => {
        takes++;
        return 84;
      };
      await act(async () => {
        root.render(
          <KeymapProvider>
            {part === "range" ? (
              <RangePart profile={PROFILE} context="settings" onDone={() => {}} />
            ) : (
              <LatencyPart profile={PROFILE} context="settings" only={part} onDone={() => {}} />
            )}
          </KeymapProvider>,
        );
        await flush();
      });
      const byId = (id: string) => host.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
      await act(async () => {
        byId(`${part}-start`)?.click();
        await flush();
      });
      expect(savedRuns).toHaveLength(1);
      expect(byId(`${part}-result`)).toBeNull();
      expect(host.textContent).toContain("Try again to save");
      expect(byId("result-continue")?.disabled).toBe(true);
      await act(async () => {
        byId("result-retry")?.click();
        await flush();
      });
      expect(takes).toBe(1);
      expect(savedRuns).toHaveLength(2);
      expect(savedRuns[1]).toEqual(savedRuns[0]);
      expect(byId(`${part}-result`)).not.toBeNull();
      expect(byId("result-continue")?.disabled).toBe(false);
    });
  }

  test("switching to Quiet mid-take stops the singing clock and discards the measurement", async () => {
    const wait = deferred<number>();
    let aborted = false;
    singLatencyImpl = (_onClick, signal) => {
      signal?.addEventListener("abort", () => {
        aborted = true;
        wait.resolve(80);
      });
      return wait.promise;
    };
    const profile = { ...PROFILE, tapLatencyMs: 80 };
    const show = () => (
      <KeymapProvider>
        <LatencyPart profile={profile} context="onboarding" onDone={() => {}} />
      </KeymapProvider>
    );
    await act(async () => root.render(show()));
    await act(async () => {
      host.querySelector<HTMLButtonElement>('[data-testid="sing-start"]')?.click();
      await flush();
    });
    expect(host.querySelector('[data-testid="take-stop"]')).not.toBeNull();
    quiet = true;
    await act(async () => {
      root.render(show());
      await flush();
    });
    expect(aborted).toBe(true);
    expect(savedRuns).toHaveLength(0);
    expect(host.querySelector('[data-testid="latency-tap"]')).not.toBeNull();
  });

  test("RangePart forwards profile.noiseFloorDb to calibration.rangeSweep", async () => {
    rangeSweepImpl = async () => ({ lowMidi: 48, highMidi: 67, comfortLowMidi: 50, comfortHighMidi: 65 });
    const noisyProfile = { ...PROFILE, noiseFloorDb: -42 } as unknown as Profile;
    await act(async () => {
      root.render(
        <KeymapProvider>
          <RangePart profile={noisyProfile} context="onboarding" onDone={() => {}} />
        </KeymapProvider>,
      );
      await flush();
    });
    await act(async () => {
      host.querySelector<HTMLButtonElement>('[data-testid="range-start"]')?.click();
      await flush();
    });
    expect(lastRangeOpts).toEqual({ noiseFloorDb: -42 });
  });

  test("HeadphonesPart guards re-entry and aborts outputCheck signal on unmount", async () => {
    outputCheckGate = deferred<void>();
    await act(async () => {
      root.render(
        <KeymapProvider>
          <HeadphonesPart profile={PROFILE} context="onboarding" onDone={() => {}} />
        </KeymapProvider>,
      );
      await flush();
    });
    const btn = host.querySelector<HTMLButtonElement>('[data-testid="lr-play"]');
    await act(async () => {
      btn?.click();
      btn?.click();
      await flush();
    });
    expect(outputCheckCalls).toBe(1);
    expect(outputCheckSignal?.aborted).toBe(false);
    act(() => root.unmount());
    expect(outputCheckSignal?.aborted).toBe(true);
    root = createRoot(host);
  });

  test("MicPart shows Electron desktop System Settings copy when running in desktop app", async () => {
    const origUA = navigator.userAgent;
    Object.defineProperty(navigator, "userAgent", {
      value: "Mozilla/5.0 Electron/35.0.0",
      configurable: true,
    });
    try {
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      await act(async () => {
        root.render(
          <QueryClientProvider client={qc}>
            <KeymapProvider>
              <MicPart profile={PROFILE} context="onboarding" onDone={() => {}} />
            </KeymapProvider>
          </QueryClientProvider>,
        );
        await flush();
      });
      await act(async () => {
        host.querySelector<HTMLButtonElement>('[data-testid="mic-allow"]')?.click();
        await flush();
      });
      const denied = host.querySelector('[data-testid="mic-denied"]');
      expect(denied?.textContent).toContain("System Settings › Privacy & Security › Microphone");
      expect(denied?.textContent).not.toContain("address bar");
    } finally {
      Object.defineProperty(navigator, "userAgent", { value: origUA, configurable: true });
    }
  });

  test("PitchMatchPart shows Electron desktop System Settings copy when mic is denied", async () => {
    const origUA = navigator.userAgent;
    Object.defineProperty(navigator, "userAgent", {
      value: "Mozilla/5.0 Electron/35.0.0",
      configurable: true,
    });
    try {
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      await act(async () => {
        root.render(
          <QueryClientProvider client={qc}>
            <KeymapProvider>
              <PitchMatchPart profile={PROFILE} context="onboarding" onDone={() => {}} />
            </KeymapProvider>
          </QueryClientProvider>,
        );
        await flush();
      });
      await act(async () => {
        host.querySelector<HTMLButtonElement>('[data-testid="match-start"]')?.click();
        await flush();
      });
      expect(host.textContent).toContain("System Settings › Privacy & Security › Microphone");
      expect(host.textContent).not.toContain("address bar");
    } finally {
      Object.defineProperty(navigator, "userAgent", { value: origUA, configurable: true });
    }
  });

  test("PitchMatchPart stops playAt handle and unsubscribes onFrame on Stop", async () => {
    let cueStopped = 0;
    let frameOff = 0;
    let micClosed = 0;
    playAtImpl = () => () => {
      cueStopped++;
    };
    openInputImpl = async () => ({
      interrupted: new AbortController().signal,
      onFrame: () => () => {
        frameOff++;
      },
      singing: () => {},
      close: () => {
        micClosed++;
      },
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <KeymapProvider>
            <PitchMatchPart profile={PROFILE} context="onboarding" onDone={() => {}} />
          </KeymapProvider>
        </QueryClientProvider>,
      );
      await flush();
    });
    await act(async () => {
      host.querySelector<HTMLButtonElement>('[data-testid="match-start"]')?.click();
      await flush();
    });
    expect(host.querySelector('[data-testid="match-status"]')?.textContent).toContain("listen");
    await act(async () => {
      host.querySelector<HTMLButtonElement>('[data-testid="take-stop"]')?.click();
      await flush();
    });
    expect(cueStopped).toBe(1);
    expect(frameOff).toBe(1);
    expect(micClosed).toBeGreaterThanOrEqual(1);
  });

  test("FirstSingPart shows Playing… with Stop during cue playback", async () => {
    let cueStopped = 0;
    let micOpened = 0;
    playAtImpl = () => () => {
      cueStopped++;
    };
    openInputImpl = async () => {
      micOpened++;
      return {
        interrupted: new AbortController().signal,
        onFrame: () => () => {},
        singing: () => {},
        close: () => {},
      };
    };
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <KeymapProvider>
            <FirstSingPart profile={PROFILE} context="onboarding" onDone={() => {}} />
          </KeymapProvider>
        </QueryClientProvider>,
      );
      await flush();
    });
    await act(async () => {
      host.querySelector<HTMLButtonElement>('[data-testid="first-sing-start"]')?.click();
      await flush();
    });
    expect(host.querySelector('[data-testid="part-running"]')?.textContent).toContain("Playing…");
    const stopBtn = host.querySelector<HTMLButtonElement>('[data-testid="take-stop"]');
    expect(stopBtn).not.toBeNull();
    await act(async () => {
      stopBtn?.click();
      await flush();
    });
    expect(cueStopped).toBe(1);
    expect(micOpened).toBe(0);
    expect(host.querySelector('[data-testid="first-sing-start"]')).not.toBeNull();
  });

  test("LatencyPart maps MicError(denied) on singing to permission guidance instead of Sound didn't start", async () => {
    singLatencyImpl = async () => {
      throw new MockMicError("denied", "Permission denied");
    };
    await act(async () => {
      root.render(
        <KeymapProvider>
          <LatencyPart profile={PROFILE} context="onboarding" only="sing" onDone={() => {}} />
        </KeymapProvider>,
      );
      await flush();
    });
    await act(async () => {
      host.querySelector<HTMLButtonElement>('[data-testid="sing-start"]')?.click();
      await flush();
    });
    expect(host.textContent).toContain("Microphone access is off");
    expect(host.textContent).not.toContain("Sound didn't start");
  });
});
