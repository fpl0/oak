import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import * as core from "@strudel/core";
import * as mini from "@strudel/mini";
import * as tonal from "@strudel/tonal";
import { createCoordinator } from "./coordinator.ts";
import { LiveBudget } from "./lru.ts";
import { EvalMutex } from "./mutex.ts";
import type { Runtime } from "./runtime.ts";
import { createTransport } from "./transport.ts";

// Stub StrudelMirror with a real core.repl + minimal CM6 EditorView-compatible view so we can unit-test
// editor.ts lifecycle, cpsScale, error tempo restoration, and warmAhead cancellation cleanly.
const { EditorState } = await import("@codemirror/state");
const { EditorView } = await import("@codemirror/view");

class FakeMirror {
  editor: InstanceType<typeof EditorView>;
  repl: ReturnType<typeof core.repl>;
  drawer = { visibleHaps: [], stop: () => {} };
  constructor(opts: Record<string, unknown>) {
    this.editor = new EditorView({
      state: EditorState.create({ doc: String(opts.initialCode ?? "") }),
      parent: opts.root as HTMLElement,
    });
    const inner = core.repl({
      defaultOutput: opts.defaultOutput,
      getTime: opts.getTime,
      transpiler: opts.transpiler,
      editPattern: opts.editPattern,
      beforeEval: opts.beforeEval,
      beforeStart: opts.beforeStart,
      onEvalError: opts.onEvalError,
      onToggle: opts.onToggle,
      setInterval: () => 1,
      clearInterval: () => {},
      id: opts.id,
    });
    // Override scheduler.start/stop so tests never spin real timers while still invoking onToggle synchronously.
    let started = false;
    const onToggle = opts.onToggle as ((s: boolean) => void) | undefined;
    const beforeStart = opts.beforeStart as (() => Promise<void>) | undefined;
    const sched = inner.scheduler as Record<string, unknown>;
    Object.defineProperty(sched, "started", { get: () => started, configurable: true });
    sched.now = () => 0;
    sched.start = async () => {
      if (started) return;
      if (beforeStart) await beforeStart();
      started = true;
      onToggle?.(true);
    };
    sched.stop = () => {
      if (!started) return;
      started = false;
      onToggle?.(false);
    };
    this.repl = {
      ...inner,
      start: () => (sched.start as () => Promise<void>)(),
    };
  }
  async evaluate(autostart = true) {
    await this.repl.evaluate(this.editor.state.doc.toString(), autostart);
  }
  clear() {}
  flash() {}
  highlight() {}
}

mock.module("@strudel/codemirror", () => ({
  StrudelMirror: FakeMirror,
}));

const realDraw = await import("@strudel/draw");
mock.module("@strudel/draw", () => ({
  ...realDraw,
  cleanupDraw: () => {},
}));

const { createEditor } = await import("./editor.ts");

beforeAll(async () => {
  if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
  await core.evalScope(core, mini, tonal);
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

function makeRuntime() {
  const ctx = { currentTime: 0, sampleRate: 48_000 } as AudioContext;
  const transport = createTransport(ctx);
  let warmGate: ReturnType<typeof Promise.withResolvers<void>> | null = null;
  let warmAheadStarted = 0;
  let warmAheadCancelled = 0;
  let transportRefreshes = 0;
  const origRefresh = transport.refresh.bind(transport);
  transport.refresh = () => {
    transportRefreshes++;
    origRefresh();
  };
  const rt: Runtime = {
    ctx,
    mutex: new EvalMutex(),
    toolbox: [],
    vocabulary: { byCallee: new Map(), top: [] } as unknown as Runtime["vocabulary"],
    lint: () => ({ ok: true, diagnostics: [], used: [], locked: [], lockedTools: [] }),
    prebake: async () => undefined,
    unlock: async () => true,
    unlocked: () => true,
    coordinator: createCoordinator(),
    transport,
    master: {} as Runtime["master"],
    scope: { track: () => null, setPanels: () => {} } as unknown as Runtime["scope"],
    budget: new LiveBudget(6),
    editors: new Map(),
    preload: async () => ({ warmed: 0, synths: 0, missing: [], ms: 0 }),
    preloadPattern: async () => {
      if (warmGate) await warmGate.promise;
      return { warmed: 1, synths: 0, missing: [], ms: 0 };
    },
    warmAhead: () => {
      warmAheadStarted++;
      return {
        done: Promise.resolve({ warmed: 0, synths: 0, missing: [], ms: 0, cycles: 0, cancelled: false }),
        cancel: () => {
          warmAheadCancelled++;
        },
      };
    },
    preloadValues: async () => ({ warmed: 0, synths: 0, missing: [], ms: 0 }),
    noteTrigger: () => {},
    emitLog: () => {},
    disposed: () => false,
    calm: () => false,
    beforeFirstMirror: () => {},
    afterMirror: () => {},
  };
  return {
    rt,
    setWarmGate: (g: ReturnType<typeof Promise.withResolvers<void>> | null) => {
      warmGate = g;
    },
    counts: () => ({ warmAheadStarted, warmAheadCancelled, transportRefreshes }),
  };
}

describe("editor.ts fixes", () => {
  test("teardown notifies onToggle(false) when disposing a playing editor", async () => {
    const { rt } = makeRuntime();
    const root = document.createElement("div");
    document.body.appendChild(root);
    const toggles: boolean[] = [];
    const ed = createEditor(rt, root, {
      id: "oak_td_0_",
      initialCode: 's("bd")',
      lessonCtx: { key: null, meter: "4/4", defaultBpm: 120, loopBars: 4 },
      lint: { profile: "graded", unlocked: new Set(), allowPreview: true, meter: "4/4", key: null },
      onToggle: (on) => toggles.push(on),
    });

    await ed.play();
    expect(ed.playing).toBe(true);
    expect(toggles).toEqual([true]);

    ed.dispose();
    expect(ed.playing).toBe(false);
    expect(ed.disposed).toBe(true);
    expect(toggles).toEqual([true, false]);
    root.remove();
  });

  test("setCpsScale keeps tempo scaled across beforeEval, setcpm, and start while outcome.cps stays unscaled", async () => {
    const { rt } = makeRuntime();
    const root = document.createElement("div");
    document.body.appendChild(root);
    const ed = createEditor(rt, root, {
      id: "oak_scale_0_",
      initialCode: 'setcpm(120/4)\ns("bd")',
      lessonCtx: { key: null, meter: "4/4", defaultBpm: 120, loopBars: 4 },
      lint: { profile: "graded", unlocked: new Set(), allowPreview: true, meter: "4/4", key: null },
    });

    ed.setCpsScale(0.5);
    const out1 = await ed.play();
    expect(out1.ok).toBe(true);
    expect(out1.cps).toBeCloseTo(0.5, 9); // unscaled 120 BPM
    expect(rt.transport.cps()).toBeCloseTo(0.25, 9); // scaled 50%

    // Live-editing to a new setcpm stays scaled without jolting to 100%.
    ed.setCode('setcpm(160/4)\ns("bd")');
    const out2 = await ed.evaluate({ autostart: true });
    expect(out2.ok).toBe(true);
    expect(out2.cps).toBeCloseTo(160 / 240, 9);
    expect(rt.transport.cps()).toBeCloseTo((160 / 240) * 0.5, 9);

    // Changing scale live updates the running scheduler immediately.
    ed.setCpsScale(0.75);
    expect(rt.transport.cps()).toBeCloseTo((160 / 240) * 0.75, 9);

    ed.dispose();
    root.remove();
  });

  test("restores prevCps and refreshes transport when a live edit hits a runtime error while playing", async () => {
    const { rt, counts } = makeRuntime();
    const root = document.createElement("div");
    document.body.appendChild(root);
    const ed = createEditor(rt, root, {
      id: "oak_err_0_",
      initialCode: 'setcpm(160/4)\ns("bd")',
      lessonCtx: { key: null, meter: "4/4", defaultBpm: 90, loopBars: 4 },
      lint: { profile: "graded", unlocked: new Set(), allowPreview: true, meter: "4/4", key: null },
    });

    await ed.play();
    expect(rt.transport.cps()).toBeCloseTo(160 / 240, 9);

    // Introduce a runtime error (beforeEval temporarily sets defaultBpm=90; error must restore 160 BPM).
    const beforeRefreshes = counts().transportRefreshes;
    ed.setCode("notDefinedFn()");
    const failed = await ed.evaluate({ autostart: true });
    expect(failed.ok).toBe(false);
    expect(ed.playing).toBe(true);
    expect(rt.transport.cps()).toBeCloseTo(160 / 240, 9);
    expect(counts().transportRefreshes).toBeGreaterThan(beforeRefreshes);

    ed.dispose();
    root.remove();
  });

  test("stop() cancels warmAhead and prevents a late warm.then() from starting warmAhead after stop", async () => {
    const { rt, setWarmGate, counts } = makeRuntime();
    const root = document.createElement("div");
    document.body.appendChild(root);
    const ed = createEditor(rt, root, {
      id: "oak_warm_0_",
      initialCode: 's("bd")',
      lessonCtx: { key: null, meter: "4/4", defaultBpm: 120, loopBars: 4 },
      lint: { profile: "graded", unlocked: new Set(), allowPreview: true, meter: "4/4", key: null },
    });

    // 1. Stop while preloadPattern is still pending: warm.then() must NOT start warmAhead.
    const gate = Promise.withResolvers<void>();
    setWarmGate(gate);
    const playP = ed.play();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    ed.stop();
    gate.resolve();
    await playP;
    await Promise.resolve();
    expect(counts().warmAheadStarted).toBe(0);

    // 2. Normal play starts warmAhead, and stop() immediately cancels it.
    setWarmGate(null);
    await ed.play();
    await Promise.resolve();
    expect(counts().warmAheadStarted).toBe(1);
    expect(counts().warmAheadCancelled).toBe(0);
    ed.stop();
    expect(counts().warmAheadCancelled).toBe(1);

    ed.dispose();
    root.remove();
  });
});
