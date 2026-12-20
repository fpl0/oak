import { expect, test } from "bun:test";
import { type DrillTrialRecord, DrillTrialRecordSchema } from "@oak/api";
import { resolutionSummary, voiceAbsenceSummary } from "./copy.ts";
import { outcomeOfRecord } from "./inflight.ts";
import { sungResolutionOf } from "./model.ts";

const gap = { midi: null, cents: null, credit: 0 };
const hit = { midi: 60, cents: 6, credit: 1 };
const off = { midi: 63, cents: 300, credit: 0 };

function attempt(idx: number, sung: DrillTrialRecord["response"]["sung"]): DrillTrialRecord {
  const correct = sung?.every((n) => n.credit === 1) === true && sung.length > 0;
  return DrillTrialRecordSchema.parse({
    idx,
    familyId: "fam.deg.resolve",
    level: 1,
    seed: idx,
    category: "deg.2",
    params: { mode: "sing" },
    response: { answer: null, sung, taps: null, skipped: false },
    credit: correct ? 1 : 0,
    correct,
    rtMs: 1200,
    replays: 0,
    confusion: null,
    centsError: null,
    at: "2026-03-30T12:00:00Z",
  });
}

test("3/5 with two unvoiced first tries counts trials once, including retries, across reload", () => {
  const records = [
    { ...attempt(0, [gap, gap]), retries: 2 },
    attempt(1, [hit, hit]),
    attempt(2, [hit, hit]),
    attempt(3, [gap, gap]),
    attempt(4, [hit, hit]),
  ];
  const saved = JSON.stringify(records);
  const live = voiceAbsenceSummary(records);
  expect(live.firstTries).toContain("on 2 first tries");
  expect(live.firstTries).toContain("Settings");
  expect(live.followUps).toBeNull();
  const restored = DrillTrialRecordSchema.array().parse(JSON.parse(saved));
  expect(voiceAbsenceSummary(restored)).toEqual(live);
  expect(restored.map(outcomeOfRecord).filter((o) => o.result.correct)).toHaveLength(3);
  expect(JSON.stringify(records)).toBe(saved);
});

test("off pitch, partial phrases, auxiliary singing and ungraded or missing data are not undetected voices", () => {
  const miss = attempt(0, [gap]);
  expect(voiceAbsenceSummary([miss]).firstTries).toContain("on 1 first try.");
  expect(
    voiceAbsenceSummary([
      attempt(1, [off]),
      attempt(2, [gap, hit]),
      attempt(3, null),
      attempt(4, []),
      { ...miss, modality: "fallback" },
      { ...miss, modality: "quiet" },
      { ...miss, revealed: true },
      { ...miss, response: { ...miss.response, skipped: true } },
      { ...miss, params: { mode: "choice" } },
    ]),
  ).toEqual({ firstTries: null, followUps: null });
});

test("optional resolutions keep singing feedback separate from the identification score", () => {
  const pick = { ...attempt(0, null), params: { mode: "choice" }, correct: true, credit: 1 };
  const records = [
    {
      ...pick,
      sungResolution: sungResolutionOf(
        ["1"],
        true,
        { kind: "sung", notes: [gap], credit: 0, passed: false },
        50,
      ),
      retries: 2,
    },
    {
      ...pick,
      idx: 1,
      sungResolution: sungResolutionOf(
        ["1"],
        true,
        { kind: "sung", notes: [hit], credit: 1, passed: true },
        50,
      ),
    },
    { ...pick, idx: 2, sungResolution: sungResolutionOf(["1"], true, { kind: "skipped" }, 50) },
    { ...pick, idx: 3, sungResolution: sungResolutionOf(["1"], true, { kind: "quiet" }, 50) },
  ];
  const summary = voiceAbsenceSummary(records);
  expect(summary.firstTries).toBeNull();
  expect(summary.followUps).toContain("on 1 singing follow-up.");
  expect(summary.followUps).toContain("listening score");
  const outcomes = records.map(outcomeOfRecord);
  expect(outcomes.every((o) => o.result.correct)).toBe(true);
  expect(resolutionSummary(outcomes)).toBe("Heard your voice on 1 trial. You matched every note on 1.");
});
