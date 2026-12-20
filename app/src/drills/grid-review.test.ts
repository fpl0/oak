import { expect, test } from "bun:test";
import type { DrillTrialRecord, Trial } from "@oak/api";
import { createRegistry, DEFAULT_PROFILE, FAMILIES, generateTrial, gradeTrial } from "@oak/drills";
import { outcomeOfRecord } from "./inflight.ts";
import { gridDifference, summarize, summaryView, trialRecord } from "./model.ts";

const id = "fam.rhy.dictation";
const family = createRegistry(FAMILIES, []).family(id);
type Attempt = { miss?: string[]; extra?: string[]; compound?: boolean; retries?: number };

function take(index: number, { miss = [], extra = [], compound = false, retries = 0 }: Attempt) {
  const category = compound ? "compound" : "quarters";
  for (let offset = 0; offset < 300; offset++) {
    const t = generateTrial(
      family,
      { family: id, index, seed: index * 300 + offset, category, level: compound ? 8 : 1 },
      DEFAULT_PROFILE,
      [category],
    );
    const heard = t.expected.choice ?? [];
    if (!miss.every((c) => heard.includes(c)) || extra.some((c) => heard.includes(c))) continue;
    const answer = { choice: [...heard.filter((c) => !miss.includes(c)), ...extra] };
    const result = gradeTrial(family, t, { answer, rtMs: 2100, replays: 0 }, DEFAULT_PROFILE);
    return {
      trial: t,
      record: { ...trialRecord(t, index, { result, answer }, { at: "2026-12-01T10:00:00.000Z" }), retries },
    };
  }
  throw new Error("Missing synthetic grid");
}

// Reload the first responses exactly as the runner does, including retry counts.
function view(attempts: Attempt[], alter?: (r: DrillTrialRecord) => DrillTrialRecord) {
  const rows = attempts.map((a, i) => take(i, a));
  const trials: Trial[] = rows.map((r) => r.trial);
  const records = rows.map(({ record }) => (alter ? alter(record) : record));
  const outcomes = records.map(outcomeOfRecord);
  const summary = summarize(
    { family: id, setId: "qa", level: 1, trials: [], estSec: 0, preload: [], blockedIntro: false },
    trials,
    outcomes,
  );
  return summaryView({
    def: family.def,
    summary,
    outcomes,
    records,
    purpose: "srs",
    finish: null,
    cardLevel: 1,
    before: null,
    profile: DEFAULT_PROFILE,
  });
}
test("a trial names every missed count and distinguishes additions", () => {
  const a = gridDifference("rhythm-dictation", "0+1+4+7|0+1+3");
  expect(a?.feedback).toMatch(/missed hits on beat 3 and the & of 4/i);
  expect(a?.feedback).toContain("added a hit on the & of 2");
  expect(a?.feedback).toContain("2 and 3 and 4 and");
  expect(a?.question).toContain("the & of 4");
  expect(gridDifference("rhythm-dictation", "12/8:0+10|12/8:1+9")?.feedback).toMatch(
    /the la of 4.*the la of 1/,
  );
  expect(gridDifference("rhythm-dictation", "0+7|—")?.feedback).toContain("the & of 4");
  expect(gridDifference("rhythm-dictation", "0+2|2+0")).toBeNull();
});
test("different grids with one recurring late miss outrank an earlier one-off miss", () => {
  const summary = view([{}, { miss: ["4", "7"], retries: 2 }, {}, { miss: ["7"], retries: 1 }]);
  expect(summary.accuracy).toBe("2 of 4");
  expect(summary.moved.join(" ")).toMatch(/missed a hit on the & of 4.*2 of your first/i);
  expect(summary.moved.join(" ")).toContain("4 and");
  expect(summary.moved.join(" ")).not.toContain("beat 3");
  expect(summary.countQuestion).toContain("the & of 4");
});
test("a recurring extra is not a missed hit or several mistakes made on retry", () => {
  const summary = view([{ extra: ["3"], retries: 4 }, { miss: ["7"], extra: ["3"] }, {}]);
  expect(summary.moved.join(" ")).toMatch(/added a hit on the & of 2.*2 of your first/i);
  expect(summary.countQuestion).toMatch(/added a hit on the & of 2/);
  expect(view([{ extra: ["3"], retries: 3 }, {}]).countQuestion).toBeUndefined();
  expect(view([{ extra: ["3"] }, { miss: ["3"] }]).countQuestion).toBeUndefined();
});
test("two equally frequent counts each keep their own direction", () => {
  const pair = { miss: ["4"], extra: ["3"] };
  const summary = view([pair, pair, {}]);
  expect(summary.moved.join(" ")).toMatch(/added a hit on the & of 2.*2 of your first/i);
  expect(summary.moved.join(" ")).toMatch(/missed a hit on beat 3.*2 of your first/i);
  expect(summary.countQuestion).toContain("beat 3");
  expect(summary.countQuestion).toContain("the & of 2");
});
test("opposite mistakes on one count are attributed to different tries", () => {
  const summary = view([{ miss: ["7"] }, { extra: ["7"] }, { extra: ["7"] }, { miss: ["7"] }]);
  expect(summary.countQuestion).toContain("on different tries");
  expect(summary.moved.join(" ")).toContain("4 and");
});
test("marking a sounding on-beat kick is an extra selection, not an extra sound", () => {
  const text = gridDifference("rhythm-syncopation", "c1+c14|c3+c8")?.feedback;
  expect(text).toContain("offbeat kicks on the e of 1 and the & of 4");
  expect(text).toContain("marked the a of 1 and beat 3 as offbeat kicks");
  expect(text).not.toContain("added");
});
test("meters are distinct and old compound records retain their own spoken subdivision", () => {
  const mixed = view([{ miss: ["1"] }, { miss: ["1"], compound: true }]);
  expect(mixed.countQuestion).toBeUndefined();
  const compound = view(
    [
      { miss: ["1"], compound: true },
      { miss: ["1"], compound: true },
    ],
    (r) => ({ ...r, confusion: ["0+1+3", "0+3"] }),
  );
  expect(compound.countQuestion).toContain("the la of 1");
});
test("reveals, skips and other families cannot be counted as a second first response", () => {
  for (const patch of [
    { idx: 0 },
    { revealed: true },
    { familyId: "fam.rhy.count" as const },
    { correct: true },
    { response: { answer: null, skipped: true, taps: null, sung: null } },
  ]) {
    const summary = view([{ miss: ["7"] }, { miss: ["7"] }], (r) => (r.idx === 1 ? { ...r, ...patch } : r));
    expect(summary.countQuestion).toBeUndefined();
  }
});
