import { describe, expect, test } from "bun:test";
import type { SketchVersion } from "@oak/api";
import { bands } from "../../../content/bands/index.ts";
import { capstones } from "../../../content/capstones.ts";
import { TEST_SONG, testTake } from "../song/test-song.ts";
import { BSIDE_NOTE, studioLength } from "../studio/draft.ts";
import { bandReached } from "../studio/model.ts";
import { previewOfSketch, previewRange } from "./sketch-preview.ts";

const version: SketchVersion = {
  sketchId: "sk_7",
  version: 3,
  code: 'hummingbird: arrange([16, note("e4 d4 c4")], [16, note("c4 d4 e4")]).s("piano")',
  bpm: 90,
  meter: "3/4",
  key: { tonic: "G", mode: "major" },
  band: null,
  analysis: null,
  note: null,
  tutorAssisted: false,
  flags: { lockedTools: [], previewTools: [] },
  createdAt: "2026-11-18T18:00:00.000Z",
};
describe("a saved sketch on Today or in the recap", () => {
  test.each([
    ["3/4", 90, 15],
    ["6/8", 72, 18],
    ["5/4", 90, 9],
    ["7/8", 140, 10],
    ["9/8", 90, 15],
    ["9/8i", 144, 8],
  ] as const)("%s at %i: the recap ends on the last complete bar within 30 seconds", (meter, bpm, bars) => {
    const v = { ...version, meter, bpm };
    expect(previewOfSketch(v, { recap: false })).toMatchObject({ kind: "ready", bars: 32 });
    expect(previewOfSketch(v, { recap: true })).toMatchObject({
      kind: "ready",
      fromBar: 0,
      bars,
      draft: {
        code: v.code,
        lessonCtx: { meter, defaultBpm: bpm, key: v.key, loopBars: 32 },
        lint: { profile: "studio", meter, key: v.key },
      },
    });
  });
  test("a recap can fit a pickup plus 13 bars at 108 BPM, without erasing any rests from an ordinary loop", () => {
    const v: SketchVersion = {
      ...version,
      meter: "4/4",
      bpm: 108,
      code: 'note("<[~ ~ ~ c4] e4>")',
      analysis: { bars: 17, pickup: { units: [1, 1] } } as NonNullable<SketchVersion["analysis"]>,
    };
    expect(previewOfSketch(v, { recap: true })).toMatchObject({
      bars: 14,
      draft: { lessonCtx: { pickupStart: 0.75 } },
    });
    expect(previewRange(0, 14, 17, true)).toBe("Pickup + bars 1–13");
    expect(previewRange(0, 17, 17, true)).toBe("pickup + 16 bars");
    expect(previewOfSketch({ ...v, analysis: null }, { recap: true, studioBars: 17 })).toMatchObject({
      bars: 13,
    });
  });

  test("a Studio loop retains its chosen length and a single song bar has one number", () => {
    const loop = { ...version, code: 'mel: note("e4 d4 c4").s("piano")' };
    const take = (n: number, bars: number, note: string | null = null) => ({
      ...loop,
      version: n,
      note,
      analysis: { bars } as NonNullable<SketchVersion["analysis"]>,
    });
    const versions = [take(1, 8), take(2, 12, BSIDE_NOTE), take(3, 2)];
    expect(studioLength([take(1, 8), take(2, 2)], null)).toBe(8);
    expect(studioLength(versions, null)).toBe(12);
    expect(studioLength(versions, 16)).toBe(16);
    expect(studioLength([], null, 6)).toBe(6);
    expect(previewOfSketch(loop, { recap: false, studioBars: 16 })).toMatchObject({ bars: 16 });
    expect(previewRange(12, 1, 37)).toBe("Bar 13");
    expect(previewRange(0, 1, 1)).toBe("1 bar");
    expect(previewRange(4, 8, 37)).toBe("Bars 5–12");
  });
  test("a written tempo wins and a shorter form plays only once", () => {
    const v = {
      ...version,
      meter: "6/8" as const,
      code: 'setcpm(72/2)\n\nmel: arrange([2,n("0 2")],[2,n("4 0")]).scale("G4:major").s("piano")',
    };
    expect(previewOfSketch(v, { recap: true })).toMatchObject({
      kind: "ready",
      bars: 4,
      draft: { lessonCtx: { defaultBpm: 72 } },
    });
    expect(
      previewOfSketch({ ...version, flags: { ...version.flags, reviewBeforeRun: true } }, { recap: true }),
    ).toEqual({ kind: "review" });
  });
  test("Jazz gains its later voicings, a muted bass stays out and C0 leaves the learner's drums alone", () => {
    const v = {
      ...version,
      meter: "4/4" as const,
      band: { bandId: "band.axis-4bar" as const, flavour: "flavour.jazz-soul" as const, mutes: ["bass"] },
    };
    const projected = (advanced: boolean, c0 = false) => {
      const result = previewOfSketch(v, {
        recap: false,
        band: {
          bands,
          capstone: c0 ? (capstones.find((c) => c.id === "C0") ?? null) : null,
          reached: bandReached({ lessons: advanced ? [{ lessonId: "U03.L01", status: "in_progress" }] : [] }),
        },
      });
      if (result.kind !== "ready") throw new Error(result.kind);
      return result.draft.band;
    };
    expect(projected(true)?.code).not.toEqual(projected(false)?.code);
    expect(projected(true)?.code).toContain("G4:major");
    expect(projected(true)?.tracks).not.toContain("bass");
    expect(projected(true, true)?.tracks).toEqual(["chords"]);
  });
  test("a chorus starts on the chorus, with the original backing takes and flavour", () => {
    const v: SketchVersion = {
      ...version,
      meter: "4/4",
      code: 'drums: s("bd ~ sd ~")',
      band: {
        bandId: "band.unit-song",
        flavour: "flavour.pop",
        mutes: [],
        song: { unitId: "U01", takeIds: [1] },
      },
    };
    const step = TEST_SONG.plan[1];
    if (step?.kind !== "take") throw new Error("Missing chorus");
    const a = testTake(1, "U01.L01", 'kick: s("bd*4")', ["kick@verse"]);
    const later = testTake(2, "U01.L01", 'kick: s("bd*8")', ["kick@verse"]);
    const song = { def: TEST_SONG, step, takes: [a, later] };
    const result = previewOfSketch(v, { recap: false, song });
    if (result.kind !== "ready") throw new Error(result.kind);
    expect(result).toMatchObject({
      fromBar: 13,
      bars: 16,
      draft: {
        lessonCtx: { loopBars: 29 },
        band: { song: { flavour: "flavour.pop", bpm: 90, live: { sections: ["chorus1", "chorus2"] } } },
      },
    });
    expect(result.draft.band?.song?.sources.map((s) => s.sourceId)).toEqual(["1"]);
    expect(previewOfSketch(v, { recap: true, song })).toMatchObject({ bars: 11, fromBar: 13 });
    expect(previewOfSketch(v, { recap: true, song: { ...song, takes: [later] } })).toEqual({
      kind: "missing",
    });
    expect(
      previewOfSketch(v, { recap: true, song: { ...song, takes: [{ ...a, reviewBeforeRun: true }] } }),
    ).toEqual({ kind: "review" });
  });
});
