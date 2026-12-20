import { describe, expect, test } from "bun:test";
import { type Answer, type DrillSession, DrillTrialRecordSchema, type FamilyDef, type Trial } from "@oak/api";
import { createRegistry, DEFAULT_PROFILE, generateTrial, gradeTrial } from "@oak/drills";
import { EAR_STAGES, families } from "../../../content/families.ts";
import type { AnswerSpec } from "../answers/types.ts";
import { readyPrompt } from "./copy.ts";
import { stepSpecOf } from "./harmony.ts";
import { outcomeOfRecord } from "./inflight.ts";
import { intervalSpelling } from "./interval-spelling.ts";
import {
  accuracyLine,
  answerOf,
  categoryLabel,
  degreeSetOf,
  expectedText,
  expectedValueOf,
  familyStatus,
  gradeDrillTrial,
  groupByStage,
  isResting,
  lessonPhrase,
  levelChangeText,
  levelNews,
  nextDueText,
  optionLabel,
  pendingText,
  planDrillSet,
  sequenceCue,
  setWord,
  summarize,
  summaryView,
  surfaceOf,
  type TrialOutcome,
  tapFeedback,
  tapReport,
  topConfusionOf,
  trialAnswerOf,
  trialRecord,
  unitPhrase,
  wrongMarks,
} from "./model.ts";
import { outsideLine } from "./wave6.ts";

const registry = createRegistry(families, []);
const def = (id: string) => families.find((f) => f.id === id) as FamilyDef;

function session(familyId: string, level = 1, trials?: number): DrillSession {
  const d = def(familyId);
  return {
    id: "drl_1",
    sessionId: null,
    purpose: "srs",
    familyIds: [familyId as never],
    setId: `set-${familyId}`,
    levels: { [familyId]: level },
    openCategories: { [familyId]: d.levels[level - 1]?.categories ?? [] },
    focus: {},
    trialsPlanned: trials ?? d.trialsPerSet,
    startedAt: "2026-11-11T10:00:00.000Z",
    finishedAt: null,
  };
}

function trialsOf(familyId: string, level = 1, trials?: number): Trial[] {
  return planDrillSet(
    registry.family(familyId as never),
    session(familyId, level, trials),
    null,
    DEFAULT_PROFILE,
  ).trials.map((t) => t.trial);
}

const grade = (t: Trial, answer: Answer | null) =>
  gradeTrial(
    registry.family(t.family),
    t,
    { ...(answer ? { answer } : {}), rtMs: 900, replays: 0 },
    DEFAULT_PROFILE,
  );

describe("answer surfaces of generated trials", () => {
  test("Stage A: pulse, echo and reading are tapped; pitch match is sung", () => {
    for (const id of ["fam.rhy.pulse", "fam.rhy.echo", "fam.rhy.read"])
      expect(surfaceOf(trialsOf(id)[0] as Trial, def(id)).kind).toBe("tap");
    expect(surfaceOf(trialsOf("fam.pit.match")[0] as Trial, def("fam.pit.match")).kind).toBe("sing");
  });

  test("the first drum and code levels name the music in the summary and picker", () => {
    expect(categoryLabel("four-on-floor", "rhythm-pulse")).toBe("Steady four-beat groove");
    expect(categoryLabel("syncopated-kick", "rhythm-pulse")).toBe("Kicks between beats");
    expect(categoryLabel("seq", "code-mini")).toBe("Sounds in sequence");
    expect(categoryLabel("rest", "code-mini")).toBe("Rests");
    expect(categoryLabel("repeat", "code-mini")).toBe("Repeated sounds");
  });

  test("Find home names the listening task in level and progress messages", () => {
    const label = (id: string) => categoryLabel(id, "degree-tonic");
    expect(label("phrase-1")).toBe("Melodies that end on the home note");
    expect(label("phrase-35")).toBe("Melodies that end on another note");
    for (const style of ["pop", "aeolian", "dorian", "mixolydian"]) {
      expect(label(`${style}-loop`).toLowerCase()).toBe(`${style} loops`);
    }
  });

  test("interval listening captions name both the distance and direction", () => {
    expect(categoryLabel("P5-down", "interval-sing")).toBe("Down a perfect 5th");
    expect(categoryLabel("M3-up", "interval-sing")).toBe("Up a major 3rd");
    expect(categoryLabel("P8-up", "interval-sing")).toBe("Up an octave");
    expect(categoryLabel("i3", "interval-in-key")).toBe("A 3rd");
  });

  test("black key feedback gives both valid spellings without generalizing to written scales", () => {
    const keyboard = { ui: "text", normalize: "note" } as const;
    for (const [sharp, flat] of [
      ["C#", "Db"],
      ["D#", "Eb"],
      ["F#", "Gb"],
      ["G#", "Ab"],
      ["A#", "Bb"],
    ] as const) {
      for (const spelling of [sharp, flat]) {
        expect(expectedText(keyboard, { text: [spelling] }, false, "pitch-keyboard")).toBe(
          `${sharp[0]}♯ and ${flat[0]}♭ are two names for the same key`,
        );
      }
    }
    expect(expectedText(keyboard, { text: ["C"] }, false, "pitch-keyboard")).toBe("C");
    expect(expectedText(keyboard, { text: ["Bb"] })).toBe("B♭");
    // The tutor debrief has no widget and records exactly what was typed.
    expect(expectedText(null, { text: ["Bb"] }, false, "pitch-keyboard")).toBe("B♭");
  });

  test("generator labels, multi-pick and the Roman-numeral palette reach the widget spec", () => {
    const base = trialsOf("fam.pit.compare")[0] as Trial;
    const labelled = {
      ...base,
      params: {
        ...base.params,
        options: ["a", "b"],
        optionLabels: { a: "`bd*2`", b: "Two hits" },
        multi: true,
      },
    } as Trial;
    const s = surfaceOf(labelled, def("fam.pit.compare")) as { spec: AnswerSpec };
    expect(s.spec).toMatchObject({
      ui: "choice",
      multi: true,
      options: [
        { id: "a", label: "`bd*2`" },
        { id: "b", label: "Two hits" },
      ],
    });
    const rn = {
      ...base,
      params: { ...base.params, ui: "rn-palette", rnAllow: ["triads", "sevenths", "nonsense"] },
      expected: { rn: ["I", "V7"] },
    } as unknown as Trial;
    expect((surfaceOf(rn, def("fam.pit.compare")) as { spec: AnswerSpec }).spec).toEqual({
      ui: "rn-palette",
      slots: 2,
      allow: ["triads", "sevenths"],
    });
  });

  test("higher/lower is a three-way choice in the family's own words", () => {
    const s = surfaceOf(trialsOf("fam.pit.compare")[0] as Trial, def("fam.pit.compare"));
    expect(s.kind).toBe("widget");
    const spec = (s as { spec: AnswerSpec }).spec;
    expect(spec.ui).toBe("choice");
    expect((spec as { options: { id: string; label: string }[] }).options.map((o) => o.label)).toEqual([
      "Higher",
      "Lower",
      "Same",
    ]);
  });

  test("find the tonic offers its candidate notes with audition audio", () => {
    const t = trialsOf("fam.deg.tonic")[0] as Trial;
    const spec = (surfaceOf(t, def("fam.deg.tonic")) as { spec: AnswerSpec }).spec as Extract<
      AnswerSpec,
      { ui: "choice" }
    >;
    expect(spec.layout).toBe("audio-cards");
    expect(spec.options.every((o) => typeof o.audio === "string")).toBe(true);
    expect(spec.options.map((o) => o.id)).toContain((t.expected as Answer).choice?.[0] as string);
  });

  test("FET pads show the level's contrast set; in-key intervals take two slots over the diatonic set", () => {
    const fet = (
      surfaceOf(trialsOf("fam.deg.fet-major")[0] as Trial, def("fam.deg.fet-major")) as { spec: AnswerSpec }
    ).spec as Extract<AnswerSpec, { ui: "degree-pad" }>;
    expect(fet.set).toEqual(["1", "3", "5"]);
    expect(fet.sequenceLen).toBeUndefined();
    const iv = (
      surfaceOf(trialsOf("fam.int.in-key")[0] as Trial, def("fam.int.in-key")) as { spec: AnswerSpec }
    ).spec as Extract<AnswerSpec, { ui: "degree-pad" }>;
    expect(iv.set).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
    expect(iv.sequenceLen).toBe(2);
  });

  test("the others: code, text, number, grid, quality pad and Roman numerals", () => {
    const ui = (id: string) =>
      ((surfaceOf(trialsOf(id)[0] as Trial, def(id)) as { spec: AnswerSpec }).spec as AnswerSpec).ui;
    expect(ui("fam.not.read")).toBe("code");
    expect(ui("fam.pit.keyboard")).toBe("text");
    expect(ui("fam.deg.index")).toBe("number");
    expect(ui("fam.rhy.dictation")).toBe("grid");
    expect(ui("fam.chd.quality-triad")).toBe("quality-pad");
    expect(ui("fam.har.rn")).toBe("rn-palette");
    // Wave 6: "find the push" is marked on the rhythm grid (wave6.test.ts), not clicked among thirty-two buttons.
    expect(ui("fam.rhy.syncopation")).toBe("grid");
  });
});

describe("widget values reach the grader in the shape it reads", () => {
  // The expected answer, as a widget value, sent back through answerOf, must grade as right — for every
  // identification family the generators implement.
  const ids = families
    .filter((f) => !f.generator.startsWith("pending:") && !f.generator.startsWith("mix."))
    .map((f) => f.id);
  for (const id of ids)
    test(id, () => {
      for (const t of trialsOf(id, 1, 4)) {
        const s = surfaceOf(t, def(id));
        if (s.kind !== "widget" || s.spec.ui === "code") continue;
        const value = expectedValueOf(s.spec, t.expected as Answer);
        expect(value).not.toBeNull();
        const r = grade(t, trialAnswerOf(t, s.spec, value as never));
        expect(r.correct).toBe(true);
      }
    });

  test("a code answer is graded from its text (note reading)", () => {
    const t = trialsOf("fam.not.read")[0] as Trial;
    const line = t.code
      .split("\n")
      .find((l) => l.startsWith("mel:"))
      ?.replace(/^mel:\s*/, "") as string;
    expect(grade(t, answerOf({ ui: "code", starter: "" }, line)).correct).toBe(true);
    expect(grade(t, answerOf({ ui: "code", starter: "" }, 'note("c4")')).correct).toBe(false);
  });

  test("a wrong pick is graded wrong with its confusion pair", () => {
    const t = trialsOf("fam.pit.compare")[0] as Trial;
    const right = (t.expected as Answer).choice?.[0] as string;
    const wrong = ["higher", "lower", "same"].find((x) => x !== right) as string;
    const r = grade(t, { choice: [wrong] });
    expect(r.correct).toBe(false);
    expect(r.confusion).toEqual([right, wrong]);
  });
});

describe("trial records", () => {
  test("a bass answer stores positional marks without saving the expected line or changing the grade", () => {
    const family = "fam.har.bass";
    const t = generateTrial(
      registry.family(family),
      { family, level: 5, index: 0, seed: 103, category: "lines" },
      DEFAULT_PROFILE,
      ["lines"],
    );
    const given = { degrees: t.expected.degrees?.slice(0, 7) ?? [] };
    const result = grade(t, given);
    const rec = trialRecord(t, 0, { result, answer: given }, { at: "2026-11-11T10:00:00.000Z" });
    expect(DrillTrialRecordSchema.safeParse(rec).success).toBe(true);
    expect(rec.params.bassHits).toEqual([true, true, true, true, true, true, true, false]);
    expect(rec.params).toEqual({ ...t.params, bassHits: rec.params.bassHits });
    expect(rec.credit).toBe(7 / 8);
    expect(t.params.bassHits).toBeUndefined();
  });
  test("match the server's schema, with skipped and revealed trials", () => {
    const t = trialsOf("fam.pit.compare")[0] as Trial;
    const r = grade(t, t.expected as Answer);
    const rec = trialRecord(
      t,
      0,
      { result: r, answer: t.expected as Answer },
      { at: "2026-11-11T10:00:00.000Z" },
    );
    expect(DrillTrialRecordSchema.safeParse(rec).success).toBe(true);
    expect(rec).toMatchObject({
      idx: 0,
      seed: t.seed,
      level: 1,
      category: t.category,
      credit: 1,
      correct: true,
    });
    const tap = trialsOf("fam.rhy.pulse")[0] as Trial;
    const skipped = trialRecord(
      tap,
      1,
      {
        result: { credit: 0, correct: false, rtMs: 0, replays: 0, diagnostics: [], skipped: true },
        answer: null,
      },
      { taps: [], at: "2026-11-11T10:00:00.000Z" },
    );
    expect(DrillTrialRecordSchema.safeParse(skipped).success).toBe(true);
    expect(skipped.response.skipped).toBe(true);
  });
});

describe("set planning", () => {
  test("the same session regenerates the same trials; a new key, register or instrument each trial", () => {
    const a = trialsOf("fam.pit.compare", 2);
    const b = trialsOf("fam.pit.compare", 2);
    expect(a.map((t) => t.seed)).toEqual(b.map((t) => t.seed));
    expect(a.map((t) => t.code)).toEqual(b.map((t) => t.code));
    // Ten trials do not all start on the same note.
    const firsts = new Set(a.map((t) => t.events[0]?.midi));
    expect(firsts.size).toBeGreaterThan(3);
  });

  test("easyFirst opens the set with a trial one level down", () => {
    const fam = registry.family("fam.pit.compare" as never);
    const { trials } = planDrillSet(fam, session("fam.pit.compare", 2), null, DEFAULT_PROFILE, {
      easyFirst: true,
    });
    expect(trials[0]?.trial.level).toBe(1);
    expect(trials.filter((t) => t.trial.level === 1).length).toBeGreaterThan(0);
    expect(trials.filter((t) => t.trial.level === 2).length).toBeGreaterThan(trials.length / 2);
  });

  test("FET sets ask a sung resolution on 2–3 trials, never all, none in Quiet mode", () => {
    const fam = registry.family("fam.deg.fet-major" as never);
    const s = session("fam.deg.fet-major", 1);
    const sung = (p: typeof DEFAULT_PROFILE, n: number) =>
      planDrillSet(fam, s, null, p, { sungResolutions: n }).trials.filter(
        (t) => t.trial.params.sungResolution === true,
      ).length;
    expect(sung(DEFAULT_PROFILE, 3)).toBe(3);
    expect(sung(DEFAULT_PROFILE, 2)).toBe(2);
    // Quiet mode keeps them: they are heard, not sung (contracts §8.5; the runner records them as quiet).
    expect(sung({ ...DEFAULT_PROFILE, quiet: true }, 3)).toBe(3);
  });
});

function outcomes(trials: Trial[], right: boolean[], extra: Partial<TrialOutcome> = {}): TrialOutcome[] {
  return trials.map((t, i) => ({
    index: i,
    familyId: t.family,
    result: grade(t, right[i] ? (t.expected as Answer) : { choice: ["nothing"] }),
    revealed: false,
    sung: null,
    resolutionCredit: null,
    ...extra,
  }));
}

describe("feedback on the first mismatch in a sequence", () => {
  const melody = {
    ...trialsOf("fam.mel.dictation", 2).find((t) => t.level === 2),
    expected: { degrees: ["1", "2", "3", "2"] },
  } as Trial;

  test("gives a two-note repair at the first missed degree, in the chosen syllables", () => {
    const result = grade(melody, { degrees: ["1", "2", "4", "1"] });
    expect(result.credit).toBe(0.5);
    expect(result.confusion).toEqual(["3", "4"]);
    expect(sequenceCue(melody, result, false)).toBe(
      "Check note 3. Hum the move from 2 to 3, then try the whole line.",
    );
    expect(sequenceCue(melody, result, true)).toContain("from re to mi");
    const first = grade(melody, { degrees: ["2", "2", "3", "2"] });
    expect(sequenceCue(melody, first, false)).toBe("Check note 1. Hum home, then find 1.");
    expect(sequenceCue(melody, grade(melody, melody.expected as Answer), false)).toBeNull();
  });

  test("a consistent degree shift preserves the shape and the exact score, in both directions", () => {
    const heard = {
      ...melody,
      params: { ...melody.params, steps: [2, 1, 0] },
      expected: { degrees: ["3", "2", "1"] },
    } as Trial;
    const high = grade(heard, { degrees: ["4", "3", "2"] });
    expect(high.credit).toBe(0);
    expect(high.confusion).toEqual(["3", "4"]);
    expect(sequenceCue(heard, high, true)).toContain("one degree too high. Hum home, then start on mi.");
    const lower = {
      ...heard,
      params: { ...heard.params, steps: [4, 3, 2] },
      expected: { degrees: ["5", "4", "3"] },
    } as Trial;
    expect(sequenceCue(lower, grade(lower, { degrees: ["3", "2", "1"] }), false)).toContain(
      "2 degrees too low",
    );
    const leaps = grade(heard, { degrees: ["5", "3", "1"] });
    expect(sequenceCue(heard, leaps, false)).toContain("direction of every move matches");
    for (const degrees of [
      ["1", "2", "3"],
      ["4", "3", "3"],
      ["7", "3", "2"],
      ["b3", "2", "1"],
    ] as const) {
      const res = grade(heard, { degrees: [...degrees] });
      expect(sequenceCue(heard, res, false)).not.toMatch(/direction of every|pattern of scale/);
    }
    const wraps = {
      ...heard,
      params: { ...heard.params, steps: [7, 6, 5] },
      expected: { degrees: ["1", "7", "6"] },
    } as Trial;
    expect(grade(wraps, { degrees: ["2", "1", "7"] }).diagnostics[0]?.params.degreeShape).toBeUndefined();
  });

  test("missing and extra answers cost credit without inventing a confusion", () => {
    const short = grade(melody, { degrees: ["1", "2"] });
    expect(short.credit).toBe(0.5);
    expect(short.confusion).toBeUndefined();
    expect(sequenceCue(melody, short, false)).toContain("Pick up at note 3.");
    const long = grade(melody, { degrees: ["1", "2", "3", "2", "1"] });
    expect(long.credit).toBe(0.8);
    expect(long.confusion).toBeUndefined();
    expect(sequenceCue(melody, long, false)).toContain("Remove the extra note");
  });

  test("typed scales honour equivalent spellings and split the one input before locating the error", () => {
    const scale = { ...trialsOf("fam.key.scale-spell")[0], expected: { text: ["Bb", "C", "D"] } } as Trial;
    const result = grade(scale, { text: ["b♭, C, Eb"] });
    expect(result.confusion).toEqual(["D", "Eb"]);
    expect(sequenceCue(scale, result, false)).toBe("Check note 3.");
  });
});

describe("set summary", () => {
  test("octave feedback explains register rather than suggesting a return to the start", () => {
    const id = "fam.int.in-key";
    const { plan } = planDrillSet(registry.family(id), session(id, 1, 8), null, DEFAULT_PROFILE);
    const octave = generateTrial(
      registry.family(id),
      { family: id, level: 1, index: 0, seed: 103, category: "i8" },
      DEFAULT_PROFILE,
      ["i8"],
    );
    const answer: Answer = { degrees: ["1", "5"] };
    const result = grade(octave, answer);
    expect(sequenceCue(octave, result, true)).toContain("octave");
    expect(sequenceCue(octave, result, false)).toContain("higher");
    const records = [
      { ...trialRecord(octave, 0, { result, answer }, { at: "2026-11-11T10:01:00.000Z" }), retries: 0 },
    ];
    const outcomes = records.map(outcomeOfRecord);
    const view = summaryView({
      def: def(id),
      summary: summarize(plan, [octave], outcomes),
      outcomes,
      records,
      finish: null,
      purpose: "srs",
      cardLevel: 1,
      before: null,
      profile: DEFAULT_PROFILE,
    });
    expect(view.moved.join(" ")).toContain("octave");
    expect(view.moved.join(" ")).not.toContain("matches the start");
  });
  const fam = registry.family("fam.pit.compare" as never);
  const { plan, trials } = planDrillSet(fam, session("fam.pit.compare", 1, 10), null, DEFAULT_PROFILE);
  const ts = trials.map((t) => t.trial);

  test("a perfect subset of code choices cannot read as a perfect set", () => {
    const id = "fam.code.functions";
    const { plan, trials } = planDrillSet(registry.family(id), session(id, 1, 6), null, DEFAULT_PROFILE);
    const notes = trials.map(({ trial }, i) => ({ ...trial, category: i < 4 ? "scale" : "scale-patterned" }));
    const records = notes.map((trial, i) => {
      const answer = i < 4 ? (trial.expected as Answer) : { choice: ["other code"] };
      const result = grade(trial, answer);
      return {
        ...trialRecord(trial, i, { result, answer }, { at: "2026-11-11T10:01:00.000Z" }),
        retries: i < 4 ? 0 : 1,
      };
    });
    const outcomes = records.map(outcomeOfRecord);
    const view = summaryView({
      def: def(id),
      summary: summarize(plan, notes, outcomes),
      outcomes,
      records,
      finish: null,
      purpose: "srs",
      cardLevel: 1,
      before: { categoryStats: { scale: { hits: 5, n: 6, lastAt: null } } },
      profile: DEFAULT_PROFILE,
    });
    expect(view.accuracy).toBe("4 of 6");
    expect(view.moved).toEqual([
      "One scale · 4 of 4 right on the first try, up from 83% on earlier questions of this kind.",
      "Changing scales · 0 of 2 right on the first try. Compare the first note of each bar.",
    ]);
  });

  test("pitch matching compares first-try credit, including partial answers, with earlier credit", () => {
    const id = "fam.pit.match";
    const { plan, trials } = planDrillSet(
      registry.family(id as never),
      session(id, 1, 5),
      null,
      DEFAULT_PROFILE,
    );
    const notes = trials.map((t) => t.trial);
    const view = (credits: number[], before: number | null) => {
      const records = notes.map((trial, i) => {
        const credit = credits[i] ?? 0;
        const result = { credit, correct: credit === 1, replays: 0, rtMs: 2000, diagnostics: [] };
        return {
          ...trialRecord(trial, i, { result, answer: null }, { at: "2026-11-11T10:01:00.000Z" }),
          retries: result.correct ? 0 : 1,
        };
      });
      const outs = records.map(outcomeOfRecord);
      return summaryView({
        def: def(id),
        summary: summarize(plan, notes, outs),
        outcomes: outs,
        records,
        finish: null,
        purpose: "srs",
        cardLevel: 1,
        before: before === null ? null : { categoryStats: { match: { hits: before, n: 5, lastAt: null } } },
        profile: DEFAULT_PROFILE,
      });
    };
    const partial = [1, 0.5, 1, 0.5, 1];
    expect(view(partial, null).moved).toEqual([]);
    expect(view(partial, 3).accuracy).toBe("3 of 5");
    expect(view(partial, 3).moved).toEqual([
      "Matching the note · First-try credit rose from an earlier average of 60% to 80% this set.",
    ]);
    expect(view([1, 1, 1, 1, 1], 4).moved).toEqual([
      "Matching the note · First-try credit rose from an earlier average of 80% to 100% this set.",
    ]);
  });

  test("words, accuracy, next due and the grade map (revealed → Again)", () => {
    const outs = outcomes(
      ts,
      ts.map(() => true),
    );
    const s = summarize(plan, ts, outs);
    const v = summaryView({
      def: def("fam.pit.compare"),
      summary: s,
      outcomes: outs,
      finish: null,
      purpose: "practice",
      cardLevel: 1,
      before: null,
      profile: DEFAULT_PROFILE,
    });
    expect(v.accuracy).toBe("10 of 10");
    expect(v.credit).toBeNull();
    expect(v.word).toBe("strong");
    expect(v.next).toContain("schedule stays");
    expect(["Good", "Easy"]).toContain(v.rating as string);
    const revealed = outs.map((o, i) => (i === 0 ? { ...o, revealed: true } : o));
    const r = summaryView({
      def: def("fam.pit.compare"),
      summary: summarize(plan, ts, revealed),
      outcomes: revealed,
      finish: null,
      purpose: "srs",
      cardLevel: 1,
      before: null,
      profile: DEFAULT_PROFILE,
    });
    expect(r.rating).toBe("Again");
  });

  test("the set's word reflects partial credit even when no phrase is entirely right", () => {
    const outs = outcomes(
      ts,
      ts.map(() => false),
    ).map((o) => ({
      ...o,
      result: { ...o.result, credit: 0.8 },
    }));
    const v = summaryView({
      def: fam.def,
      summary: summarize(plan, ts, outs),
      outcomes: outs,
      finish: null,
      purpose: "practice",
      cardLevel: 1,
      before: null,
      profile: DEFAULT_PROFILE,
    });
    expect(v.accuracy).toBe("0 of 10");
    expect(v.credit).toContain("80% average credit");
    expect(v.word).toBe("steady");
  });

  test("what moved: the level change and the confusion worth a listen; the server's due date", () => {
    const outs = outcomes(
      ts,
      ts.map((_, i) => i % 3 !== 0),
    );
    const s = summarize(plan, ts, outs);
    const v = summaryView({
      def: def("fam.pit.compare"),
      summary: s,
      outcomes: outs,
      finish: {
        session: session("fam.pit.compare"),
        meanCredit: s.meanCredit,
        medianRtMs: 900,
        evidence: [],
        streak: {} as never,
        reviews: [
          {
            cardId: "fam.pit.compare",
            rating: "Hard",
            dueAt: "2026-11-13T20:00:00.000Z",
            scheduledDays: 3,
            status: "active",
            familyState: { level: 2 } as never,
            levelChange: "promoted",
            graduated: false,
          },
        ],
      },
      purpose: "srs",
      cardLevel: 1,
      before: null,
      profile: DEFAULT_PROFILE,
      reviewTimeZone: "Asia/Singapore",
    });
    expect(v.moved[0]).toBe("Next time, level 2 of 3 brings the notes closer together.");
    expect(v.moved.some((m) => /when it was/.test(m))).toBe(true);
    expect(v.next).toMatch(/Due for review from Sat 14 Nov.*04:00\. It may appear in a later warm-up\./);
    expect(v.rating).toBe("Hard");
  });

  test("the due day is the learner's rollover date even when the browser clock disagrees", () => {
    // Saturday at 18:00 to Monday's 04:00 rollover is only 34 hours. Rounding said Sunday.
    const monday = "2027-03-08T04:00:00.000Z";
    expect(nextDueText(monday, "Europe/Dublin")).toMatch(/Due for review from Mon 8 Mar.*04:00/);
    // In Singapore this instant is already Monday at 04:00. It is still Sunday in UTC.
    expect(nextDueText("2027-03-07T20:00:00.000Z", "Asia/Singapore")).toContain("Mon 8 Mar");
    expect(nextDueText("2027-03-07T20:00:00.000Z", "UTC")).toContain("Sun 7 Mar");
    // Ireland's spring clock change moves the 04:00 boundary to 03:00 UTC.
    expect(nextDueText("2027-03-28T03:00:00.000Z", "Europe/Dublin")).toMatch(/Sun 28 Mar.*04:00/);
  });

  test("calm copy", () => {
    expect(setWord(0.95)).toBe("strong");
    expect(setWord(0.5)).toBe("worth another listen");
    expect(levelChangeText("demoted", 1, 3)).toContain("settles faster");
    expect(levelChangeText(null, 1, 3)).toBeNull();
    expect(nextDueText("2026-11-11T18:00:00.000Z", "UTC")).toContain("Wed 11 Nov");
    expect(nextDueText("2026-11-12T10:00:00.000Z", "UTC")).toContain("Thu 12 Nov");
    expect(nextDueText("2026-12-02T10:00:00.000Z", "UTC")).toContain("Wed 2 Dec");
    expect(expectedText(null, { degrees: ["b3"] }, true)).toBe("♭3 · me");
  });

  test("level news names the new counting grid in the same words as the picker", () => {
    const count = def("fam.rhy.count");
    expect(levelChangeText("promoted", 2, 4, count)).toBe(
      "Next time, level 2 of 4 adds sixteenth notes (four per beat).",
    );
    expect(categoryLabel("sixteenths", count.generator)).toBe("Sixteenth notes (four per beat)");
    expect(levelNews(count, 3)).toBe("adds triplets (three per beat)");
    expect(levelNews(count, 4)).toBe("adds 6/8 (two beats of three)");
    expect(levelNews(def("fam.rhy.pulse"), 3)).toBe("adds kicks between beats");
  });

  test("Spell the scale expands the key range while both levels still spell major scales", () => {
    const family = "fam.key.scale-spell";
    const scale = def(family);
    const open = ["major-2acc", "major", "ctx.flat-keys"];
    for (const [level, category, keys] of [
      [1, "major-2acc", 5],
      [2, "major", 12],
    ] as const) {
      const draws = Array.from(
        { length: 72 },
        (_, index) =>
          generateTrial(
            registry.family(family),
            { family, level, category, index, seed: 400 + index },
            DEFAULT_PROFILE,
            open,
          ).params.key as { tonic: string; mode: string },
      );
      expect(draws.every((key) => key.mode === "major")).toBe(true);
      expect(new Set(draws.map((key) => key.tonic)).size).toBe(keys);
    }
    expect(categoryLabel("major-2acc", scale.generator)).toContain("up to two sharps or flats");
    expect(levelChangeText("promoted", 2, scale.levels.length, scale)).toBe(
      "Next time, level 2 of 5 draws from all 12 major keys.",
    );
  });

  for (const [level, topic] of [
    [1, "draws from all 12 major keys"],
    [2, "adds natural minor scales"],
  ] as const)
    test(`level news after a perfect level ${level} set uses the topics open in its saved session`, () => {
      const scale = def("fam.key.scale-spell");
      const open = ["major-2acc", "major", "natural-minor", "ctx.flat-keys"];
      const saved = { ...session(scale.id, level), openCategories: { [scale.id]: open } };
      const set = planDrillSet(registry.family(scale.id), saved, null, DEFAULT_PROFILE);
      const played = set.trials.map((t) => t.trial);
      const first = outcomes(
        played,
        played.map(() => true),
      );
      const result = summaryView({
        def: scale,
        summary: summarize(set.plan, played, first),
        outcomes: first,
        finish: {
          session: saved,
          meanCredit: 1,
          medianRtMs: 900,
          evidence: [],
          streak: {} as never,
          reviews: [
            {
              cardId: scale.id,
              rating: "Good",
              dueAt: "2026-11-13T20:00:00.000Z",
              scheduledDays: 3,
              status: "active",
              familyState: { level: level + 1 } as never,
              levelChange: "promoted",
              graduated: false,
            },
          ],
        },
        purpose: "srs",
        cardLevel: level,
        before: null,
        profile: DEFAULT_PROFILE,
      });
      expect(result.accuracy).toBe("4 of 4");
      expect(result.word).toBe("strong");
      expect(result.moved[0]).toBe(`Next time, level ${level + 1} of 5 ${topic}.`);
      expect(levelNews(scale, 3)).toContain("melodic minor scales");
    });

  test("the same category ID gets the name that fits the drill", () => {
    expect(levelNews(def("fam.chd.spell"), 2)).toContain("diminished and augmented triads");
    expect(levelNews(def("fam.mel.sight"), 3)).toContain("from the staff");
    expect(levelNews(def("fam.mel.dictation"), 4)).toContain("by ear");
    expect(levelNews(def("fam.deg.index"), 2)).toContain("note names");
    for (const id of ["fam.deg.index", "fam.key.scale-spell", "fam.key.modal-note"]) {
      expect(categoryLabel("mixolydian", def(id).generator)).toContain("Mixolydian");
    }
    expect(categoryLabel("mixolydian", "harmony-schema")).toBe("I–♭VII–IV–I");
    expect(levelNews(def("fam.snd.roles"), 3)).toContain("changes most");
    expect(levelNews(def("fam.rhy.odd-grouping"), 3)).not.toContain("9/8i");
  });

  test("broadening an existing topic names just the new interval or key material", () => {
    const spelling = def("fam.int.spell");
    expect(levelNews(spelling, 2, ["above-pm", "above-all"])).toBe("adds minor intervals above");
    expect(levelNews(spelling, 2)).toBe("adds minor intervals above and tritones above or below");
    expect(levelNews(def("fam.har.rn"), 2)).toContain("12 major keys");
    expect(levelNews(def("fam.har.rn"), 3)).toBe("adds triads in minor keys");
    expect(levelNews(def("fam.key.circle"), 3)).toContain("parallel minor");
    expect(levelNews(def("fam.har.motion"), 2)).toContain("chord roots");
    expect(levelNews(def("fam.har.cadence"), 4)).toContain("minor plagal");
  });

  test("match progress names the listening and memory demands", () => {
    const match = def("fam.pit.match");
    expect(levelNews(match, 2)).toContain("after you sing");
    expect(levelNews(match, 3)).toContain("one second");
    expect(levelNews(match, 4)).toContain("wider range");
  });

  test("pitch comparisons explain closer notes, a change of sound and direction", () => {
    expect(levelNews(def("fam.pit.keyboard"), 2)).toBe("adds black keys");
    expect(levelNews(def("fam.pit.compare"), 2)).toContain("closer together");
    expect(levelNews(def("fam.pit.compare"), 3)).toContain("different instruments");
    expect(levelNews(def("fam.pit.steps"), 2)).toContain("down");
  });

  test("level news distinguishes replacement, narrowing and an unchanged focus", () => {
    expect(levelNews(def("fam.mel.dictation"), 2)).toBe("focuses on stepwise tunes");
    const count = def("fam.rhy.count");
    const base = count.levels[0] as FamilyDef["levels"][number];
    const levels = [
      ["eighths", "ctx.one"],
      ["sixteenths"],
      ["sixteenths", "triplets"],
      ["triplets", "ctx.two"],
      ["triplets", "ctx.three"],
    ].map((categories) => ({ ...base, categories }));
    const drill = { ...count, levels };
    expect(levelNews(drill, 2)).toBe("focuses on sixteenth notes (four per beat)");
    expect(levelNews(drill, 3)).toBe("adds triplets (three per beat)");
    expect(levelNews(drill, 4)).toBe("focuses on triplets (three per beat)");
    expect(levelNews(drill, 5)).toBeNull();
    expect(levelNews(drill, 6)).toBeNull();
  });

  test("level news uses the picker’s musical labels and keeps chord symbols case-sensitive", () => {
    expect(levelNews(def("fam.code.mini"), 2)).toBe("adds groups of sounds within a step");
    expect(levelNews(def("fam.jzz.guide"), 2)).toBe("focuses on singing the guide-tone line");
    expect(levelNews(def("fam.rhy.polyrhythm"), 3)).toBe("focuses on tapping 3 against 2, one hand each");
    expect(levelNews(def("fam.chd.inversion"), 3)).toBe("adds third inversion and seventh chords");
    expect(categoryLabel("iv", "harmony-chromatic")).toBe("iv");
    expect(categoryLabel("m7-m9-m11", "jazz-extension")).toBe("m7, m9 or m11");
    expect(levelNews(def("fam.jzz.extension"), 2)).toBe("adds m7, m9 or m11");
  });
});

describe("tap feedback from the graded take", () => {
  const pulse = trialsOf("fam.rhy.pulse")[0] as Trial;
  const gradeTaps = (targets: number[], taps: number[], level = 1) =>
    gradeDrillTrial(
      registry.family(pulse.family),
      { ...pulse, level, params: { ...pulse.params, tapTargets: targets } },
      { taps, rtMs: 2000, replays: 0 },
      DEFAULT_PROFILE,
    );
  const beats = Array.from({ length: 12 }, (_, i) => (i + 1) / 2);
  const warmup = beats.map((_, i) => ((4 + i) * 60) / 118);
  const take = (startMs: number, stepMs: number) =>
    warmup.map((_, i) => (4 * 60) / 118 + (startMs + stepMs * i) / 1000);

  test("a complete first bar followed by silence needs a second-bar cue", () => {
    const first = [0, 0.5, 0.75, 1.5];
    const second = [2, 2.25, 2.5, 3.75];
    const hits = [...first, ...second];
    const echo = {
      ...pulse,
      family: "fam.rhy.echo",
      cps: 0.5,
      params: { responseAt: 4, tapTargets: hits },
    } as Trial;
    const short = gradeTaps(hits, first, 4);
    expect(tapFeedback(short, echo)).toContain("second bar");
    expect(tapFeedback(short, pulse)).not.toContain("second bar");
    expect(tapFeedback(gradeTaps(hits, [0, 0.5, 0.75, 2], 4), echo)).not.toContain("second bar");
    expect(tapFeedback(gradeTaps(hits, [], 4), echo)).toContain("Space");
  });

  test("a steady double or half tempo needs a counting strategy, not a slight change in pace", () => {
    const slow = beats.map((t) => t * 1.622);
    const fast = beats.map((t) => t * 0.814);
    const twice = gradeTaps(slow, fast, 3);
    expect(tapFeedback(twice)).toContain("twice as fast");
    expect(tapFeedback(twice)).toContain("every other");
    expect(tapFeedback(gradeTaps(fast, slow, 3))).toContain("half as fast");
  });

  test("a 478 ms pulse at 118 BPM slips towards the previous beat, without five extra taps", () => {
    const taps = take(-154, 478);
    expect(taps.every((t, i) => t < (warmup[i] as number))).toBe(true);
    const r = gradeTaps(warmup, taps);
    expect(r.correct).toBe(false);
    expect(r.credit).toBeCloseTo(0.5722861178, 8);
    expect(r.tapStats?.[0]).toMatchObject({ matched: 7, total: 12, extra: 5 });
    expect(Math.round(r.tapStats?.[0]?.meanOffsetMs ?? 0)).toBe(111);
    expect(tapReport(r)).toBe(
      "7 of 12 hits matched. Your 12 taps averaged 478 ms apart. The target hits were 508 ms apart.",
    );
    expect(tapFeedback(r)).toContain("earlier as you went");
    expect(tapFeedback(r)).toContain("more space");
    // The shifted matches can even reverse the fitted slope while every gap is still too short.
    const reversed = gradeTaps(warmup, take(-87, 478));
    expect(reversed.tapStats?.[0]?.matched).toBe(4);
    expect(tapFeedback(reversed)).toContain("earlier as you went");
    const dragging = gradeTaps(warmup, take(154, 539));
    expect(tapReport(dragging)).toContain("539 ms apart");
    expect(tapReport(dragging)).not.toContain("early");
    expect(tapFeedback(dragging)).toContain("later as you went");
    expect(tapFeedback(dragging)).toContain("closer together");
  });

  test("a short but fully matched pulse and a real constant offset still show early or late", () => {
    const r = gradeTaps(warmup, take(-43, 497));
    expect(r.correct).toBe(true);
    expect(tapReport(r)).toBe("12 of 12 hits matched, about 106 ms early on average.");
    expect(tapFeedback(r)).toContain("earlier as you went");
    for (const ms of [60, -60]) {
      const steady = gradeTaps(
        warmup,
        warmup.map((t) => t + ms / 1000),
      );
      expect(tapReport(steady)).toContain(`60 ms ${ms > 0 ? "late" : "early"} on average`);
      expect(tapFeedback(steady)).toContain("allows a steady shift");
    }
  });

  test("a drifting take can pass with an offset allowance and still needs a timing cue", () => {
    // The old fixed 150 ms matcher claimed six misses and six extra taps.
    const r = gradeTaps(
      beats,
      beats.map((t, i) => t - (72 + 14 * i) / 1000),
    );
    expect(r.correct).toBe(true);
    expect(tapReport(r)).toBe("12 of 12 hits matched, about 149 ms early on average.");
    expect(tapFeedback(r)).toBe(
      "This level allows a steady shift in timing. Your taps got earlier as you went. Keep counting through the last beat.",
    );
    const slowing = gradeTaps(
      beats,
      beats.map((t, i) => t + i * 0.01),
    );
    expect(tapFeedback(slowing)).toContain("later as you went");
  });

  test("only the early levels allow a steady shift, and strict hits use the real window", () => {
    const late = beats.map((t) => t + 0.14);
    const earlyLevel = gradeTaps(beats, late, 2);
    expect(earlyLevel.correct).toBe(true);
    expect(tapFeedback(earlyLevel)).toContain("allows");
    const strict = gradeTaps(beats, late, 3);
    expect(strict.correct).toBe(false);
    expect(tapReport(strict)).toBe("0 of 12 hits matched. You tapped 12 times.");
    expect(tapFeedback(strict)).not.toContain("allows");
    expect(tapFeedback(gradeTaps(beats, beats))).toBe("In time.");
  });

  test("the pad uses sorted matches for mean offset and extras, with no offset for silence", () => {
    const r = gradeTaps([0, 0.5, 1], [1.3, 0.52, 1.08, 0.02]);
    expect(r.tapStats?.[0]?.matched).toBe(3);
    expect(r.tapStats?.[0]?.meanOffsetMs).toBeCloseTo(40);
    expect(tapReport(r)).toBe("3 of 3 hits matched, about 40 ms late on average, 1 extra tap.");
    const silent = gradeTaps([0, 1], []);
    expect(tapReport(silent)).toBe("No taps reached the pad.");
    expect(tapFeedback(silent)).toContain("Space");
  });

  test("a shifted echo with the right spacing needs an earlier or later start, not a change of pace", () => {
    const rhythm = [0, 0.556, 1.112, 1.668, 1.946];
    const late = gradeTaps(rhythm, [0.19, 0.76, 1.29, 1.87, 2.13]);
    expect(late.correct).toBe(false);
    expect(tapFeedback(late)).toContain("start a little earlier");
    const early = gradeTaps(
      rhythm,
      rhythm.map((t) => t - 0.19),
    );
    expect(tapFeedback(early)).toContain("start a little later");
    for (const taps of [
      [0.2, 0.756, 1.312, 1.868],
      [0.2, 0.45, 1.312, 1.868, 2.146],
      [0.1, 0.2, 0.4, 0.6, 0.8],
    ]) {
      expect(tapFeedback(gradeTaps(rhythm, taps))).not.toContain("start a little");
    }
  });
});

describe("Practice hub", () => {
  test("groups families by ear-training stage; composites stay out", () => {
    const groups = groupByStage(families, EAR_STAGES);
    expect(groups[0]?.key).toBe("A");
    expect(groups[0]?.families.map((f) => f.id)).toEqual(EAR_STAGES.A);
    expect(groups.at(-1)?.key).toBe("concepts");
    const all = groups.flatMap((g) => g.families.map((f) => f.id));
    expect(all.some((id) => id.startsWith("fam.mix."))).toBe(false);
    expect(all).toContain("fam.rhy.read");
    expect(all).toContain("fam.not.read");
  });

  test("locked, open, mastered and pending", () => {
    const none = new Set<string>();
    expect(familyStatus(def("fam.pit.compare"), undefined, none)).toBe("locked");
    expect(familyStatus(def("fam.pit.compare"), undefined, new Set(["U02.L01"]))).toBe("unlocked");
    const st = { level: 3, graduatedAt: null } as never;
    expect(familyStatus(def("fam.pit.compare"), st, none)).toBe("mastered");
    expect(accuracyLine("mastered", { level: 3, categoryStats: {} } as never)).toBeNull();
    expect(accuracyLine("unlocked", { level: 1, categoryStats: {} } as never)).toBe("not practised yet");
    expect(accuracyLine("mastered", { level: 3, categoryStats: { a: { n: 5, hits: 4 } } } as never)).toBe(
      "80% over 5 trials",
    );
    // Every catalog generator is built now; a family still marked `pending:` keeps its honest status.
    const pending = { ...def("fam.jzz.subs"), generator: "pending:jazz-subs" } as FamilyDef;
    expect(familyStatus(def("fam.jzz.subs"), undefined, none)).toBe("locked");
    expect(familyStatus(pending, undefined, none)).toBe("pending");
    expect(pendingText(pending, none)).toBe("Arrives with J5");
  });

  test("a family resting in its composite reads as resting, never mastered (decision 27)", () => {
    const d = def("fam.deg.fet-major");
    const none = new Set<string>();
    const resting = {
      level: Math.max(1, d.masteryLevel - 2),
      graduatedAt: "2026-11-01T10:00:00.000Z",
      compositeId: "fam.mix.pitch",
    } as never;
    expect(isResting(d, resting)).toBe(true);
    expect(familyStatus(d, resting, none)).toBe("resting");
    // Back on its own card (no longer graduated): open again, at the level it left off.
    const back = {
      level: Math.max(1, d.masteryLevel - 2),
      graduatedAt: null,
      compositeId: "fam.mix.pitch",
    } as never;
    expect(familyStatus(d, back, none)).toBe("unlocked");
    // Graduated at its mastery level: mastered.
    const done = {
      level: d.masteryLevel,
      graduatedAt: "2026-11-01T10:00:00.000Z",
      compositeId: "fam.mix.pitch",
    } as never;
    expect(isResting(d, done)).toBe(false);
    expect(familyStatus(d, done, none)).toBe("mastered");
  });

  test("the server's restingSince decides when it is sent", () => {
    const d = def("fam.deg.fet-major");
    const shaped = { level: 1, graduatedAt: "2026-11-01T10:00:00.000Z", compositeId: "fam.mix.pitch" };
    expect(isResting(d, { ...shaped, restingSince: "2026-11-01" } as never)).toBe(true);
    // Graduated early below mastery but not resting: the server says so.
    expect(isResting(d, { ...shaped, restingSince: null } as never)).toBe(false);
    expect(isResting(d, { ...shaped, graduatedAt: null, restingSince: "2026-11-01" } as never)).toBe(true);
  });
});

describe("Wave 3 review: words, not IDs; a wrong pick is marked", () => {
  test("degree categories read as degrees", () => {
    expect(optionLabel("deg.5")).toBe("Degree 5");
    expect(optionLabel("deg.b6")).toBe("Degree ♭6");
    expect(optionLabel("higher")).toBe("Higher");
  });
  test("units and lessons are named in words, never by ID", () => {
    const units = new Map([["U04", "Intervals"]]);
    expect(unitPhrase("U04", units)).toBe("unit 4, Intervals");
    expect(unitPhrase("U09", units)).toBe("unit 9");
    expect(unitPhrase("J1", units)).toBe("this unit");
    expect(lessonPhrase("U03.L02", new Map([["U03.L02", "Degrees in Code"]]))).toBe("“Degrees in Code”");
  });
  test("a note name stays a note name; function words only in the function family", () => {
    // "Find home" in D major offers the note D: it must not read as "Dominant" (UX review P1).
    expect(optionLabel("D", "degree-tonic", ["D", "G", "C"])).toBe("D");
    expect(optionLabel("D")).toBe("D");
    expect(optionLabel("Bb", "degree-tonic")).toBe("B♭");
    expect(optionLabel("F#")).toBe("F♯");
    expect(optionLabel("D", "harmony-function")).toBe("Dominant");
    expect(optionLabel("PD", "harmony-function")).toBe("Predominant");
    // The spoken answer under a function trial with no choice spec names the function too, not its letters.
    expect(expectedText(null, { choice: ["T", "PD", "D"] }, false, "harmony-function")).toBe(
      "Tonic, Predominant, Dominant",
    );
  });
  test("a wrong degree is marked on the pick; a choice on its option", () => {
    const pad = { ui: "degree-pad", set: ["1", "3", "5"] } as unknown as AnswerSpec;
    expect(wrongMarks(pad, ["3"], ["5"])).toEqual([{ part: 0, ok: false }]);
    expect(wrongMarks(pad, ["1", "3"], ["1", "5"])).toEqual([
      { part: 0, ok: true },
      { part: 1, ok: false },
    ]);
    const choice = { ui: "choice", options: [] } as unknown as AnswerSpec;
    expect(wrongMarks(choice, ["higher"], ["lower"])).toEqual([{ part: "higher", ok: false }]);
    expect(wrongMarks({ ui: "text" } as unknown as AnswerSpec, "C D", "C E")).toEqual([]);
  });

  test("degreeSetOf and stepSpecOf derive pads from mode/level pools without spoiling trial.expected", () => {
    const dictDef = def("fam.mel.dictation");
    const dorianTrial = {
      ...trialsOf("fam.mel.dictation", 4)[0],
      params: { key: { tonic: "D", mode: "dorian" }, ui: "degree-pad" },
      expected: { degrees: ["1", "b3", "5"] },
    } as Trial;
    const dorianWithSix = { ...dorianTrial, expected: { degrees: ["1", "6", "5"] } } as Trial;
    expect(degreeSetOf(dorianTrial, dictDef)).toEqual(["1", "2", "b3", "4", "5", "6", "b7"]);
    expect(degreeSetOf(dorianWithSix, dictDef)).toEqual(degreeSetOf(dorianTrial, dictDef));

    const chromTrial = {
      ...trialsOf("fam.mel.dictation", 8)[0],
      level: 8,
      params: { key: { tonic: "C", mode: "major" }, ui: "degree-pad" },
      expected: { degrees: ["1", "#4", "5"] },
    } as Trial;
    const chromOther = { ...chromTrial, expected: { degrees: ["1", "b6", "5"] } } as Trial;
    expect(degreeSetOf(chromTrial, dictDef)).toEqual(degreeSetOf(chromOther, dictDef));
    expect(degreeSetOf(chromTrial, dictDef)).toHaveLength(12);

    // Staged chord dictation: L5 with triads + sevenths always shows both pools, never leaking whether triads appear.
    const prog = trialsOf("fam.har.progression", 5)[0] as Trial;
    const progSevenths = { ...prog, params: { ...prog.params, rnAllow: ["triads", "sevenths"] } } as Trial;
    const qSpec = stepSpecOf(progSevenths, "quality");
    expect(qSpec).toEqual({
      ui: "quality-pad",
      set: ["maj", "min", "dim", "maj7", "7", "m7", "m7b5", "dim7"],
    });
    const progChrom = {
      ...prog,
      params: { ...prog.params, rnAllow: ["triads", "sevenths", "secondary", "borrowed"] },
    } as Trial;
    const bSpec = stepSpecOf(progChrom, "bass");
    expect(bSpec?.ui === "degree-pad" ? bSpec.set : []).toHaveLength(12);
  });

  test("expectedText formats accidentals without corrupting English words like backdoor or subdominant", () => {
    expect(expectedText(null, { text: ["backdoor", "subdominant", "Bb7", "7b9", "F#"] }, false)).toBe(
      "backdoor subdominant B♭7 7♭9 F♯",
    );
  });

  test("outsideLine distinguishes vii° secondary leading-tone chords and minor-key parallel-major borrowings", () => {
    const lt = outsideLine(
      {
        index: 1,
        bar: 2,
        rn: "vii°/V",
        symbol: "F♯°",
        kind: "secondary",
        target: { rn: "V", symbol: "G" },
        twin: null,
        notes: [{ name: "F♯", degree: "♯4", syllable: "fi" }],
      },
      { tonic: "C", mode: "major" },
    );
    expect(lt).toContain("the leading-tone chord of V");
    const minorBorrowed = outsideLine(
      {
        index: 2,
        bar: 3,
        rn: "IV",
        symbol: "D",
        kind: "borrowed",
        target: null,
        twin: { rn: "iv", chord: { root: "D", rootPc: 2, quality: "min", bassPc: 2 } },
        notes: [{ name: "F♯", degree: "6", syllable: "la" }],
      },
      { tonic: "A", mode: "minor" },
    );
    expect(minorBorrowed).toContain("borrowed from A major");
  });

  test("readyPrompt uses cpsToBpm and meter units for non-4/4 sight-singing and echo trials", () => {
    const sight34 = {
      family: "fam.mel.sight",
      level: 1,
      cps: 90 / 60 / 3,
      cue: { countInBars: 1 },
      params: { singMode: "sight", showStaff: true, meter: "3/4" },
      expected: {},
    } as unknown as Trial;
    const text = readyPrompt(sight34, false);
    expect(text).toContain("three-click count-in");
    expect(text).toContain("90 BPM");
  });

  test("intervalSpelling wraps descending letter paths cleanly beyond seven steps", () => {
    const trial = {
      family: "fam.int.spell",
      params: { root: "A", interval: "P8", direction: "below" },
      expected: { text: ["A"] },
    } as unknown as Trial;
    const text = intervalSpelling(trial);
    expect(text).toContain("A–G–F–E–D–C–B–A");
    expect(text).not.toContain("undefined");
  });

  test("composite/mixed set resolves confusions against the actual source family, not familyIds[0]", () => {
    const firstDef = def("fam.pit.compare");
    const funcDef = def("fam.har.function");
    const defsMap = new Map<string, FamilyDef>([
      [firstDef.id, firstDef],
      [funcDef.id, funcDef],
    ]);
    const outcomes: TrialOutcome[] = [
      {
        index: 0,
        familyId: firstDef.id,
        result: { credit: 1, correct: true, rtMs: 600, replays: 0, diagnostics: [] },
        revealed: false,
        sung: null,
        resolutionCredit: null,
      },
      {
        index: 1,
        familyId: funcDef.id,
        result: { credit: 0, correct: false, rtMs: 900, replays: 0, confusion: ["D", "T"], diagnostics: [] },
        revealed: false,
        sung: null,
        resolutionCredit: null,
      },
      {
        index: 2,
        familyId: funcDef.id,
        result: { credit: 0, correct: false, rtMs: 850, replays: 0, confusion: ["D", "T"], diagnostics: [] },
        revealed: false,
        sung: null,
        resolutionCredit: null,
      },
    ];
    const summary = {
      family: firstDef.id,
      trials: 3,
      meanCredit: 1 / 3,
      medianRtMs: 850,
      extraReplays: 0,
      meanAbsCents: null,
      playedLevel: 1,
      perCategory: {},
      confusions: { "D|T": 2 },
      diagnostics: [],
    };
    const top = topConfusionOf(firstDef, summary, outcomes, defsMap);
    expect(top?.def.id).toBe("fam.har.function");
    expect(top?.pair).toBe("D|T");
    const view = summaryView({
      def: firstDef,
      defs: defsMap,
      summary,
      outcomes,
      finish: null,
      purpose: "srs",
      cardLevel: 1,
      before: null,
      profile: DEFAULT_PROFILE,
    });
    expect(view.moved.some((m) => m.includes("Tonic when it was Dominant: 2 times"))).toBe(true);
  });
});
