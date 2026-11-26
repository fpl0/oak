// The walkthrough scope (walkthrough-scope.ts, spec §5.4): a fixture helper that registers a method, sets a gain curve
// and a default, puts a name on `window` and calls stubbed `midi`/`audioin`, with a one-sound sample map behind a
// stubbed fetch. Inside, all of it applies; after leaving, the page's state is exactly what it was. No audio, no
// network.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import * as core from "@strudel/core";
import * as mini from "@strudel/mini";
import * as tonal from "@strudel/tonal";
import { transpiler } from "@strudel/transpiler";
import * as webaudio from "@strudel/webaudio";
import { assertLocal, mapSamplePaths } from "./pack.ts";
import {
  enterWalkthroughScope,
  helperStubName,
  noteWalkthroughTempo,
  scopeFingerprint,
  setWalkthroughTempo,
  storedSamplePath,
  type WalkthroughScopeSpec,
  walkthroughCps,
  walkthroughFileUrl,
  walkthroughPrelude,
} from "./walkthrough-scope.ts";

const ROOT = "/api/walkthroughs/wt.test/files/";
const MAP_URL = `${ROOT}deps%2Fpack%2Fstrudel.json`;
const HELPER = `
register('acidenv', (x, pat) => pat.lpf(x * 2000).lpq(12));
setGainCurve(x => x ** 2);
setDefault('gain', 1);
window.foo = 1;
midi('IAC Driver');
audioin();
`;
const SPEC: WalkthroughScopeSpec = {
  publicRoot: ROOT,
  sampleMaps: [{ json: "deps/pack/strudel.json", base: "deps/pack/" }],
  helperSource: HELPER,
  helperStubs: ["midi", "audioin"],
};

const soundMap = webaudio.soundMap as { get(): Record<string, { data?: { samples?: unknown } }> };
const realFetch = globalThis.fetch;

beforeAll(async () => {
  await core.evalScope(core, mini, tonal, webaudio);
  webaudio.registerSynthSounds();
  globalThis.fetch = (async (url: string) => {
    if (String(url) === MAP_URL)
      return new Response(
        JSON.stringify({
          _base: "https://github.example/pack/",
          wtkick: ["kick/0 a.wav"],
          sawtooth: ["saw.wav"],
        }),
      );
    return new Response("not here", { status: 404 });
  }) as unknown as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

const evaluate = (code: string) => core.evaluate(code, transpiler) as Promise<{ pattern: unknown }>;

describe("enterWalkthroughScope", () => {
  test("inside, the helper's method, curve, default, window name and sounds apply; leaving restores all of it", async () => {
    const before = scopeFingerprint();
    const oakSaw = soundMap.get().sawtooth;
    await expect(evaluate('s("x").acidenv(0.5)')).rejects.toThrow();

    const leave = await enterWalkthroughScope(SPEC);
    expect(scopeFingerprint()).not.toBe(before);
    const { pattern } = await evaluate('s("x").acidenv(0.5)');
    expect(core.isPattern(pattern)).toBe(true);
    expect(webaudio.applyGainCurve(0.5)).toBe(0.25);
    expect(webaudio.getDefaultValue("gain")).toBe(1);
    expect((globalThis as Record<string, unknown>).foo).toBe(1);
    // The video's pack overrides a name Oak has, and its `_base` is neither a sound nor a URL prefix.
    expect(soundMap.get().wtkick?.data?.samples).toEqual([`${ROOT}deps%2Fpack%2Fkick%2F0%20a.wav`]);
    expect(soundMap.get().sawtooth).not.toBe(oakSaw);
    expect(soundMap.get()._base).toBeUndefined();

    leave();
    leave(); // idempotent
    expect(scopeFingerprint()).toBe(before);
    expect(soundMap.get().sawtooth).toBe(oakSaw);
    expect(webaudio.applyGainCurve(0.5)).toBe(0.5);
    expect(webaudio.getDefaultValue("gain")).toBe(0.8);
    expect("foo" in globalThis).toBe(false);
    await expect(evaluate('s("x").acidenv(0.5)')).rejects.toThrow(/acidenv/);
  });

  test("a method the helper redefines comes back as it was; a later change by someone else is left alone", async () => {
    const g = globalThis as Record<string, unknown>;
    g.oakProbeLater = "entry";
    const fast = (core.Pattern.prototype as Record<string, unknown>).fast;
    const before = scopeFingerprint();
    const leave = await enterWalkthroughScope({
      ...SPEC,
      sampleMaps: [],
      helperSource: "register('fast', (x, pat) => pat.slow(x));",
    });
    expect((core.Pattern.prototype as Record<string, unknown>).fast).not.toBe(fast);
    g.oakProbeLater = "changed by the page"; // as the repl re-injects `.p` and `setcps` on every evaluation
    leave();
    expect((core.Pattern.prototype as Record<string, unknown>).fast).toBe(fast);
    expect(g.oakProbeLater).toBe("changed by the page");
    delete g.oakProbeLater;
    expect(scopeFingerprint()).not.toContain("oakProbeLater");
    expect(before).toContain("oakProbeLater");
  });

  test("a helper that fails leaves nothing behind", async () => {
    const before = scopeFingerprint();
    await expect(
      enterWalkthroughScope({
        ...SPEC,
        helperSource: "setGainCurve(x => x ** 3); window.bar = 2; register('half', (pat) => pat); nope();",
      }),
    ).rejects.toThrow(/nope/);
    expect(scopeFingerprint()).toBe(before);
  });

  test("a stub that is not listed is called for real: midi is not in Oak's page scope", async () => {
    const before = scopeFingerprint();
    await expect(enterWalkthroughScope({ ...SPEC, helperStubs: ["audioin"] })).rejects.toThrow(/midi/);
    expect(scopeFingerprint()).toBe(before);
  });

  test("entering a second scope leaves the first", async () => {
    const before = scopeFingerprint();
    const first = await enterWalkthroughScope(SPEC);
    const second = await enterWalkthroughScope({ ...SPEC, sampleMaps: [], helperSource: "window.baz = 3;" });
    expect("foo" in globalThis).toBe(false);
    expect(webaudio.applyGainCurve(0.5)).toBe(0.5);
    expect((globalThis as Record<string, unknown>).baz).toBe(3);
    second();
    first();
    expect(scopeFingerprint()).toBe(before);
  });

  test("overlapping entries run one after the other, and Oak's own .o() is back after both leave (review I1)", async () => {
    const proto = core.Pattern.prototype as Record<string, unknown>;
    const oakO = proto.o;
    expect(typeof oakO).toBe("function");
    const before = scopeFingerprint();
    // The first entry's sample map answers slowly, so the second entry starts while the first is still loading.
    const fastFetch = globalThis.fetch;
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    globalThis.fetch = (async (url: string) => {
      await held;
      return fastFetch(url);
    }) as unknown as typeof fetch;
    const redefineO = (tag: string) =>
      `register('o', (x, pat) => pat.orbit(x).gain(0.5)); setGainCurve(x => x ** 2); window.${tag} = 1;`;
    try {
      const a = enterWalkthroughScope({ ...SPEC, helperSource: redefineO("fromA") });
      const b = enterWalkthroughScope({ ...SPEC, helperSource: redefineO("fromB") });
      await new Promise((resolve) => setTimeout(resolve, 10));
      release();
      const [leaveA, leaveB] = await Promise.all([a, b]);
      // B entered after A was fully in, and left A first: only B's names are present.
      expect("fromA" in globalThis).toBe(false);
      expect((globalThis as Record<string, unknown>).fromB).toBe(1);
      expect(proto.o).not.toBe(oakO);
      leaveB();
      leaveA();
    } finally {
      globalThis.fetch = fastFetch;
    }
    expect(proto.o).toBe(oakO);
    expect(webaudio.applyGainCurve(0.5)).toBe(0.5);
    expect(scopeFingerprint()).toBe(before);
  });

  test("what strudel.cc's REPL gives a prebake: her tempo, a `$:` line, stubs written as calls; leaving restores the tempo", async () => {
    // Oak-written, shaped like a creator's prebake: a top-level tempo, a silent labelled line, a call to her own
    // sample server and a MIDI call, both stubbed as the def writes them (`helper.stubs[].call`).
    const helper = `samples('http://localhost:5432')
setCpm(140 / 4)
register('wtlevel', (x, pat) => pat.gain(x))
midi('IAC Driver')
$: s("white").clip(0).gain(0)
`;
    let cps = 0.5;
    setWalkthroughTempo({ get: () => cps, set: (v) => (cps = v) });
    const proto = core.Pattern.prototype as Record<string, unknown>;
    try {
      for (const pBefore of [
        undefined,
        function replP(this: unknown) {
          return this;
        },
      ]) {
        if (pBefore) proto.p = pBefore;
        else delete proto.p;
        const before = scopeFingerprint();
        const leave = await enterWalkthroughScope({
          ...SPEC,
          sampleMaps: [],
          helperSource: helper,
          helperStubs: ["samples('http://localhost:5432')", "midi(...)"],
        });
        expect(cps).toBeCloseTo(140 / 4 / 60, 12);
        expect(walkthroughCps()).toBeCloseTo(140 / 4 / 60, 12);
        // Her `.p('$')` was a stand-in while the helper ran; the page's own `.p` (or none) is back.
        expect(proto.p).toBe(pBefore);
        // A slider is its initial value inside the scope.
        const { pattern } = await evaluate('n("0 2").s("sawtooth").wtlevel(slider(0.25, 0, 1))');
        const values = (pattern as { queryArc(a: number, b: number): { value: { gain: number } }[] })
          .queryArc(0, 1)
          .map((h) => h.value.gain);
        expect(values).toEqual([0.25, 0.25]);

        cps = 0.9; // the step's own setcpm, after the helper's
        leave();
        expect(cps).toBe(0.5);
        expect(walkthroughCps()).toBeNull();
        expect("sliderWithID" in globalThis).toBe(false);
        expect(proto.p).toBe(pBefore);
        expect(scopeFingerprint()).toBe(before);
      }
    } finally {
      setWalkthroughTempo(null);
      delete proto.p;
    }
  });

  test("the scope's tempo is the last one set: her helper's, then a run's; nothing outside a scope", async () => {
    noteWalkthroughTempo(0.75); // no scope: ignored
    expect(walkthroughCps()).toBeNull();
    const leave = await enterWalkthroughScope({ ...SPEC, sampleMaps: [], helperSource: "setCpm(140 / 4)" });
    expect(walkthroughCps()).toBeCloseTo(140 / 4 / 60, 12);
    noteWalkthroughTempo(0.5); // a step's own setcpm(120/4)
    expect(walkthroughCps()).toBe(0.5);
    noteWalkthroughTempo(Number.NaN);
    expect(walkthroughCps()).toBe(0.5);
    leave();
    expect(walkthroughCps()).toBeNull();
  });

  test("a helper that fails after setCpm puts the tempo back (review M3)", async () => {
    let cps = 0.5;
    setWalkthroughTempo({ get: () => cps, set: (v) => (cps = v) });
    try {
      await expect(
        enterWalkthroughScope({ ...SPEC, sampleMaps: [], helperSource: "setCpm(140 / 4); nope();" }),
      ).rejects.toThrow(/nope/);
      expect(cps).toBe(0.5);
      expect(walkthroughCps()).toBeNull();
    } finally {
      setWalkthroughTempo(null);
    }
  });

  test("a stub is named by the call the def writes", () => {
    expect(helperStubName("midi(...)")).toBe("midi");
    expect(helperStubName("samples('http://localhost:5432')")).toBe("samples");
    expect(helperStubName("audioin")).toBe("audioin");
    expect(() => helperStubName("(x) => x")).toThrow(/name it binds/);
    expect(walkthroughPrelude({ ...SPEC, helperStubs: ["midi(...)", "midi('x')"] })).toContain(
      "await (async (midi) => {",
    );
  });

  test("remote URLs are refused: a sample map on another host, and the helper's own samples()", async () => {
    const before = scopeFingerprint();
    await expect(
      enterWalkthroughScope({ ...SPEC, publicRoot: "https://evil.example/files/", helperSource: null }),
    ).rejects.toThrow(/refusing remote/);
    await expect(
      enterWalkthroughScope({ ...SPEC, sampleMaps: [], helperSource: "samples('github:someone/pack');" }),
    ).rejects.toThrow(/refusing remote/);
    expect(scopeFingerprint()).toBe(before);
  });
});

describe("walkthrough URLs", () => {
  test("a file is one encoded segment under the files route, and assertLocal accepts it", () => {
    expect(walkthroughFileUrl(ROOT, "deps/pack/strudel.json")).toBe(MAP_URL);
    expect(() => assertLocal(MAP_URL)).not.toThrow();
  });

  test("a sample path is the one walkthrough:fetch stored: under the map's folder, decoded once, no query", () => {
    expect(storedSamplePath("deps/pack/", "bd/a%20b.wav?raw=1")).toBe("deps/pack/bd/a b.wav");
    expect(storedSamplePath("deps/pack", "https://raw.example/u/r/main/x.wav")).toBe(
      "deps/pack/u/r/main/x.wav",
    );
  });

  test("mapSamplePaths rewrites every form of a sample map and drops entry _bases", () => {
    const out = mapSamplePaths(
      { a: "x.wav", b: ["y.wav", "z.wav"], c: { c4: "p.wav", d4: ["q.wav"], _base: "https://e/" } },
      (p) => `<${p}>`,
    );
    expect(out).toEqual({ a: "<x.wav>", b: ["<y.wav>", "<z.wav>"], c: { c4: "<p.wav>", d4: ["<q.wav>"] } });
  });

  test("the grader prelude names the packs and binds the helper's stubs to no-ops", () => {
    const prelude = walkthroughPrelude(SPEC);
    expect(prelude).toContain(`samples('${MAP_URL}', '${ROOT}');`);
    expect(prelude).toContain("await (async (midi, audioin) => {");
    expect(prelude).toContain("})(() => silence, () => silence);");
    expect(walkthroughPrelude({ ...SPEC, helperSource: null, sampleMaps: [] })).toBe("\n");
  });
});
