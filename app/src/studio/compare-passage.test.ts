import { describe, expect, test } from "bun:test";
import type { SketchVersion } from "@oak/api";
import { markerPrompt, NO_NOTES } from "../capstone/final-listen.ts";
import { comparisonAudio } from "../listen/matched.ts";
import {
  earlierScores,
  listeningPassage,
  type StudioScore,
  savedScore,
  scoreStamp,
} from "./compare-passage.ts";

const first: SketchVersion = {
  sketchId: "sk_waltz",
  version: 1,
  code: 'mel: arrange([2, note("e4 d4 c4")], [3, note("c4 d4 e4")]).s("piano")',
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
const now = savedScore({ ...first, code: first.code.replace("e4 d4", "e4 ~") }, 4);

describe("a blind comparison belongs to this music and moment", () => {
  test("tempo, key, arrangement length, Band and pickup edits invalidate the marker", () => {
    const stamp = scoreStamp(now);
    expect(now.bars).toBe(5);
    expect(stamp).not.toContain("piano");
    for (const changed of [
      { ...now, bpm: 96 },
      { ...now, key: null },
      { ...now, bars: 4 },
      { ...now, band: { bandId: "band.waltz-vamp", flavour: "flavour.pop", mutes: [] } },
      { ...now, pickupStart: 2 / 3 },
    ] satisfies StudioScore[]) {
      expect(scoreStamp(changed)).not.toBe(stamp);
    }
  });
  test("only distinct earlier work in this meter is offered, ignoring cut, unreviewed and blank drafts", () => {
    const candidates: SketchVersion[] = [
      first,
      { ...first, version: 2 },
      { ...first, version: 3, code: "setcpm(120/3)" },
      { ...first, version: 4, bpm: 107, flags: { ...first.flags, reviewBeforeRun: true } },
      { ...first, version: 5, bpm: 108, takeState: "cut" },
      { ...first, version: 6, bpm: 109, meter: "4/4" },
      { ...first, version: 7, code: now.code },
      { ...first, version: 8, bpm: 110 },
    ];
    expect(earlierScores(candidates, now, 7).map((v) => v.version)).toEqual([2]);
    expect(earlierScores(candidates, now).map((v) => v.version)).toEqual([8, 2]);
  });
  test("a pickup stays bar zero only when the piece actually has one", () => {
    const notes = { ...NO_NOTES, bar: "0", marked: "stamp" };
    expect(markerPrompt(notes, "stamp", 4, true)).toBeNull();
    expect(markerPrompt(notes, "stamp", 4)).toContain("bar 1");
    const span = { bars: 5, pickupStart: 0.75 };
    expect(listeningPassage(span, span, 0)).toEqual({
      currentFrom: 0,
      earlierFrom: 0,
      bars: 1.25,
      label: "Pickup and bar 1",
    });
    expect(listeningPassage(span, { ...span, pickupStart: 0 }, 0)).toBeNull();
    expect(listeningPassage(span, span, 5)).toBeNull();
  });
  test("a waltz with a lead-in aligns bar 3 to the earlier score without a lead-in at a different tempo", () => {
    const current = { bars: 5, pickupStart: 2 / 3 };
    const earlier = { bars: 3, pickupStart: 0 };
    const clip = listeningPassage(current, earlier, 3);
    if (!clip) throw new Error("Missing clip");
    expect(clip.label).toBe("Bars 2–3");
    expect(clip.bars).toBe(2);
    const data = Float32Array.from({ length: 400 }, (_, i) => i);
    const audio = { left: data, right: data, sampleRate: 30, cps: 1, durationS: 400 / 30 };
    const later = comparisonAudio(audio, clip.currentFrom, clip.bars);
    const before = comparisonAudio({ ...audio, cps: 0.5 }, clip.earlierFrom, clip.bars);
    expect([later.left[0], later.left.at(-1), later.durationS]).toEqual([40, 99, 2]);
    expect([before.left[0], before.left.at(-1), before.durationS]).toEqual([60, 179, 4]);
  });
});
