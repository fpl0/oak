// The checkpoint player's rules: the local score agrees with the server's (gating vs level-setting, skips,
// "Continue anyway"), family items get an answer surface their trial can be answered with and graded by the
// drill engine, and the result copy never shames.
import { describe, expect, test } from "bun:test";
import type { CheckpointItemSpec } from "@oak/api";
import { createRegistry, DECKS, FAMILIES, generateTrial, gradeTrial } from "@oak/drills";
import { keyName, midiRange } from "../../answers/normalize.ts";
import { promptOf } from "../../drills/copy.ts";
import { expectedText, expectedValueOf, surfaceOf, trialAnswerOf, wrongMarks } from "../../drills/model.ts";
import { expectedStaffValue } from "../../drills/staff.ts";
import { answerResponse, savedInput, savedPart } from "../answer-response.ts";
import { NEUTRAL_PROFILE } from "../grading.ts";
import { withTrialOptions } from "../model.ts";
import {
  authoredTitle,
  checkpointPercent,
  clearRecords,
  familyAnswerSpec,
  familyResponse,
  hasSavedRecords,
  isSungTrial,
  loadCodeDrafts,
  loadRecords,
  progressLine,
  quietNote,
  resultCopy,
  retakeAdvice,
  reviewTitle,
  savedMake,
  saveRecords,
  scoreLocal,
  skillLine,
  statusWord,
  sungItemScore,
  sungTargetsOf,
  trialTapLanes,
} from "./model.ts";

const item = (idx: number, skillId: string, role: CheckpointItemSpec["role"]): CheckpointItemSpec =>
  ({
    idx,
    skillId,
    role,
    source: { kind: "authored", exerciseId: `U01.CP/x${idx}` },
    debt: false,
  }) as CheckpointItemSpec;

const ITEMS = [
  item(0, "R02", "gating"),
  item(1, "R02", "gating"),
  item(2, "R03", "gating"),
  item(3, "R03", "gating"),
  item(4, "E01", "level-setting"),
  item(5, "E01", "level-setting"),
];
const rec = (scores: number[], skipped: number[] = []) =>
  new Map(scores.map((s, i) => [i, { score: s, skipped: skipped.includes(i) }]));

describe("the local score (contracts §7.6)", () => {
  test("pass needs 0.85 on gating items and every gated skill at 0.70; level-setting never blocks", () => {
    const r = scoreLocal(ITEMS, rec([1, 1, 1, 1, 0, 0]), 1);
    expect(r.passed).toBe(true);
    expect(r.score).toBe(1);
    expect(r.perSkill.find((p) => p.skillId === "E01")?.ok).toBe(false);
  });

  test("one weak gated skill fails even with a high mean", () => {
    // R02 = 1, R03 = 0.6 → mean 0.8 < 0.85 and R03 < 0.70.
    const r = scoreLocal(ITEMS, rec([1, 1, 0.6, 0.6, 1, 1]), 1);
    expect(r.passed).toBe(false);
    expect(r.softPassOffered).toBe(false);
  });

  test("a skipped level-setting item is left out; a skipped gating item scores 0", () => {
    const left = scoreLocal(ITEMS, rec([1, 1, 1, 1, 0, 0], [4, 5]), 1);
    expect(left.perSkill.find((p) => p.skillId === "E01")).toBeUndefined();
    const zero = scoreLocal(ITEMS, rec([1, 1, 1, 1, 1, 1], [0]), 1);
    expect(zero.score).toBe(0.75);
    expect(zero.passed).toBe(false);
  });

  test("Continue anyway: a retake at 0.75 or more, or any third attempt", () => {
    const s = rec([1, 1, 1, 0, 1, 1]); // gating 0.75, R03 0.5
    expect(scoreLocal(ITEMS, s, 1).softPassOffered).toBe(false);
    expect(scoreLocal(ITEMS, s, 2).softPassOffered).toBe(true);
    expect(scoreLocal(ITEMS, rec([0, 0, 0, 0, 0, 0]), 3).softPassOffered).toBe(true);
  });
});

describe("family items", () => {
  const reg = createRegistry(FAMILIES, DECKS);
  test("reopening every kind of generated written answer restores the learner's response and grade", () => {
    const seen = new Set<string>();
    for (const def of FAMILIES) {
      if (def.id.startsWith("fam.mix.")) continue;
      const family = reg.family(def.id);
      const cats = def.categories.map((c) => c.id);
      for (const [i, level] of def.levels.entries()) {
        const category = level.categories[0];
        if (!category) continue;
        const trial = generateTrial(
          family,
          { index: 0, family: def.id, level: i + 1, category, seed: 14769 + i },
          NEUTRAL_PROFILE,
          cats,
        );
        if (trial.params.mode === "tap" || isSungTrial(trial)) continue;
        const spec = withTrialOptions(familyAnswerSpec(def.answer, trial, cats, def), trial);
        if (!spec) throw Error(def.id);
        seen.add(spec.ui);
        const key =
          spec.ui === "code"
            ? String(trial.params.answerCode ?? trial.code)
            : spec.ui === "staff-input"
              ? expectedStaffValue(trial)
              : expectedValueOf(spec, trial.expected);
        if (key === null) throw Error(def.id);
        const response = answerResponse("identify", spec, key);
        const restored = savedInput(spec, response);
        expect(answerResponse("identify", spec, restored)).toEqual(response);
        const take = familyResponse(response, 2400, 0, 0, trial.expected, trial);
        expect([def.id, i, gradeTrial(family, trial, take, NEUTRAL_PROFILE).credit]).toEqual([def.id, i, 1]);
      }
    }
    for (const ui of [
      "choice",
      "quality-pad",
      "rn-palette",
      "code",
      "degree-pad",
      "staff-input",
      "form",
      "grid",
    ])
      expect(seen.has(ui)).toBe(true);
    // A wrong answer also comes back exactly as given. A new performance needs a new take.
    const part = savedPart({ parts: [{ answer: { number: 0 } }] }, 0);
    if (!part) throw Error();
    expect(savedInput({ ui: "number" }, part)).toBe(0);
    expect(savedPart({ parts: [{ incorrect: true }] }, 0)).toBeUndefined();
    expect(savedInput({ ui: "tap" }, { taps: [0, 1] })).toBeNull();
    expect(savedInput(null, { sung: [{ midi: 60, cents: 3, credit: 1 }] })).toBeNull();
  });
  test("a seventh-chord pad waits for minor-major sevenths and the checkpoint asks for one answer", () => {
    const family = reg.family("fam.chd.quality-7th");
    const open = family.def.categories.map((c) => c.id).filter((c) => c !== "mMaj7");
    const trial = generateTrial(
      family,
      { index: 0, family: family.def.id, level: 6, category: "6", seed: 15 },
      NEUTRAL_PROFILE,
      open,
    );
    const spec = familyAnswerSpec(family.def.answer, trial, open, family.def);
    if (spec?.ui !== "quality-pad") throw Error();
    expect(spec.set).toContain("6");
    expect(spec.set).not.toContain("mMaj7");
    expect(surfaceOf(trial, family.def)).toMatchObject({ kind: "widget", spec });
    const progression = reg.family("fam.har.progression");
    const chords = generateTrial(
      progression,
      { index: 0, family: progression.def.id, level: 3, category: "inversions", seed: 32 },
      NEUTRAL_PROFILE,
      ["inversions"],
    );
    expect(promptOf(chords, progression.def)).toContain("quality");
    expect(promptOf(chords, progression.def, false)).toContain("one Roman numeral per chord");
  });
  const draw = (id: string, seed = 11) => {
    const fam = reg.family(id as never);
    const cats = fam.def.categories.map((c) => c.id);
    return {
      fam,
      cats,
      trial: generateTrial(
        fam,
        { index: 0, family: fam.def.id, level: 1, category: cats[0] as string, seed },
        NEUTRAL_PROFILE,
        cats,
      ),
    };
  };

  test("a choice family offers the trial's own options, and its expected answer is one of them", () => {
    for (const id of ["fam.rhy.count", "fam.rhy.meter", "fam.pit.compare"]) {
      const { fam, cats, trial } = draw(id);
      const spec = familyAnswerSpec(fam.def.answer, trial, cats);
      expect(spec?.ui).toBe("choice");
      const ids = spec?.ui === "choice" ? spec.options.map((o) => o.id) : [];
      expect(ids).toContain(trial.expected.choice?.[0] as string);
    }
  });

  test("the expected answer earns full credit from the drill engine; another answer does not", () => {
    const { fam, cats, trial } = draw("fam.rhy.count", 5);
    const spec = familyAnswerSpec(fam.def.answer, trial, cats);
    const right = trial.expected.choice?.[0] as string;
    const wrong = (spec?.ui === "choice" ? spec.options.map((o) => o.id) : []).find(
      (o) => o !== right,
    ) as string;
    const ok = gradeTrial(
      fam,
      trial,
      familyResponse({ answer: { choice: [right] } }, 1500, 1),
      NEUTRAL_PROFILE,
    );
    const no = gradeTrial(
      fam,
      trial,
      familyResponse({ answer: { choice: [wrong] } }, 1500, 1),
      NEUTRAL_PROFILE,
    );
    expect(ok.credit).toBe(1);
    expect(no.credit).toBeLessThan(1);
  });

  test("a form strip grades the same heard sections as Practice, even with other letters", () => {
    const { fam, cats } = draw("fam.frm.sections");
    for (const [category, right, other] of [
      ["AABA", "BBAB", "ABAB"],
      ["verse-chorus", "BABA", "AABA"],
    ] as const) {
      const trial = generateTrial(
        fam,
        { index: 0, family: fam.def.id, level: 1, category, seed: 11 },
        NEUTRAL_PROFILE,
        cats,
      );
      const spec = familyAnswerSpec(fam.def.answer, trial, cats, fam.def);
      if (spec?.ui !== "form") throw new Error("Missing section strip");
      const grade = (labels: string) =>
        gradeTrial(
          fam,
          trial,
          familyResponse(answerResponse("identify", spec, [...labels]), 1500, 1, 0, trial.expected, trial),
          NEUTRAL_PROFILE,
        );
      expect(grade(right).credit).toBe(1);
      expect(grade(other).credit).toBeLessThan(1);
    }
  });

  test("form feedback follows the pattern even if the learner names the first section B", () => {
    const { fam, cats, trial } = draw("fam.frm.sections");
    const spec = familyAnswerSpec(fam.def.answer, trial, cats, fam.def);
    if (spec?.ui !== "form") throw new Error("Missing section strip");
    expect(wrongMarks(spec, [..."BBAA"], [..."AABA"]).map((m) => m.ok)).toEqual([true, true, true, false]);
  });

  test("enharmonics ask for a piano key in Practice and checkpoints, with the same reveal and grading", () => {
    const { fam, cats } = draw("fam.pit.keyboard");
    const names = new Set<string>();
    for (let seed = 0; seed < 20; seed++) {
      const trial = generateTrial(
        fam,
        { index: 0, family: fam.def.id, level: 3, category: "enharmonic", seed },
        NEUTRAL_PROFILE,
        cats,
      );
      const practice = surfaceOf(trial, fam.def);
      const spec = familyAnswerSpec(fam.def.answer, trial, cats, fam.def);
      expect(practice).toEqual({ kind: "widget", spec });
      if (spec?.ui !== "keyboard") throw new Error("Missing piano");
      expect(spec.mode).toBe("single");
      const [lo, hi] = midiRange(spec.range);
      expect([lo % 12, hi - lo]).toEqual([0, 11]);
      const m = trial.expected.midi?.[0] as number;
      expect(m).toBeGreaterThanOrEqual(lo);
      expect(m).toBeLessThanOrEqual(hi);
      expect(expectedValueOf(spec, trial.expected)).toEqual([m]);
      const name = keyName(m);
      names.add(name.slice(0, -1));
      expect(expectedText(spec, trial.expected)).toBe(name);
      const grade = (pick: number) => {
        const take = familyResponse(
          answerResponse("identify", spec, [pick]),
          1500,
          1,
          0,
          trial.expected,
          trial,
        );
        expect(take.answer).toEqual(trialAnswerOf(trial, spec, [pick]));
        return gradeTrial(fam, trial, take, NEUTRAL_PROFILE).credit;
      };
      expect(grade(m)).toBe(1);
      expect(grade(m + 12)).toBe(1);
      expect(grade(m === hi ? m - 1 : m + 1)).toBe(0);
    }
    expect([...names].sort()).toEqual(["B", "C", "E", "F"]);
  });

  test("the chromatic pad keeps the exercise's contrast set all the way to the widget", () => {
    const { fam, cats } = draw("fam.deg.fet-chromatic");
    for (const [i, level] of fam.def.levels.entries()) {
      for (const category of level.categories) {
        const trial = generateTrial(
          fam,
          { index: 0, family: fam.def.id, level: i + 1, category, seed: 11 },
          NEUTRAL_PROFILE,
          cats,
        );
        const spec = familyAnswerSpec(fam.def.answer, trial, cats, fam.def);
        if (spec?.ui !== "degree-pad") throw new Error("Missing chromatic pad");
        expect(withTrialOptions(spec, trial)).toEqual(spec);
        if (i === 0) expect(spec.set).toEqual(["1", "4", "#4", "5", "6", "b7", "7"]);
      }
    }
  });

  test("a two-handed polyrhythm switches from choices to taps and scores each hand", () => {
    const { fam, cats, trial: early } = draw("fam.rhy.polyrhythm");
    expect(familyAnswerSpec(fam.def.answer, early, cats, fam.def)?.ui).toBe("choice");
    const trial = generateTrial(
      fam,
      { index: 0, family: fam.def.id, level: 3, category: "tap-3-over-2", seed: 11 },
      NEUTRAL_PROFILE,
      cats,
    );
    expect(surfaceOf(trial, fam.def)).toEqual({ kind: "tap", twoVoices: true });
    expect(familyAnswerSpec(fam.def.answer, trial, cats, fam.def)).toEqual({ ui: "tap" });
    expect(trialTapLanes(trial)?.map((l) => l.key)).toEqual(["f", "j"]);
    const hands = (trial.params.tapLanes as { targets: number[] }[]).map((l) => l.targets);
    const grade = (lanes: number[][]) =>
      gradeTrial(fam, trial, familyResponse({ lanes }, 1500, 1, 0, trial.expected, trial), NEUTRAL_PROFILE);
    expect(grade(hands).credit).toBe(1);
    expect(grade([hands[0] as number[], []]).correct).toBe(false);
    expect(grade([...hands].reverse()).correct).toBe(false);
  });

  test("grid, number, text and degree families get their surfaces", () => {
    const grid = draw("fam.rhy.dictation");
    expect(familyAnswerSpec(grid.fam.def.answer, grid.trial, grid.cats)).toMatchObject({
      ui: "grid",
      rows: ["hit"],
    });
    const idx = draw("fam.deg.index");
    expect(familyAnswerSpec(idx.fam.def.answer, idx.trial, idx.cats)?.ui).toBe("number");
    const kb = draw("fam.pit.keyboard");
    expect(familyAnswerSpec(kb.fam.def.answer, kb.trial, kb.cats)?.ui).toBe("text");
    const fet = draw("fam.deg.fet-major");
    expect(familyAnswerSpec(fet.fam.def.answer, fet.trial, fet.cats)).toMatchObject({ ui: "degree-pad" });
  });

  test("intervals in a key (U04.CP): a pad with the keys of the answer, two degrees long", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { fam, cats, trial } = draw("fam.int.in-key", seed);
      const spec = familyAnswerSpec(fam.def.answer, trial, cats, fam.def);
      expect(spec?.ui).toBe("degree-pad");
      if (spec?.ui !== "degree-pad") continue;
      const want = trial.expected.degrees ?? [];
      expect(want.length).toBe(2);
      expect(spec.sequenceLen).toBe(2);
      for (const d of want) expect(spec.set).toContain(d);
    }
  });
});

describe("result copy", () => {
  test("calm in every case: no exclamation marks, never 'failed'", () => {
    for (const o of [
      { passed: true, softPass: false },
      { passed: false, softPass: true },
      { passed: false, softPass: false },
    ]) {
      const c = resultCopy(o);
      expect(`${c.title} ${c.body}`).not.toMatch(/!|fail/i);
    }
    expect(
      skillLine({ skillId: "E01" as never, role: "level-setting", mean: 0.2, items: 2, ok: false }).tone,
    ).toBe("level");
    expect(
      skillLine({ skillId: "R02" as never, role: "gating", mean: 0.5, items: 2, ok: false }).text,
    ).toContain("worth another look");
  });
});

describe("tap items", () => {
  test("an echo's taps are read from its response window; the trial's own targets earn credit", () => {
    const reg = createRegistry(FAMILIES, DECKS);
    for (const id of ["fam.rhy.read", "fam.rhy.echo"]) {
      const fam = reg.family(id as never);
      const cats = fam.def.categories.map((c) => c.id);
      const trial = generateTrial(
        fam,
        { index: 0, family: fam.def.id, level: 1, category: cats[0] as string, seed: 9 },
        NEUTRAL_PROFILE,
        cats,
      );
      const p = trial.params as { tapTargets: number[]; responseAt: number };
      const taps = p.tapTargets.map((t) => t + p.responseAt);
      const r = gradeTrial(fam, trial, familyResponse({ taps }, 1500, 1, p.responseAt), NEUTRAL_PROFILE);
      expect(r.credit).toBeGreaterThan(0.9);
    }
  });
});

describe("Wave 3 checkpoint items (U03.CP, U04.CP)", () => {
  const reg = createRegistry(FAMILIES, DECKS);
  const draw = (id: string, level = 1, seed = 11) => {
    const fam = reg.family(id as never);
    const cats = fam.def.categories.map((c) => c.id);
    return {
      fam,
      cats,
      trial: generateTrial(
        fam,
        { index: 0, family: fam.def.id, level, category: cats[0] as string, seed },
        NEUTRAL_PROFILE,
        cats,
      ),
    };
  };

  test("reading the staff into code (fam.not.read, gated N03) gets the code surface, not 'unavailable'", () => {
    const { fam, cats, trial } = draw("fam.not.read");
    expect(familyAnswerSpec(fam.def.answer, trial, cats)).toBeNull();
    expect(familyAnswerSpec(fam.def.answer, trial, cats, fam.def)?.ui).toBe("code");
  });

  test("a typed answer of several parts is split as the trial expects (spell a scale)", () => {
    const { fam, trial } = draw("fam.key.scale-spell");
    const typed = (trial.expected.text ?? []).join(" ");
    const ok = gradeTrial(
      fam,
      trial,
      familyResponse({ answer: { text: [typed] } }, 2000, 1, 0, trial.expected),
      NEUTRAL_PROFILE,
    );
    expect(ok.credit).toBe(1);
  });

  test("a code answer goes to the drill engine as text", () => {
    expect(familyResponse({ code: '  n("0 1")  ' }, 10, 1)).toEqual({
      answer: { text: ['n("0 1")'] },
      rtMs: 10,
      replays: 1,
    });
  });

  test("sung families are sing items with their own targets; a take on the targets scores 1", () => {
    for (const id of ["fam.deg.sing", "fam.mel.echo", "fam.deg.resolve"]) {
      const { trial } = draw(id);
      expect(isSungTrial(trial)).toBe(true);
      const targets = sungTargetsOf(trial);
      expect(targets.length).toBeGreaterThan(0);
      const right = sungItemScore(
        targets.map((t) => ({ midi: t.midi, cents: 5, credit: 1 })),
        trial,
        50,
      );
      expect(right).toEqual({ score: 1, noVoice: false });
      const silent = sungItemScore([{ midi: null, cents: null, credit: 0 }], trial, 50);
      expect(silent.noVoice).toBe(true);
    }
    expect(isSungTrial(draw("fam.deg.fet-major").trial)).toBe(false);
  });

  test("sung items set aside in Quiet mode never count: level-setting skips are left out of the score", () => {
    const items = [
      { idx: 0, skillId: "N03", role: "gating" },
      { idx: 1, skillId: "V02", role: "level-setting" },
    ] as unknown as CheckpointItemSpec[];
    const local = scoreLocal(items, new Map([[0, { score: 1, skipped: false }]]), 1);
    expect(local.passed).toBe(true);
    expect(local.perSkill.map((p) => p.skillId)).toEqual(["N03"]);
    expect(quietNote(0)).toBeNull();
    expect(quietNote(2)).toContain("2 sung items were set aside");
    expect(quietNote(1)?.toLowerCase()).not.toMatch(/fail|miss|lost/);
  });

  test("a retake at 0.75 offers Continue anyway; the copy says 'worth another look', never 'failed'", () => {
    const items = [0, 1, 2, 3].map((idx) => ({ idx, skillId: idx < 2 ? "S01" : "S02", role: "gating" }));
    const recs = new Map(items.map((it) => [it.idx, { score: it.idx === 0 ? 0 : 1, skipped: false }]));
    const second = scoreLocal(items as unknown as CheckpointItemSpec[], recs, 2);
    expect(second.score).toBe(0.75);
    expect(second.passed).toBe(false);
    expect(second.softPassOffered).toBe(true);
    expect(scoreLocal(items as unknown as CheckpointItemSpec[], recs, 1).softPassOffered).toBe(false);
    const debt = skillLine({ skillId: "S01" as never, role: "gating", mean: 0.5, items: 2, ok: false });
    expect(debt.text).toContain("worth another look");
    for (const c of [
      resultCopy({ passed: false, softPass: false }),
      resultCopy({ passed: false, softPass: true }),
    ])
      expect(`${c.title} ${c.body}`.toLowerCase()).not.toMatch(/fail|debt|wrong/);
  });
});

describe("intro wording", () => {
  test("a retake depends on its own mark, even after a high first attempt", () => {
    expect(retakeAdvice(null)).toBeNull();
    expect(retakeAdvice({ status: "open", attempts: 0 })).toBeNull();
    expect(retakeAdvice({ status: "soft-passed", attempts: 2 })).toBeNull();
    expect(retakeAdvice({ status: "failed", attempts: 1 })).toContain("75% or more on this retake");
    expect(retakeAdvice({ status: "failed", attempts: 2 })).toContain("at any score");
    expect(scoreLocal(ITEMS, rec([0.74, 0.74, 0.74, 0.74, 1, 1]), 2).softPassOffered).toBe(false);
  });

  test("a very close miss never appears to have earned the offer, skill mark or pass", () => {
    expect(checkpointPercent(0.849)).toBe("just under 85%");
    expect(checkpointPercent(0.7498)).toBe("just under 75%");
    expect(checkpointPercent(0.85 - Number.EPSILON)).toBe("85%");
    const line = skillLine({ skillId: "R03", role: "gating", mean: 0.698, items: 2, ok: false });
    expect(line.text).toContain("just under 70%");
  });

  test("moving on promises neither a drill nor another core lesson after U17", () => {
    const core = resultCopy({ cpId: "U06.CP", passed: false, softPass: true });
    expect(core.body).toContain("The next lessons are open");
    expect(core.body).not.toMatch(/warm-ups|next checkpoint/);
    const final = resultCopy({ cpId: "U17.CP", passed: false, softPass: true });
    expect(final.body).not.toContain("next lessons");
  });

  test("the status chip says a word, never the raw status", () => {
    expect(statusWord("open")).toBe("Ready");
    expect(statusWord("failed")).toBe("Not yet");
    expect(statusWord("soft-passed")).toBe("Continued with practice");
    expect(statusWord("passed")).toBe("Passed");
    expect(statusWord(undefined)).toBe("Locked");
  });
  test("a pending attempt resumes only with answers saved in this browser", () => {
    const store = new Map<string, string>();
    const fake = {
      get length() {
        return store.size;
      },
      key: (i: number) => [...store.keys()][i] ?? null,
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    const was = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", { value: fake, configurable: true });
    try {
      const current = {
        cpId: "U04.CP",
        attemptNo: 2,
        startedAt: "2026-02-01T10:00:00Z",
        items: [
          {
            ...ITEMS[0],
            source: {
              kind: "family",
              familyId: "fam.int.in-key",
              category: "i2",
              level: 1,
              seed: 43,
            },
          } as CheckpointItemSpec,
        ],
      } as const;
      const ref = { ...current, items: [...current.items] };
      expect(hasSavedRecords(ref)).toBe(false);
      saveRecords(ref, [], null, { 0: "unsaved draft", 7: "outside this attempt" });
      expect(hasSavedRecords(ref)).toBe(true);
      expect(loadCodeDrafts(ref)).toEqual({ 0: "unsaved draft" });
      expect(loadRecords(ref)).toEqual([]);
      clearRecords(ref);
      expect(loadCodeDrafts(ref)).toEqual({});
      store.set("oak.checkpoint.U04.CP.2", "[]");
      expect(hasSavedRecords(ref)).toBe(false);
      const records = [
        { idx: 0, skipped: true, score: 0, response: { skipped: true as const }, result: null },
      ];
      store.set("oak.checkpoint.U04.CP.2", JSON.stringify(records));
      expect(hasSavedRecords(ref)).toBe(true);
      expect(hasSavedRecords({ ...ref, cpId: "U05.CP" })).toBe(false);
      expect(hasSavedRecords({ ...ref, attemptNo: 3 })).toBe(false);
      expect(loadRecords(ref)).toEqual(records);
      const source = current.items[0].source;
      if (source.kind !== "family") throw Error();
      const fresh = {
        ...ref,
        startedAt: "2026-02-05T10:00:00Z",
        items: [
          {
            ...current.items[0],
            source: { ...source, openCategories: ["i2"], seed: 95 },
          },
        ],
      };
      expect(loadRecords(fresh)).toEqual([]);
      saveRecords(ref, records, "my-make", { 0: "unfinished replacement" });
      expect(loadCodeDrafts(ref)).toEqual({ 0: "unfinished replacement" });
      expect(loadCodeDrafts(fresh)).toEqual({});
      expect(savedMake(ref)).toBe("my-make");
      expect(savedMake(fresh)).toBeNull();
      expect(loadRecords(ref)).toEqual(records);
      expect(loadRecords(fresh)).toEqual([]);
      expect(hasSavedRecords(fresh)).toBe(false);
      saveRecords(fresh, records);
      saveRecords(ref, []);
      clearRecords(ref);
      expect(loadRecords(fresh)).toEqual(records);
      clearRecords(fresh);
      expect(hasSavedRecords(fresh)).toBe(false);
    } finally {
      if (was) Object.defineProperty(globalThis, "localStorage", was);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });
});

describe("progress and review wording", () => {
  test("a skipped item is not counted as answered", () => {
    const skipped = Array.from({ length: 25 }, () => ({ skipped: true }));
    expect(progressLine(skipped, 26)).toBe("0 of 26 answered, 25 skipped");
    expect(progressLine([{ skipped: false }, { skipped: true }], 26)).toBe("1 of 26 answered, 1 skipped");
    expect(progressLine([{ skipped: false }], 26)).toBe("1 of 26 answered");
    expect(reviewTitle([...skipped, { skipped: false }], 26)).toBe("1 of 26 items answered, 25 skipped");
    expect(
      reviewTitle(
        Array.from({ length: 26 }, () => ({ skipped: false })),
        26,
      ),
    ).toBe("All 26 items answered");
  });
});

describe("authoredTitle", () => {
  test("an untitled item is named by its skill, never a generic line (UX review P14)", () => {
    const listen = { kind: "fact", stimulus: { src: "code", code: "n(0)", bars: 1 } } as never;
    const plain = { kind: "fact" } as never;
    expect(authoredTitle(listen, "Intervals in a key")).toBe("Intervals in a key, by ear");
    expect(authoredTitle(plain, "Degrees")).toBe("Degrees");
    // Without a skill name it falls back to what the learner does.
    expect(authoredTitle(listen)).toBe("Listen and answer");
  });
});
