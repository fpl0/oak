import { describe, expect, test } from "bun:test";
import type { AlbumTrack, LessonDef } from "@oak/api";
import { schemas } from "@oak/content-kit";
import { type EvalOptions, evaluateForGrading, normalize } from "@oak/grader";
import { bpmToCps } from "@oak/theory";
import five from "../../../content/advanced/R2/L01/lesson.ts";
import seven from "../../../content/advanced/R2/L02/lesson.ts";
import six from "../../../content/advanced/R2/L03/lesson.ts";
import { checkSource } from "../../../packages/strudel/src/offline/bounds.ts";
import { renderLength } from "../../../packages/strudel/src/offline/math.ts";
import { validateRequest } from "../../../packages/strudel/src/offline/request.ts";
import { pieceLength } from "../capstone/export.ts";
import { ensureRealm } from "../capstone/test-support.ts";
import { albumTakeSeconds } from "../lib/recording-time.ts";
import {
  bsideTrack,
  performanceBars,
  performanceLabel,
  previewCount,
  previewPosition,
  previousBside,
} from "./b-side.ts";
import { analysisOfNormalized } from "./piece-read.ts";

function passingCode(lesson: LessonDef, step: string) {
  const ex = lesson.steps.find((s) => s.id === step)?.exercise;
  if (!ex || (ex.kind !== "code-make" && ex.kind !== "code-modify")) throw new Error("Missing code");
  const pass = ex.tests.find((t) => t.expect === "pass");
  if (!pass || !("code" in pass.response)) throw new Error("Missing passing test");
  return pass.response.code;
}

describe("R2 to an independent B-side", () => {
  test.each([
    [five, "S6", "5/4", 150, "3+2", [0, 3], 8],
    [seven, "S6", "7/8", 240, "2+2+3", [0, 2, 4], 7],
    [seven, "S5", "9/8i", 240, "2+2+2+3", [0, 2, 4, 6], 9],
    [six, "S6", "6/8", 60, "3+3", [0, 3], 8],
  ] as const)(
    "R2 · original code, pulse, four bars, count-in and one exact export",
    async (lesson, step, meter, bpm, count, accents, seconds) => {
      await ensureRealm();
      const code = passingCode(lesson as LessonDef, step);
      const ev = await evaluateForGrading(code, { mode: "capstone", bars: 16, lint: null, meter });
      if (!ev.ok) throw new Error(ev.error.message);
      const n = normalize(ev, { meter });
      expect(n.cps).toBeCloseTo(bpmToCps(bpm, meter), 7);
      const save = analysisOfNormalized(n, { code, meter, key: null, bars: 8, minimumBars: 4 });
      expect(save).toMatchObject({ bars: 4, bpm, durationSec: seconds });
      const bars = performanceBars(code, save.bars);
      const read = analysisOfNormalized(n, { code, meter, key: null, bars, keepLength: true });
      expect(read).toMatchObject({ bars: 4, bpm, durationSec: seconds });
      expect(schemas.AnalysisSummarySchema.safeParse(read).success).toBe(true);
      if (meter === "7/8") {
        const saved = (countGrouping: number[]) =>
          schemas.AnalysisSummarySchema.safeParse({ ...read, countGrouping });
        expect(saved([3, 2, 2]).success).toBe(true);
        expect(saved([1, 2, 4]).success).toBe(false);
        expect(saved([7]).success).toBe(false);
      }
      const countIn = previewCount(meter, count, n.cps);
      expect(countIn?.events.flatMap((e, i) => ((e.value.gain ?? 0) > 0.5 ? [i] : []))).toEqual([...accents]);
      expect(countIn?.durationSec).toBeCloseTo(seconds / 4, 7);
      expect(previewPosition(-0.02, meter, bars, false).pulse).toBeNull();
      expect(previewPosition(0, meter, bars, false).text).toBe("Bar 1 of 4 · beat 1");
      expect(previewPosition(3, meter, bars, false).text).toBe("Bar 4 of 4 · beat 1");
      expect(previewPosition(4, meter, bars, false).pulse).toBeNull();
      expect(performanceLabel(meter, bars, bpm)).toContain(count);
      expect(performanceLabel(meter, bars, bpm)).not.toContain("9/8i");
      const frame = validateRequest({ code, loopBars: read.bars });
      expect(frame.code).toBe(code);
      const end = checkSource(frame.code, false, true, frame.loopBars);
      expect(end).toBe(4);
      expect(renderLength(end as number, n.cps, 48000).pieceFrames).toBe(seconds * 48000);
      expect(albumTakeSeconds(bars, bpm, meter)).toBeCloseTo(seconds + 1.5, 7);
    },
  );

  test("the count hands off to the player on the pickup, including a partial dotted beat", () => {
    const fourth = previewCount("4/4", "4", 0.5, 0.75);
    expect(fourth?.events.map((e) => e.at)).toEqual([0, 0.5, 1]);
    expect(fourth?.durationSec).toBe(1.5);
    expect(previewPosition(0.75, "4/4", 9, true)).toEqual({ text: "Pickup · beat 4", pulse: 3 });
    expect(previewPosition(1, "4/4", 9, true).text).toBe("Bar 1 of 8 · beat 1");
    const sixth = previewCount("6/8", "3+3", 0.5, 5 / 6);
    expect(sixth?.events).toHaveLength(5);
    expect(sixth?.durationSec).toBeCloseTo(5 / 3);
    expect(performanceLabel("4/4", 9, 108, undefined, 0.75)).toContain(
      "pickup + 8 bars · 108 quarters/min · 18.3 s",
    );
  });

  test("an unchanged groove can run longer than its period, with no added sounds or source rewrites", async () => {
    const code = 'setcpm(240/7)\ns("bd@2 sd@2 bd@3") // one bar repeats';
    const meter = "7/8";
    await ensureRealm();
    const analyze = (s: string, opts: EvalOptions) => {
      expect(opts.meter).toBe(meter);
      return evaluateForGrading(s, opts);
    };
    expect(await pieceLength(code, analyze, meter)).toBe(1);
    const ev = await analyze(code, { mode: "capstone", meter, bars: 8, lint: null });
    if (!ev.ok) throw new Error(ev.error.message);
    const n = normalize(ev, { meter });
    const a = analysisOfNormalized(n, { code, meter, key: null, bars: 8, keepLength: true });
    expect(a).toMatchObject({ bars: 8, durationSec: 14, bpm: 240 });
    expect(n.all).toHaveLength(24);
    expect(checkSource(code, false, true, 8)).toBe(8);
    expect(previewCount(meter, "", n.cps)).toBeNull();
    expect(performanceBars('mel: arrange([2,n("0 1")],[4,n("3 4")])', 8)).toBe(6);
    expect(performanceBars('mel: n("0").scale("<C4:major!4 D4:major!4>")', 2)).toBe(8);
  });

  test("a changed count-in shifts the accents while the tempo and first downbeat stay put", () => {
    for (const [meter, cps, a, b] of [
      ["5/4", 0.5, "3+2", "2+3"],
      ["7/8", 4 / 7, "2+2+3", "3+2+2"],
      ["6/8", 0.5, "3+3", "2+2+2"],
    ] as const) {
      const x = previewCount(meter, a, cps);
      const y = previewCount(meter, b, cps);
      expect(x?.durationSec).toBe(y?.durationSec);
      expect(x?.events.map((e) => e.at)).toEqual(y?.events.map((e) => e.at));
      expect(x?.events.map((e) => e.value.gain)).not.toEqual(y?.events.map((e) => e.value.gain));
    }
    expect(previewPosition(0.9, "6/8", 4, false).pulse).toBe(1);
    expect(previewPosition(0.9, "9/8", 4, false).pulse).toBe(2);
    expect(previewPosition(0.9, "9/8i", 4, false).pulse).toBe(8);
    expect(previewPosition(0, "3/4", 5, true).text).toBe("Pickup · beat 1");
    expect(previewPosition(1, "3/4", 5, true).text).toBe("Bar 1 of 4 · beat 1");
  });

  test("the previous B-side cannot be a song release, shelf piece, capstone or another sketch", () => {
    const track: AlbumTrack = {
      ...bsideTrack("  Seven  ", "free", 2),
      id: "b",
      currentVersion: 1,
      trackNo: 1,
      coverSeed: "",
      createdAt: "",
    };
    expect(track).toMatchObject({ side: "Bside", capstoneId: null, title: "Seven" });
    const other = [
      { ...track, id: "song" },
      { ...track, id: "shelf", shelved: true },
      { ...track, id: "cap", side: "A" as const },
      { ...track, id: "other", sketchId: "stranger" },
    ];
    const songs = new Set(["song"]);
    expect(previousBside(other, songs, "free")).toBeUndefined();
    expect(previousBside([...other, track], songs, "free")).toBe(track);
  });
});
