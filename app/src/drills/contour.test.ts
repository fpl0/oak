import { expect, test } from "bun:test";
import {
  createRegistry,
  DEFAULT_PROFILE,
  FAMILIES,
  generateSet,
  generateTrial,
  gradeTrial,
  listenBlock,
  planSet,
} from "@oak/drills";
import { promptOf } from "./copy.ts";
import { listenExampleLines, listenFor } from "./listen-for.ts";
import {
  answerOf,
  categoryLabel,
  choiceOptionsOf,
  expectedText,
  optionLabel,
  sequenceCue,
  surfaceOf,
} from "./model.ts";

const family = createRegistry(FAMILIES, []).family("fam.mel.dictation");
const open = family.def.categories.map((c) => c.id);
const ask = (seed: number) =>
  generateTrial(
    family,
    {
      family: family.def.id,
      index: 0,
      level: 1,
      category: "contour",
      seed,
    },
    DEFAULT_PROFILE,
    open,
  );

test("the four heard shapes have four fixed choices, with no correct-answer-only button", () => {
  const ids = ["up", "down", "arch", "valley"];
  const heard = new Set<string>();
  const shapes: Record<string, string> = { "+": "up", "-": "down", "+-": "arch", "-+": "valley" };
  for (let seed = 0; seed < 100; seed++) {
    const trial = ask(seed);
    const notes = trial.events.filter((e) => e.track === "mel").map((e) => Number(e.midi));
    const moves = notes.slice(1).map((n, i) => (n > Number(notes[i]) ? "+" : "-"));
    const shape = shapes[moves.filter((m, i) => moves[i - 1] !== m).join("")];
    if (!shape) throw new Error("Unanswerable shape");
    heard.add(shape);
    const surface = surfaceOf(trial, family.def);
    if (surface.kind !== "widget" || surface.spec.ui !== "choice") throw new Error("Expected choices");
    const { spec } = surface;
    expect(spec.options.map((op) => op.id)).toEqual(ids);
    expect(spec.options.map((op) => op.label)).toEqual([
      "Up all the way",
      "Down all the way",
      "Up, then down",
      "Down, then up",
    ]);
    expect(trial.params.options).toEqual(ids);
    const old = { ...trial, params: { ...trial.params, options: undefined } };
    expect(choiceOptionsOf(old, family.def)).toEqual(ids);
    for (const id of [...ids, "contour"]) {
      const answer = answerOf(spec, [id]);
      if (!answer) throw new Error("Missing response");
      const result = gradeTrial(family, trial, { answer, rtMs: 1800, replays: 0 }, DEFAULT_PROFILE);
      expect(result.correct).toBe(id === shape);
      expect(result.credit).toBe(id === shape ? 1 : 0);
    }
    expect(expectedText(spec, trial.expected)).toBe(spec.options.find((op) => op.id === shape)?.label ?? "");
  }
  expect(heard.size).toBe(4);
  expect(categoryLabel("contour", family.def.generator)).toBe("Melody shape");
});

test("the prompt separates the opening chords and a miss points to the audible turn or first move", () => {
  expect(listenFor(family.def, 1)).toMatch(/chords.*direction/i);
  for (let seed = 0; seed < 80; seed++) {
    const trial = ask(seed);
    expect(promptOf(trial, family.def)).toMatch(/after the chords/i);
    const notes = trial.events.filter((e) => e.track === "mel").map((e) => Number(e.midi));
    const up = Number(notes[1]) > Number(notes[0]);
    const turn = notes.findIndex((n, i) => i > 1 && n > Number(notes[i - 1]) !== up);
    for (const id of ["up", "down", "arch", "valley"]) {
      const result = gradeTrial(
        family,
        trial,
        { answer: { choice: [id] }, rtMs: 1200, replays: 0 },
        DEFAULT_PROFILE,
      );
      const tip = sequenceCue(trial, result, false);
      if (result.correct) expect(tip).toBeNull();
      else if ((id === "up" || id === "arch") !== up)
        expect(tip).toContain(`Note 2 is ${up ? "higher" : "lower"} than note 1`);
      else if (turn < 0) expect(tip).toContain(`each note is ${up ? "higher" : "lower"}`);
      else expect(tip).toContain(`note ${turn} to note ${turn + 1}`);
    }
  }
});

test("the introduction names each shape, contrasting a turn with straight movement", () => {
  for (let seed = 0; seed < 100; seed++) {
    const models = listenBlock(family, 1, seed, open);
    const ids = models.map((m) => m.caption);
    expect(new Set(ids).size).toBe(models.length);
    const captions = listenExampleLines(ids, family.def.id, family.def.generator);
    expect(captions.some((s) => /all the way/i.test(s))).toBe(true);
    expect(captions.some((s) => /then/i.test(s))).toBe(true);
    for (const [i, model] of models.entries()) {
      // The final four single notes follow the chords in the actual preview plan.
      const pitches = model.plan.events.slice(-4).map((e) => Number(e.value.note));
      const start = Number(pitches[1]) > Number(pitches[0]);
      const end = Number(pitches[3]) > Number(pitches[2]);
      expect(captions[i]).toContain(
        start ? (end ? "Up all the way" : "Up, then down") : end ? "Down, then up" : "Down all the way",
      );
    }
  }
});

test("short sets sample several shapes without making the fourth answer predictable", () => {
  const sizes = new Set<number>();
  const optionsAt = Array.from({ length: 4 }, () => new Set<string>());
  for (let seed = 0; seed < 100; seed++) {
    const plan = planSet(family, {
      family: family.def.id,
      setId: `synthetic-contour-${seed}`,
      level: 1,
      openCategories: open,
      categoryStats: {},
      blockedRemaining: 1,
      quiet: false,
    });
    const trials = generateSet(family, plan, DEFAULT_PROFILE, open);
    const choices = trials.map((t) => t.expected.choice?.[0] ?? "");
    const size = new Set(choices).size;
    expect(size).toBeGreaterThanOrEqual(3);
    sizes.add(size);
    choices.forEach((shape, i) => {
      optionsAt[i]?.add(shape);
    });
    const resumed = generateSet(family, plan, DEFAULT_PROFILE, open, {
      heard: [],
      answered: trials.slice(0, 3),
    });
    expect(resumed.map((t) => t.seed)).toEqual(trials.map((t) => t.seed));
  }
  expect(sizes).toEqual(new Set([3, 4]));
  expect(optionsAt.map((s) => s.size)).toEqual([4, 4, 4, 4]);
});

test("melodic level names and adjacent choice labels use learner-facing terms", () => {
  for (const level of family.def.levels)
    for (const id of level.categories) expect(categoryLabel(id, family.def.generator)).not.toBe(id);
  expect(optionLabel("passing", "melody-nct")).toBe("Passing tone");
  expect(optionLabel("neighbour", "melody-nct")).toBe("Neighbour tone");
  expect(optionLabel("appoggiatura", "melody-nct")).toBe("Appoggiatura");
  expect(optionLabel("suspension", "melody-nct")).toBe("Suspension");
});

test("a legacy run of repeated first answers survives reload and only the unasked question changes", () => {
  const plan = planSet(family, {
    family: family.def.id,
    setId: "old-contour",
    level: 1,
    openCategories: open,
    categoryStats: {},
    blockedRemaining: 1,
    quiet: false,
  });
  const answered = [ask(7)];
  for (let seed = 8; seed < 100 && answered.length < 3; seed++) {
    const trial = generateTrial(
      family,
      {
        family: family.def.id,
        index: answered.length,
        level: 1,
        category: "contour",
        seed,
      },
      DEFAULT_PROFILE,
      open,
      answered.at(-1),
    );
    if (trial.expected.choice?.[0] === answered[0]?.expected.choice?.[0]) answered.push(trial);
  }
  expect(answered).toHaveLength(3);
  const restored = generateSet(family, plan, DEFAULT_PROFILE, open, { heard: [], answered });
  expect(restored.slice(0, 3)).toEqual(answered);
  expect(restored[3]?.expected.choice).not.toEqual(answered[0]?.expected.choice);
});
