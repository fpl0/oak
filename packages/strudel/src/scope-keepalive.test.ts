import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

class FakeParam {
  constructor(public value: number) {}
  setTargetAtTime(v: number): this {
    this.value = v;
    return this;
  }
  setValueAtTime(v: number): this {
    this.value = v;
    return this;
  }
  linearRampToValueAtTime(v: number): this {
    this.value = v;
    return this;
  }
  cancelScheduledValues(): this {
    return this;
  }
}

class FakeNode {
  readonly out = new Set<FakeNode>();
  connect(to: FakeNode): FakeNode {
    this.out.add(to);
    return to;
  }
  disconnect(to?: FakeNode): void {
    if (to) this.out.delete(to);
    else this.out.clear();
  }
}

class FakeGain extends FakeNode {
  gain: FakeParam;
  constructor(_ctx: unknown, opts: { gain?: number } = {}) {
    super();
    this.gain = new FakeParam(opts.gain ?? 1);
  }
}
class FakeBiquad extends FakeNode {
  type: string;
  frequency: FakeParam;
  Q: FakeParam;
  constructor(_ctx: unknown, opts: { type?: string; frequency?: number; Q?: number } = {}) {
    super();
    this.type = opts.type ?? "lowpass";
    this.frequency = new FakeParam(opts.frequency ?? 350);
    this.Q = new FakeParam(opts.Q ?? 1);
  }
}
class FakeCompressor extends FakeNode {}
class FakeAnalyser extends FakeNode {
  fftSize: number;
  frequencyBinCount: number;
  smoothingTimeConstant = 0;
  constructor(_ctx: unknown, opts: { fftSize?: number } = {}) {
    super();
    this.fftSize = opts.fftSize ?? 2048;
    this.frequencyBinCount = this.fftSize / 2;
  }
  getFloatTimeDomainData(a: Float32Array): void {
    a.fill(0);
  }
  getFloatFrequencyData(a: Float32Array): void {
    a.fill(-100);
  }
}

class FakeConstantSource extends FakeNode {
  static created: FakeConstantSource[] = [];
  started = 0;
  stopped = 0;
  disconnected = 0;
  constructor(_ctx: unknown, _opts?: { offset?: number }) {
    super();
    FakeConstantSource.created.push(this);
  }
  start(): void {
    this.started++;
  }
  stop(): void {
    this.stopped++;
  }
  override disconnect(to?: FakeNode): void {
    this.disconnected++;
    super.disconnect(to);
  }
}

let analyserInstance = new FakeAnalyser(null);
const destination = new FakeNode();
const output = {
  destinationGain: new FakeGain(null),
  initializeAudio() {
    this.destinationGain = new FakeGain(null);
    this.destinationGain.connect(destination);
  },
};

const realWebaudio = await import("@strudel/webaudio");
mock.module("@strudel/webaudio", () => ({
  ...realWebaudio,
  setAudioContext: () => {},
  initAudio: async () => {},
  getSuperdoughAudioController: () => ({ output }),
  getAnalyserById: () => analyserInstance,
  resetGlobalEffects: () => {
    analyserInstance = new FakeAnalyser(null);
    output.initializeAudio();
  },
  setLogger: () => {},
  getSound: () => undefined,
}));

let prebakeGate: Promise<void> = Promise.resolve();
let prebakeFinished = true;
const preloadCalls: { spec: unknown; afterPrebake: boolean }[] = [];

const realPack = await import("./pack.ts");
mock.module("./pack.ts", () => ({
  ...realPack,
  prebake: async () => {
    prebakeFinished = false;
    await prebakeGate;
    prebakeFinished = true;
    return { packVersion: "test", publicRoot: "/sounds", banks: {}, sounds: {} };
  },
  packFileUrls: async () => [],
  soundNames: () => [],
}));

const realPreload = await import("./preload.ts");
mock.module("./preload.ts", () => ({
  ...realPreload,
  preloadSpec: async (spec: unknown) => {
    preloadCalls.push({ spec, afterPrebake: prebakeFinished });
    return { warmed: 0, synths: 0, missing: [], ms: 0 };
  },
  warmAll: async (values: unknown) => {
    preloadCalls.push({ spec: { values }, afterPrebake: prebakeFinished });
    return { warmed: 0, synths: 0, missing: [], ms: 0 };
  },
}));

const GLOBALS = [
  "GainNode",
  "BiquadFilterNode",
  "DynamicsCompressorNode",
  "AnalyserNode",
  "ConstantSourceNode",
] as const;
const saved = new Map<string, PropertyDescriptor | undefined>();

beforeAll(() => {
  GlobalRegistrator.register();
  const g = globalThis as Record<string, unknown>;
  for (const name of GLOBALS) saved.set(name, Object.getOwnPropertyDescriptor(g, name));
  g.GainNode = FakeGain;
  g.BiquadFilterNode = FakeBiquad;
  g.DynamicsCompressorNode = FakeCompressor;
  g.AnalyserNode = FakeAnalyser;
  g.ConstantSourceNode = FakeConstantSource;
});

afterAll(async () => {
  const g = globalThis as Record<string, unknown>;
  for (const name of GLOBALS) {
    const d = saved.get(name);
    if (d) Object.defineProperty(g, name, d);
    else delete g[name];
  }
  await GlobalRegistrator.unregister();
});

const { createOakStrudel, resetOakStrudelForTests } = await import("./index.ts");

function fakeCtx(initialState: AudioContextState = "running") {
  const listeners = new Map<string, Set<() => void>>();
  const ctx = {
    state: initialState as string,
    currentTime: 0,
    sampleRate: 48_000,
    destination,
    resumeCalls: 0,
    resume: async () => {
      ctx.resumeCalls++;
      ctx.state = "running";
    },
    addEventListener: (type: string, fn: () => void) => {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(fn);
    },
    removeEventListener: (type: string, fn: () => void) => {
      listeners.get(type)?.delete(fn);
    },
    emit(type: string) {
      for (const fn of [...(listeners.get(type) ?? [])]) fn();
    },
    createMediaStreamDestination: () => new FakeNode(),
  };
  return ctx;
}

describe("track scope ConstantSourceNode keepalives", () => {
  test("stopped and disconnected on Panic (stopAll) and on dispose() without leaking", async () => {
    FakeConstantSource.created = [];
    const oak = createOakStrudel({
      ctx: fakeCtx() as unknown as AudioContext,
      soundsRoot: "/sounds",
      toolbox: [],
      lint: () => ({ ok: true, diagnostics: [], used: [], locked: [], lockedTools: [] }),
      autoUnlock: false,
      panicKey: false,
    });

    await oak.unlock();
    oak.scope.setSource({ kind: "track", label: "bass" });
    oak.scope.wave();
    expect(FakeConstantSource.created).toHaveLength(1);
    const first = FakeConstantSource.created[0] as FakeConstantSource;
    expect(first.started).toBe(1);
    expect(first.stopped).toBe(0);

    // Panic stops and disconnects the first keepalive; the next wave() creates a fresh one for the new analyser.
    oak.stopAll();
    expect(first.stopped).toBe(1);
    expect(first.disconnected).toBeGreaterThanOrEqual(1);

    oak.scope.wave();
    expect(FakeConstantSource.created).toHaveLength(2);
    const second = FakeConstantSource.created[1] as FakeConstantSource;
    expect(second.started).toBe(1);
    expect(second.stopped).toBe(0);

    // dispose() stops and disconnects the active keepalive; reading scope afterwards creates no new node.
    oak.dispose();
    expect(second.stopped).toBe(1);
    expect(second.disconnected).toBeGreaterThanOrEqual(1);
    oak.scope.wave();
    expect(FakeConstantSource.created).toHaveLength(2);
    resetOakStrudelForTests();
  });
});

describe("runtime prebake ordering and autoUnlock re-attachment", () => {
  test("cold-start playEvents waits for prebake before warming pitches and extra hints", async () => {
    preloadCalls.length = 0;
    let releasePrebake = () => {};
    prebakeGate = new Promise<void>((resolve) => {
      releasePrebake = resolve;
    });
    const ctx = fakeCtx("running");
    const oak = createOakStrudel({
      ctx: ctx as unknown as AudioContext,
      soundsRoot: "/sounds",
      toolbox: [],
      lint: () => ({ ok: true, diagnostics: [], used: [], locked: [], lockedTools: [] }),
      autoUnlock: false,
      panicKey: false,
    });
    const h = oak.playEvents({
      events: [{ at: 0, dur: 0.1, value: { s: "piano", note: 60 } }],
      durationSec: 0.1,
      preload: ["piano", "hh"],
    });
    try {
      await Bun.sleep(10);
      expect(preloadCalls).toEqual([]);
      releasePrebake();
      await oak.ready;
      await Bun.sleep(10);
      expect(preloadCalls).toEqual([
        { spec: { values: [{ s: "piano", note: 60 }] }, afterPrebake: true },
        { spec: { sounds: [{ s: "hh" }] }, afterPrebake: true },
      ]);
    } finally {
      releasePrebake();
      h.stop();
      await h.done;
      oak.dispose();
      prebakeGate = Promise.resolve();
      resetOakStrudelForTests();
    }
  });

  test("autoUnlock re-attaches gesture listeners after AudioContext suspension and removes them on dispose()", async () => {
    const ctx = fakeCtx("suspended");
    const oak = createOakStrudel({
      ctx: ctx as unknown as AudioContext,
      soundsRoot: "/sounds",
      toolbox: [],
      lint: () => ({ ok: true, diagnostics: [], used: [], locked: [], lockedTools: [] }),
      autoUnlock: true,
      panicKey: false,
    });
    expect(oak.audio.get()).toBe("locked");

    // 1. First gesture unlocks audio.
    document.dispatchEvent(new Event("pointerdown"));
    await Bun.sleep(10);
    expect(oak.audio.get()).toBe("running");
    expect(ctx.resumeCalls).toBe(1);

    // 2. AudioContext suspends: audio state reflects suspension and gesture listeners re-attach.
    ctx.state = "suspended";
    ctx.emit("statechange");
    expect(oak.audio.get()).toBe("suspended");

    // 3. Next user gesture re-unlocks automatically.
    document.dispatchEvent(new Event("keydown"));
    await Bun.sleep(10);
    expect(oak.audio.get()).toBe("running");
    expect(ctx.resumeCalls).toBe(2);

    // 4. Suspend again, then dispose(): gestures after dispose() do not resume.
    ctx.state = "interrupted";
    ctx.emit("statechange");
    expect(oak.audio.get()).toBe("interrupted");
    oak.dispose();
    document.dispatchEvent(new Event("pointerdown"));
    await Bun.sleep(10);
    expect(ctx.resumeCalls).toBe(2);
    resetOakStrudelForTests();
  });
});
