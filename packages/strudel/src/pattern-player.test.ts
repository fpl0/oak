import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import * as core from "@strudel/core";
import * as mini from "@strudel/mini";
import * as tonal from "@strudel/tonal";
import { createCoordinator } from "./coordinator.ts";
import { EvalMutex } from "./mutex.ts";
import { createPatternPlayer } from "./pattern-player.ts";
import type { Runtime } from "./runtime.ts";
import { createTransport } from "./transport.ts";

beforeAll(async () => {
  if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
  await core.evalScope(core, mini, tonal);
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

function fakeRuntime() {
  const preloaded: { from: number; to: number; notes: unknown[] }[] = [];
  let warmAheadCancelled = 0;
  let warmAheadCalls = 0;
  const ctx = { currentTime: 0, sampleRate: 48_000 } as AudioContext;
  const transport = createTransport(ctx);
  const rt = {
    ctx,
    mutex: new EvalMutex(),
    toolbox: [],
    vocabulary: { functions: new Set<string>(), methods: new Set<string>(), sounds: new Set<string>() },
    lint: () => ({ ok: true, diagnostics: [], used: [], locked: [], lockedTools: [] }),
    prebake: async () => undefined,
    unlock: async () => true,
    unlocked: () => true,
    coordinator: createCoordinator(),
    transport,
    master: {} as Runtime["master"],
    scope: { track: () => null, setPanels: () => {} } as unknown as Runtime["scope"],
    budget: {} as Runtime["budget"],
    editors: new Map(),
    preload: async () => ({ warmed: 0, synths: 0, missing: [], ms: 0 }),
    preloadPattern: async (pattern: Strudel.Pattern, from: number, to: number) => {
      const haps = pattern.queryArc(from, to).filter((h) => h.hasOnset());
      preloaded.push({
        from,
        to,
        notes: haps.map(
          (h) => (h.value as { s?: unknown; note?: unknown }).s ?? (h.value as { note?: unknown }).note,
        ),
      });
      return { warmed: haps.length, synths: 0, missing: [], ms: 0 };
    },
    warmAhead: () => {
      warmAheadCalls++;
      return {
        done: Promise.resolve({ warmed: 0, synths: 0, missing: [], ms: 0 }),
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
  } as unknown as Runtime;
  return {
    rt,
    preloaded,
    warmAheadCalls: () => warmAheadCalls,
    warmAheadCancelled: () => warmAheadCancelled,
  };
}

describe("PatternPlayer load defaults, loop preloading, meter and stop warmAhead", () => {
  test("defaultCps is used when code sets no tempo, while code's own setcpm wins; explicit cps still overrides", async () => {
    const { rt } = fakeRuntime();
    const player = createPatternPlayer(rt);
    try {
      // No setcpm in code -> defaultCps applies.
      const r1 = await player.load('s("bd")', { bars: 2, defaultCps: 0.4 });
      expect(r1.ok).toBe(true);
      expect(r1.cps).toBeCloseTo(0.4, 9);

      // Code sets its own tempo (150 bpm in 4/4 = 0.625 cps) -> beats defaultCps.
      const r2 = await player.load('setcpm(150/4)\ns("bd")', { bars: 2, defaultCps: 0.4 });
      expect(r2.ok).toBe(true);
      expect(r2.cps).toBeCloseTo(150 / 240, 9);

      // Explicit cps (backward-compatible) still overrides code's setcpm.
      const r3 = await player.load('setcpm(150/4)\ns("bd")', { bars: 2, cps: 0.5 });
      expect(r3.ok).toBe(true);
      expect(r3.cps).toBeCloseTo(0.5, 9);
    } finally {
      player.dispose();
    }
  });

  test("loop option in load() applies .ribbon() BEFORE preloadPattern runs so late sections warm their own sounds", async () => {
    const { rt, preloaded } = fakeRuntime();
    const player = createPatternPlayer(rt);
    try {
      // Bars 0..23 play bd, bars 24..31 play rim.
      const code = 'arrange([24, s("bd")], [8, s("rim")])';
      const out = await player.load(code, {
        bars: 32,
        cps: 0.5,
        loop: { fromBar: 24, bars: 4 },
      });
      expect(out.ok).toBe(true);
      expect(preloaded).toHaveLength(1);
      expect(preloaded[0]?.from).toBe(0);
      expect(preloaded[0]?.to).toBe(4);
      // Every preloaded hit came from the looped late section (rim), not bar 0 (bd).
      expect(preloaded[0]?.notes).toEqual(["rim", "rim", "rim", "rim"]);
    } finally {
      player.dispose();
    }
  });

  test("stop() cancels background warmAhead for long pieces", async () => {
    const { rt, warmAheadCalls, warmAheadCancelled } = fakeRuntime();
    const player = createPatternPlayer(rt);
    try {
      const out = await player.load('s("bd")', { bars: 32, cps: 0.5 });
      expect(out.ok).toBe(true);
      expect(warmAheadCalls()).toBe(1);
      expect(warmAheadCancelled()).toBe(0);
      player.stop();
      expect(warmAheadCancelled()).toBe(1);
    } finally {
      player.dispose();
    }
  });

  test("passes meter into bandCodeFor so Band {{bpm}} resolves accurately in 3/4", async () => {
    const { rt } = fakeRuntime();
    const lintedBandCodes: string[] = [];
    rt.lint = (code, ctx) => {
      if (ctx.profile === "band") lintedBandCodes.push(code);
      return { ok: true, diagnostics: [], used: [], locked: [], lockedTools: [] };
    };
    const player = createPatternPlayer(rt);
    try {
      const out = await player.load('setcpm(90/3)\ns("bd")', {
        bars: 2,
        defaultCps: 0.5,
        lint: { profile: "graded", unlocked: new Set(), allowPreview: true, meter: "3/4", key: null },
        band: {
          band: "band.test",
          flavour: "flavour.pop",
          code: 'setcpm({{bpm}}/3)\ndrums: s("hh")',
          followsLearnerKey: false,
          tracks: ["drums"],
        },
      });
      expect(out.ok).toBe(true);
      // With 3/4 meter forwarded, setcpm(90/3) resolves {{bpm}} to 90 (not 120 from default 4/4).
      expect(lintedBandCodes[0]).toContain("setcpm(90/3)");
    } finally {
      player.dispose();
    }
  });
});

test("a disposed preview releases the shared evaluation queue even if decoding never settles", async () => {
  const { rt } = fakeRuntime();
  const player = createPatternPlayer(rt);
  let entered!: () => void;
  const waiting = new Promise<void>((resolve) => {
    entered = resolve;
  });
  rt.preloadPattern = () => {
    entered();
    return new Promise(() => {});
  };
  const loading = player.load('note("a4").s("piano")', { bars: 1 });
  await waiting;
  player.dispose();
  const next = rt.mutex.run(async () => "ready");
  expect((await loading).ok).toBe(false);
  expect(await next).toBe("ready");
});

test("reloading a clip without a written tempo applies the practice rate once", async () => {
  const { rt } = fakeRuntime();
  const player = createPatternPlayer(rt);
  player.setRate(0.5);
  for (let i = 0; i < 3; i++) {
    const clip = await player.load('s("bd")', { bars: 1 });
    expect(clip.cps).toBeCloseTo(0.25, 9);
  }
  player.dispose();
});
