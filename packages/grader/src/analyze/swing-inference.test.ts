import { describe, expect, test } from "bun:test";
import type { MeterId } from "@oak/content-kit";
import { METERS } from "@oak/theory";
import { sketchSwing } from "../rubric/wave5-rules.ts";
import { strudel } from "./__support__/fixtures.ts";
import { swingRatio } from "./swing.ts";
import { swingView } from "./wave5-views.ts";
import { feelView } from "./wave7-views.ts";

describe("only a recurring long-short subdivision is swing", () => {
  test("equally spaced attacks across a bar cannot qualify as swing in any meter", async () => {
    const meters = Object.keys(METERS) as MeterId[];
    for (let count = 2; count <= 24; count++) {
      const code = `hats: s("hh*${count}")`;
      const n = await strudel(code, 4);
      for (const meter of meters) {
        expect([
          meter,
          count,
          swingView(n, meter)[0]?.swung ?? null,
          sketchSwing(n.all, { meter, code, params: {} }),
        ]).toEqual([meter, count, null, null]);
        const ratio = feelView(n, { meter })[0]?.swingRatio;
        if (ratio !== null && ratio !== undefined) expect(ratio).toBeCloseTo(1, 6);
      }
    }
  });
  test("four attacks across three beats never earn a hard swing ratio", async () => {
    const n = await strudel('mel: note("c4 d4 e4 g4")', 8);
    expect(swingRatio(n.all, "3/4", 8)).toMatchObject({ cls: "straight", n: 0, p: null });
  });
  test("rests are fine. Incompatible straight subdivisions prevent a swing label", async () => {
    for (const [pattern, want] of [
      ["[hh ~ hh] hh [hh ~ hh] ~", 8],
      ["[hh ~ hh] hh [hh ~ hh] [hh hh]", null],
      ["hh*12", null],
    ] as const) {
      const code = `hats: s("${pattern}")`;
      const n = await strudel(code, 4);
      expect(swingView(n, "4/4")[0]?.swung).toBe(want);
      expect(sketchSwing(n.all, { meter: "4/4", code, params: {} })?.subdivision ?? null).toBe(want);
    }
  });
  test("eighth and sixteenth swing use the meter's own pulse", async () => {
    for (const meter of Object.keys(METERS) as MeterId[]) {
      const m = METERS[meter];
      for (const sub of [8, 16] as const) {
        const slots = m.unitsPerBar * (sub === 8 ? 1 : 2);
        const code = `hats: s("hh*${slots * 2}").swingBy(1/3, ${slots})`;
        const n = await strudel(code, 4);
        const expected = m.tempoUnit === "quarter" ? sub : null;
        expect(swingView(n, meter)[0]?.swung ?? null).toBe(expected);
        expect(sketchSwing(n.all, { code, meter, params: {} })?.subdivision ?? null).toBe(expected);
        if (!expected) expect(feelView(n, { meter })[0]?.swingRatio).toBeNull();
      }
    }
  });
});
