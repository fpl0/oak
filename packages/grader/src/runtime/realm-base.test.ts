// The walkthrough base of the grader realm (spec 2026-11-26-walkthroughs-design §5.4): a request with a prelude runs
// on Oak's realm plus the creator's helper script; a request without one runs on Oak's own realm, as before. In-process
// (no lockdown); app/src/studio/piece-read-prelude.test.ts runs the same through a locked-down Bun worker.
import { beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import * as core from "@strudel/core";
import type { EvalOptions, EvalResult } from "../types.ts";
import { evaluateForGrading } from "./analyze.ts";
import { initRealm, realmBase, restoreRealm, setRealmBase } from "./realm.ts";

setDefaultTimeout(30_000);

// The shape `walkthroughPrelude` (@oak/strudel) gives: the packs (inert here), then the helper with its stubs bound.
const PRELUDE = `samples('/api/walkthroughs/wt.test/files/deps%2Fpack%2Fstrudel.json', '/api/walkthroughs/wt.test/files/');
await (async (midi, audioin) => {
register('acidenv', (x, pat) => pat.lpf(x * 2000).lpq(12));
window.double = (pat) => pat.fast(2);
setGainCurve(x => x ** 2);
setDefault('gain', 1);
getSuperdoughAudioController().output.destinationGain.gain.value = 0.9;
midi('IAC Driver');
audioin();
})(() => silence, () => silence);
`;
const CODE = 'n("0 2").s("sawtooth").acidenv(.5)';
const opts = (o: Partial<EvalOptions> = {}): EvalOptions => ({ mode: "capstone", bars: 1, lint: null, ...o });
const failed = (r: EvalResult): string => (r.ok ? "" : r.error.message);

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

describe("setRealmBase", () => {
  test("a request with the prelude reads the helper's method; the same code without it fails", async () => {
    const inside = await evaluateForGrading(CODE, opts({ prelude: PRELUDE }));
    if (!inside.ok) throw new Error(inside.error.message);
    expect(inside.events.map((e) => e.n)).toEqual([0, 2]);
    expect(inside.events.every((e) => e.controls?.cutoff === 1000)).toBe(true);

    const outside = await evaluateForGrading(CODE, opts());
    expect(outside.ok).toBe(false);
    expect(failed(outside)).toContain("acidenv");
    expect(realmBase()).toBeNull();
  });

  test("a name the helper puts on window is in scope inside, past the shadowing, and gone outside", async () => {
    const inside = await evaluateForGrading('double(n("0 2"))', opts({ prelude: PRELUDE }));
    expect(inside.ok && inside.events.length).toBe(4);
    const outside = await evaluateForGrading('double(n("0 2"))', opts());
    expect(outside.ok).toBe(false);
    expect("double" in globalThis).toBe(false);
    expect("acidenv" in globalThis).toBe(false);
    expect("acidenv" in core.strudelScope).toBe(false);
  });

  test("restoreRealm heals to the base until it is set back to null", async () => {
    await setRealmBase(PRELUDE);
    const proto = core.Pattern.prototype as Record<string, unknown>;
    const acidenv = proto.acidenv;
    expect(typeof acidenv).toBe("function");
    delete proto.acidenv;
    proto.extra = () => null;
    expect(restoreRealm()).toEqual(
      expect.arrayContaining(["Pattern.prototype.acidenv", "Pattern.prototype.extra"]),
    );
    expect(proto.acidenv).toBe(acidenv);
    expect(proto.extra).toBeUndefined();
    await setRealmBase(null);
    expect(proto.acidenv).toBeUndefined();
    restoreRealm();
    expect(proto.acidenv).toBeUndefined();
  });

  test("the prelude is evaluated once per distinct text", async () => {
    const counted = `${PRELUDE}globalThis.oakPreludeRuns = (globalThis.oakPreludeRuns ?? 0) + 1;\n`;
    await setRealmBase(counted);
    await setRealmBase(null);
    await setRealmBase(counted);
    await evaluateForGrading(CODE, opts({ prelude: counted }));
    const runs = (globalThis as Record<string, unknown>).oakPreludeRuns;
    await setRealmBase(null);
    expect(runs).toBe(1);
  });

  test("reserved words as property names and object keys are not taken for missing names (review C1)", async () => {
    const prelude = `const m = new Map([['x', 1]]);
m.delete('x');
Promise.resolve().catch(() => {}).finally(() => {});
const o = { default: 1, new: 2, class: 3 };
window.reserved = (pat) => pat.fast(o.default + o.new);
register('acidenv', (x, pat) => pat.lpf(x * 2000));
setGainCurve(x => x ** 2);
`;
    await setRealmBase(prelude);
    expect(realmBase()).toBe(prelude);
    const r = await evaluateForGrading('reserved(n("0 2")).s("sawtooth").acidenv(.5)', opts({ prelude }));
    expect(r.ok && r.events.length).toBe(6);
    await setRealmBase(null);
    expect("reserved" in globalThis).toBe(false);
  });

  test("a prebake shaped like a creator's: her tempo, a silent `$:` line; step code with labels and a slider", async () => {
    const prelude = `await (async (samples, midi) => {
samples('http://localhost:5432')
setCpm(140 / 4)
register('acidenv', (x, pat) => pat.lpf(x * 2000).lpq(12));
$: s("white").clip(0).gain(0)
})(() => silence, () => silence);
`;
    const code = '$: n("0 2").s("sawtooth").acidenv(slider(0.5))\n_$: s("bd*4")\n$: s("hh*2")';
    const r = await evaluateForGrading(code, opts({ prelude }));
    if (!r.ok) throw new Error(r.error.message);
    // Only the step's own lines: her helper's labelled line is not one of them, and the muted line is silent.
    expect(r.events.map((e) => e.s).sort()).toEqual(["hh", "hh", "sawtooth", "sawtooth"]);
    expect(r.events.filter((e) => e.s === "sawtooth").every((e) => e.controls?.cutoff === 1000)).toBe(true);
    await setRealmBase(null);
  });

  test("a prelude that throws fails the request and leaves Oak's realm", async () => {
    const before = Object.keys(core.strudelScope).sort();
    const r = await evaluateForGrading(
      CODE,
      opts({ prelude: "register('halfway', (pat) => pat); window.leak = 1; throw new Error('boom')" }),
    );
    expect(failed(r)).toContain("boom");
    expect(Object.keys(core.strudelScope).sort()).toEqual(before);
    expect("leak" in globalThis).toBe(false);
    expect((core.Pattern.prototype as Record<string, unknown>).halfway).toBeUndefined();
    expect(realmBase()).toBeNull();
  });
});
