// `readPiece` inside a walkthrough (spec 2026-11-26-walkthroughs-design §5.4): the worker reads step code that uses the
// creator's helpers when the read carries the walkthrough's prelude, and a read without one runs on Oak's own realm
// again. The grader client is a real Bun worker with the realm locked down, as the browser's is (bun cannot load the
// app's Vite `?worker` import).
import { afterAll, describe, expect, mock, setDefaultTimeout, test } from "bun:test";
import type { GraderHost } from "@oak/grader";
import { createBunGraderHost } from "@oak/grader/host/bun";
import { walkthroughPrelude } from "../../../packages/strudel/src/walkthrough-scope.ts";

setDefaultTimeout(60_000);

const host: GraderHost = createBunGraderHost({ backend: "bun-worker", toolbox: [], spare: false });
mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  graderHost: async () => host,
  analyzeCode: async () => null,
  gradeInBrowser: async () => null,
  lintInBrowser: async () => null,
  disposeGraderHost: async () => {},
}));
const { readPiece } = await import("./piece-read.ts");
afterAll(() => host.dispose());

const PRELUDE = walkthroughPrelude({
  publicRoot: "/api/walkthroughs/wt.test/files/",
  sampleMaps: [{ json: "deps/pack/strudel.json", base: "deps/pack/" }],
  helperSource: [
    "register('acidenv', (x, pat) => pat.lpf(x * 2000).lpq(12));",
    "setGainCurve(x => x ** 2);",
    "setDefault('gain', 1);",
    "window.foo = 1;",
    "midi('IAC Driver');",
    "audioin();",
  ].join("\n"),
  helperStubs: ["midi", "audioin"],
});
const CODE = 'n("0 2").s("sawtooth").acidenv(.5)';
const READ = { meter: "4/4", key: null, bars: 1 } as const;

describe("readPiece with a walkthrough's prelude", () => {
  test("reads the helper's method in the worker; without the prelude the same code is an error again", async () => {
    const inside = await readPiece(CODE, { ...READ, prelude: PRELUDE });
    expect(inside).not.toBeNull();
    // Two notes, each through her filter envelope (`n` without a scale has no pitch to read).
    expect(inside?.view.n.all.map((e) => e.controls?.cutoff)).toEqual([1000, 1000]);

    expect(await readPiece(CODE, READ)).toBeNull();
    const plain = await host.analyze(CODE, { mode: "capstone", bars: 1, lint: null });
    expect(plain.ok).toBe(false);
    expect(plain.ok ? "" : plain.error.message).toContain("acidenv");

    // And back inside: the base comes back for the next read that carries the prelude.
    expect((await readPiece(CODE, { ...READ, prelude: PRELUDE }))?.view.n.all.length).toBe(2);
  });
});
