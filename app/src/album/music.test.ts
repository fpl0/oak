import { describe, expect, mock, test } from "bun:test";

mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  graderHost: async () => ({
    analyze: async () => ({
      ok: false,
      error: { kind: "internal", message: "aborted" },
      logs: [],
      lint: null,
      ms: 0,
    }),
  }),
}));

const { coverQueryBars, musicOf } = await import("./music.ts");

describe("coverQueryBars", () => {
  test("uses exact bar count for arranged pieces instead of querying 128 bars", () => {
    const code = `setcpm(100/4)
chords: arrange([8, chord("<C Am F G>")], [8, chord("<F G Em Am>")], [8, chord("<Dm Dm C C>")], [8, chord("<F G C C>")])`;
    expect(coverQueryBars(code, null)).toEqual({ bars: 32, exact: true });
  });

  test("uses saved analysis.bars when present and code has no arrange()", () => {
    const code = 'setcpm(100/4)\ndrums: s("bd sd")';
    expect(coverQueryBars(code, 4)).toEqual({ bars: 4, exact: true });
  });

  test("probes 16 bars for short unarranged loops without slow/long cycles", () => {
    const rc1 = `setcpm(100/4)
kick: s("bd ~ ~ bd ~ ~ bd ~ ~ ~ bd ~ ~ ~ ~ ~")
hats: s("hh*16").velocity(".9 .3 .6 .3").gain(.6)`;
    expect(coverQueryBars(rc1, null)).toEqual({ bars: 16, exact: false });
  });

  test("falls back to full cap when code uses slow() or a cycle longer than 8 bars", () => {
    expect(coverQueryBars('note("<c4 d4 e4 f4>").slow(4)', null)).toEqual({ bars: 128, exact: true });
    expect(coverQueryBars('note("<c4 d4 e4 f4 g4 a4 b4 c5 d5>")', null)).toEqual({ bars: 128, exact: true });
  });
});

describe("musicOf abort handling", () => {
  test("throws AbortError when signal is already aborted so React Query never caches null", async () => {
    const ac = new AbortController();
    ac.abort();
    const version = {
      code: 's("bd sd")',
      meter: "4/4" as const,
      key: null,
      flags: { lockedTools: [], previewTools: [] },
    };
    await expect(musicOf(version, null, ac.signal)).rejects.toMatchObject({ name: "AbortError" });
  });
});
