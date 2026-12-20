import { afterAll, afterEach, beforeAll, describe, expect, mock, test } from "bun:test";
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
  constructor(_ctx: unknown, opts: { fftSize?: number } = {}) {
    super();
    this.fftSize = opts.fftSize ?? 2048;
  }
  getFloatTimeDomainData(a: Float32Array): void {
    a.fill(0);
  }
  getFloatFrequencyData(a: Float32Array): void {
    a.fill(-100);
  }
}

const destination = new FakeNode();
let output = {
  destinationGain: new FakeGain(null),
  initializeAudio() {
    this.destinationGain = new FakeGain(null);
    this.destinationGain.connect(destination);
  },
};
let initAudioImpl: () => Promise<void> = async () => {};

const realWebaudio = await import("@strudel/webaudio");
mock.module("@strudel/webaudio", () => ({
  ...realWebaudio,
  setAudioContext: () => {},
  initAudio: () => initAudioImpl(),
  setLogger: () => {},
  resetGlobalEffects: () => {},
  getSuperdoughAudioController: () => ({ output }),
}));

const realPack = await import("./pack.ts");
mock.module("./pack.ts", () => ({
  ...realPack,
  prebake: async () => ({ packVersion: "v-test", publicRoot: "/sounds/v-test", files: {} }),
  soundNames: () => [],
}));

const { createOakStrudel, resetOakStrudelForTests } = await import("./index.ts");

const GLOBALS = ["GainNode", "BiquadFilterNode", "DynamicsCompressorNode", "AnalyserNode"] as const;
const saved = new Map<string, PropertyDescriptor | undefined>();

beforeAll(() => {
  if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
  const g = globalThis as Record<string, unknown>;
  for (const name of GLOBALS) saved.set(name, Object.getOwnPropertyDescriptor(g, name));
  g.GainNode = FakeGain;
  g.BiquadFilterNode = FakeBiquad;
  g.DynamicsCompressorNode = FakeCompressor;
  g.AnalyserNode = FakeAnalyser;
});

afterEach(() => {
  resetOakStrudelForTests();
  initAudioImpl = async () => {};
  output = {
    destinationGain: new FakeGain(null),
    initializeAudio() {
      this.destinationGain = new FakeGain(null);
      this.destinationGain.connect(destination);
    },
  };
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

function makeCtx(resumeFn: () => Promise<void>) {
  const ctx = {
    state: "suspended" as AudioContextState,
    currentTime: 0,
    sampleRate: 48_000,
    destination,
    resumeCalls: 0,
    resume() {
      ctx.resumeCalls++;
      return resumeFn();
    },
    addEventListener() {},
    removeEventListener() {},
    createMediaStreamDestination: () => new FakeNode(),
    createGain: () => new FakeGain(null),
  };
  return ctx;
}

describe("OakStrudel.unlock() gesture bypass and dispose race", () => {
  test("calls ctx.resume() synchronously on a real gesture even while an earlier non-gesture unlock is pending", async () => {
    const stuckNonGesture = Promise.withResolvers<void>();
    let call = 0;
    const ctx = makeCtx(() => {
      call++;
      if (call === 1) return stuckNonGesture.promise;
      ctx.state = "running";
      return Promise.resolve();
    });

    const oak = createOakStrudel({
      ctx: ctx as unknown as AudioContext,
      soundsRoot: "/sounds/v-test",
      toolbox: [],
      lint: () => ({ ok: true, diagnostics: [], used: [], locked: [], lockedTools: [] }),
      panicKey: false,
      autoUnlock: false,
    });

    // Non-gesture unlock starts and stalls waiting for ctx.resume().
    const p1 = oak.unlock();
    expect(ctx.resumeCalls).toBe(1);

    // Real user gesture calls unlock() synchronously while p1 is still pending.
    const p2 = oak.unlock();
    // ctx.resume() MUST have been invoked synchronously before returning from unlock().
    expect(ctx.resumeCalls).toBe(2);
    expect(await p2).toBe(true);
    expect(oak.audio.get()).toBe("running");
    expect(oak.master.attachCount()).toBe(1);

    stuckNonGesture.resolve();
    await p1;
  });

  test("disposing while ctx.resume() or initAudio() is pending never attaches superdough", async () => {
    const initGate = Promise.withResolvers<void>();
    initAudioImpl = () => initGate.promise;
    const ctx = makeCtx(() => {
      ctx.state = "running";
      return Promise.resolve();
    });

    const oak = createOakStrudel({
      ctx: ctx as unknown as AudioContext,
      soundsRoot: "/sounds/v-test",
      toolbox: [],
      lint: () => ({ ok: true, diagnostics: [], used: [], locked: [], lockedTools: [] }),
      panicKey: false,
      autoUnlock: false,
    });

    const pending = oak.unlock();
    await Promise.resolve();
    await Promise.resolve();
    oak.dispose();
    initGate.resolve();
    expect(await pending).toBe(false);
    expect(oak.master.attachCount()).toBe(0);
    expect((output as { __oakHooked?: boolean }).__oakHooked).toBeUndefined();
  });
});
