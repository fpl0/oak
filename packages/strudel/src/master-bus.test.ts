import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";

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
}

class FakeOutput {
  destinationGain: FakeGain | null = null;
  initCalls = 0;
  __oakHooked?: boolean;
  constructor(private readonly destination: FakeNode) {}
  initializeAudio(): void {
    this.initCalls++;
    const g = new FakeGain(null, { gain: 1 });
    g.connect(this.destination);
    this.destinationGain = g;
  }
}

let currentOutput: FakeOutput;
const realWebaudio = await import("@strudel/webaudio");
mock.module("@strudel/webaudio", () => ({
  ...realWebaudio,
  getSuperdoughAudioController: () => ({ output: currentOutput }),
}));

const { createMasterBus } = await import("./master-bus.ts");

const GLOBALS = ["GainNode", "BiquadFilterNode", "DynamicsCompressorNode", "AnalyserNode"] as const;
const saved = new Map<string, PropertyDescriptor | undefined>();

beforeAll(() => {
  const g = globalThis as Record<string, unknown>;
  for (const name of GLOBALS) saved.set(name, Object.getOwnPropertyDescriptor(g, name));
  g.GainNode = FakeGain;
  g.BiquadFilterNode = FakeBiquad;
  g.DynamicsCompressorNode = FakeCompressor;
  g.AnalyserNode = FakeAnalyser;
});

afterAll(() => {
  const g = globalThis as Record<string, unknown>;
  for (const name of GLOBALS) {
    const d = saved.get(name);
    if (d) Object.defineProperty(g, name, d);
    else delete g[name];
  }
});

function fakeCtx() {
  const destination = new FakeNode();
  return {
    destination,
    currentTime: 0,
    sampleRate: 48_000,
    createMediaStreamDestination: () => new FakeNode(),
  };
}

describe("createMasterBus dispose & re-attach", () => {
  test("dispose() unhooks output.initializeAudio so a recreated bus re-attaches after resetGlobalEffects()", () => {
    const ctx = fakeCtx();
    currentOutput = new FakeOutput(ctx.destination);
    currentOutput.initializeAudio();

    const bus1 = createMasterBus(ctx as unknown as AudioContext);
    bus1.attachSuperdough();
    expect(bus1.attachCount()).toBe(1);
    expect(currentOutput.__oakHooked).toBe(true);
    expect(currentOutput.destinationGain?.out.has(bus1.input as unknown as FakeNode)).toBe(true);

    // Disposing bus1 restores the original initializeAudio and clears __oakHooked.
    bus1.dispose();
    expect(currentOutput.__oakHooked).toBeUndefined();
    expect(currentOutput.initializeAudio).toBe(FakeOutput.prototype.initializeAudio);

    // Recreate bus2 and attach: after a panic (initializeAudio recreates destinationGain), bus2 gets the new gain.
    const bus2 = createMasterBus(ctx as unknown as AudioContext);
    bus2.attachSuperdough();
    expect(bus2.attachCount()).toBe(1);
    expect(currentOutput.__oakHooked).toBe(true);

    // Simulate resetGlobalEffects() rebuilding destinationGain -> ctx.destination.
    currentOutput.initializeAudio();
    expect(bus2.attachCount()).toBe(2);
    expect(bus1.attachCount()).toBe(1);
    expect(currentOutput.destinationGain?.out.has(bus2.input as unknown as FakeNode)).toBe(true);
    expect(currentOutput.destinationGain?.out.has(bus1.input as unknown as FakeNode)).toBe(false);
    expect(currentOutput.destinationGain?.out.has(ctx.destination)).toBe(false);

    bus2.dispose();
    expect(currentOutput.__oakHooked).toBeUndefined();
  });

  test("dispose() restores an own-property initializeAudio method as well", () => {
    const ctx = fakeCtx();
    const ownInit = function (this: FakeOutput) {
      this.initCalls++;
      const g = new FakeGain(null, { gain: 1 });
      g.connect(ctx.destination);
      this.destinationGain = g;
    };
    currentOutput = new FakeOutput(ctx.destination);
    currentOutput.initializeAudio = ownInit;
    currentOutput.initializeAudio();

    const bus = createMasterBus(ctx as unknown as AudioContext);
    bus.attachSuperdough();
    expect(currentOutput.initializeAudio).not.toBe(ownInit);
    bus.dispose();
    expect(currentOutput.initializeAudio).toBe(ownInit);
    expect(currentOutput.__oakHooked).toBeUndefined();
  });

  test("monitorInput feeds master volume and analyser directly, bypassing limiter, preAnalyser and record tap", () => {
    const ctx = fakeCtx();
    const bus = createMasterBus(ctx as unknown as AudioContext);
    const reach = (from: FakeNode): Set<FakeNode> => {
      const seen = new Set<FakeNode>();
      const stack = [...from.out];
      while (stack.length > 0) {
        const n = stack.pop() as FakeNode;
        if (seen.has(n)) continue;
        seen.add(n);
        stack.push(...n.out);
      }
      return seen;
    };
    const trim = bus.trim as unknown as FakeNode;
    const analyser = bus.analyser as unknown as FakeNode;
    const tapGain = bus.tapGain as unknown as FakeNode;
    const volume = [...trim.out].find((n) => n !== analyser && n !== tapGain) as FakeGain;
    const monitor = bus.monitorInput as unknown as FakeNode;

    // monitorInput connects directly into master volume and analyser, and reaches destination.
    expect(monitor.out.has(volume)).toBe(true);
    expect(monitor.out.has(analyser)).toBe(true);
    const reached = reach(monitor);
    expect(reached.has(ctx.destination)).toBe(true);
    // Never feeds limiter, preAnalyser, tapGain or tap (never recorded or limited).
    expect(reached.has(bus.limiter as unknown as FakeNode)).toBe(false);
    expect(reached.has(bus.preAnalyser as unknown as FakeNode)).toBe(false);
    expect(reached.has(tapGain)).toBe(false);
    expect(reached.has(bus.tap as unknown as FakeNode)).toBe(false);

    // Master volume controls monitorInput's downstream volume node.
    bus.setVolume(0.4);
    expect(volume.gain.value).toBe(0.4);

    bus.dispose();
    expect(monitor.out.size).toBe(0);
  });
});
