// "Voice it by hand" (fam.chd.voice-lead, review finding D-02): the hand voice leading of U05.L07 S5 written again in
// review. Every test runs the real generator, seeded, and checks the drill's verdict against the grader's own
// `voicingGateCheck` with U05.L07 S5's rule, on the answer as headless Strudel plays it; chords come from @oak/theory.
import { describe, expect, test } from "bun:test";
import type { Answer, FamilyDef, KeySpec, Trial } from "@oak/content-kit";
import { voicingGateCheck } from "@oak/grader";
import { evalHeadless } from "@oak/grader/testing";
import { type ChordId, chordOfRoman, chordPcs, spellMidi } from "@oak/theory";
import U05L07 from "../../../content/core/U05/L07/lesson.ts";
import { defaultOrder } from "../../../content/syllabus.ts";
import { FAMILIES } from "./catalog/families.ts";
import { bindFamily, DEFAULT_PROFILE, generateTrial, maxOpenLevel, planSet } from "./engine.ts";
import { changeFaults, gradeVoiceLead, HAND_VOICED_RULE, smoothNext, smoothPaths } from "./gen/voicelead.ts";
import { keyAccidentals, mod } from "./kernel.ts";
import { trialSeed } from "./rng.ts";

const def = FAMILIES.find((f) => f.id === "fam.chd.voice-lead") as FamilyDef;
const allCats = def.categories.map((c) => c.id);
const rank = (id: string): number => {
  const i = defaultOrder.indexOf(id as never);
  return i < 0 ? Number.POSITIVE_INFINITY : i;
};
function stateAt(lesson: string) {
  const open = def.categories.filter((c) => rank(c.unlockAt) <= rank(lesson)).map((c) => c.id);
  const completed = defaultOrder.slice(0, rank(lesson) + 1) as string[];
  return { open, maxLevel: maxOpenLevel(def, open, completed) };
}
const trial = (level: number, category: string, i: number, tag = "vl") =>
  generateTrial(
    bindFamily(def),
    { index: i, family: def.id, level, category, seed: trialSeed(def.id, `${tag}-${level}-${category}`, i) },
    DEFAULT_PROFILE,
    allCats,
  ) as Trial<Answer>;
/** Every (level, category) pair of the ladder. */
const CASES: [number, string][] = [
  [1, "major"],
  [2, "major"],
  [3, "major"],
  [3, "minor"],
];
const SEEDS = Number(process.env.OAK_VL_SEEDS ?? 60);

const key = (t: Trial<Answer>) => t.params.key as KeySpec;
const rnsOf = (t: Trial<Answer>) => t.params.rns as string[];
const refOf = (t: Trial<Answer>) => t.params.reference as number[][];
const name = (t: Trial<Answer>) => (m: number) => spellMidi(m, { key: key(t) }).name.toLowerCase();
/** An answer line from voicings, in the trial's key: `chords: note("<[…] […]>").s("piano")`. */
const line = (t: Trial<Answer>, chords: readonly (readonly number[])[], each = (c: string) => c) =>
  `chords: note("<${chords.map((c) => each(`[${c.map(name(t)).join(",")}]`)).join(" ")}>").s("piano")`;
const grade = (t: Trial<Answer>, code: string) =>
  gradeVoiceLead(t, { answer: { text: [code] }, rtMs: 1000, replays: 0 });
const ids = (r: ReturnType<typeof grade>) => [...new Set(r.diagnostics.map((d) => d.id))];

/** U05.L07 S5's `hand-voiced` rule, as the lesson defines it. */
const S5_RULE = (() => {
  const ex = U05L07.steps.find((s) => s.id === "S5")?.exercise as unknown as {
    matcher: { of: { m: string; rules?: Record<string, unknown>[] }[] };
  };
  const rubric = ex.matcher.of.find((m) => m.m === "rubric");
  return rubric?.rules?.find((r) => r.id === "hand-voiced") as Record<string, unknown>;
})();

/**
 * The answer as Strudel plays it, one chord a bar, judged by the grader's `voicingGateCheck` with S5's fields (no
 * `loop`: the drill's progression does not return to its first chord), plus each bar's pitch classes.
 */
async function graderVerdict(t: Trial<Answer>, code: string) {
  const bars = rnsOf(t).length;
  const res = await evalHeadless(code, bars);
  expect(res.logs).toEqual([]);
  const chords = Array.from({ length: bars }, (_, b) =>
    res.events
      .filter((e) => e.onset === b && e.midi !== null)
      .map((e) => e.midi as number)
      .sort((x, y) => x - y),
  );
  const gate = voicingGateCheck(
    chords.map((voices, i) => ({ at: [i, 1] as [number, number], voices, ids: [] })),
    {
      maxMovePerVoice: S5_RULE.maxMovePerVoice as number,
      voices: S5_RULE.voices as number,
      commonTones: S5_RULE.commonTones as boolean,
      noCrossing: S5_RULE.noCrossing as boolean,
    },
    { meter: "4/4" },
    key(t),
  );
  const pcsRight = chords.every((c, i) => {
    const want = chordPcs(chordOfRoman(rnsOf(t)[i] as string, key(t)) as ChordId);
    const got = new Set(c.map((m) => mod(m, 12)));
    return got.size === want.length && want.every((pc) => got.has(pc));
  });
  return { chords, faults: gate.faults.map((f) => f.kind), pcsRight };
}

describe("fam.chd.voice-lead: hand voice leading written in review (U05.L07 S5)", () => {
  test("the drill grades with U05.L07 S5's rule: three voices, shared notes held, three half steps, no crossing", () => {
    expect(S5_RULE.rule).toBe("voice-leading");
    expect({
      maxMovePerVoice: S5_RULE.maxMovePerVoice,
      voices: S5_RULE.voices,
      commonTones: S5_RULE.commonTones,
      noCrossing: S5_RULE.noCrossing,
    }).toEqual({ ...HAND_VOICED_RULE });
  });

  test("opens at U05.L07 (the lesson of C05), in major keys; the minor key's i iv V from U10.L06", () => {
    expect(def.unlock.lesson).toBe("U05.L07");
    expect(def.kind).toBe("concept");
    expect(def.answer).toBe("code");
    expect(def.skills.map((s) => s.skill)).toEqual(["C05"]);
    expect(stateAt("U05.L06").open.filter((c) => !c.startsWith("ctx."))).toEqual([]);
    expect(stateAt("U05.L07").open.filter((c) => !c.startsWith("ctx."))).toEqual(["major"]);
    expect(stateAt("U05.L07").maxLevel).toBe(2);
    expect(stateAt("U10.L05").maxLevel).toBe(2);
    expect(stateAt("U10.L06").maxLevel).toBe(3);
    // U05.L07's gate step seeds it, as U06.L13 seeds the heard contrast.
    const s5 = U05L07.steps.find((s) => s.id === "S5")?.exercise?.srs ?? [];
    expect(s5.map((l) => `${l.family}:${l.mode}`)).toEqual(["fam.chd.voice-lead:seed"]);
  });

  for (const [level, category] of CASES)
    test(`L${level} ${category}: the reference passes, by the drill and by the grader's gate check on Strudel's events`, async () => {
      for (let i = 0; i < SEEDS; i++) {
        const t = trial(level, category, i);
        const rns = rnsOf(t);
        const where = [level, category, i, key(t).tonic, rns.join(" ")];
        // The progression: 3 chords at level 1, 4 at level 2, 3 or 4 at level 3; minor only in its category.
        expect([
          ...where,
          level === 1 ? rns.length === 3 : level === 2 ? rns.length === 4 : rns.length >= 3,
        ]).toEqual([...where, true]);
        expect([...where, key(t).mode]).toEqual([...where, category === "minor" ? "minor" : "major"]);
        // The starter is the given first chord and a rest for each chord to write.
        expect(String(t.params.starter)).toContain(
          `<[${(t.params.given as number[]).map(name(t)).join(",")}]`,
        );
        expect((String(t.params.starter).match(/~/g) ?? []).length).toBe(rns.length - 1);
        // The reference, written as the trial's own code, passes both readers.
        const code = t.code.split("\n").at(-1) as string;
        expect([...where, grade(t, code).correct]).toEqual([...where, true]);
        const g = await graderVerdict(t, code);
        expect([...where, g.faults, g.pcsRight]).toEqual([...where, [], true]);
        expect([...where, g.chords]).toEqual([...where, refOf(t)]);
      }
    }, 600_000);

  test("a leaping answer fails with the voice-leading reason: a voice moves more than three half steps", async () => {
    for (const [level, category] of CASES)
      for (let i = 0; i < 25; i++) {
        const t = trial(level, category, i, "leap");
        const ref = refOf(t);
        // The same chords, the top note of bar 2 an octave higher: its voice leaps 12 half steps.
        const leap = ref.map((c, k) => (k === 1 ? [...c.slice(0, -1), (c.at(-1) as number) + 12] : c));
        const r = grade(t, line(t, leap));
        const where = [level, category, i];
        expect([
          ...where,
          r.correct,
          ids(r).includes("harmony.voice-leap"),
          ids(r).includes("harmony.pcset"),
        ]).toEqual([...where, false, true, false]);
        const g = await graderVerdict(t, line(t, leap));
        expect([...where, g.faults.includes("voice-leap"), g.pcsRight]).toEqual([...where, true, true]);
      }
  }, 600_000);

  test("a shared note that moves fails with the common-tone reason, as the grader reads it", async () => {
    let found = 0;
    for (const [level, category] of CASES)
      for (let i = 0; i < 40; i++) {
        const t = trial(level, category, i, "common");
        const ref = refOf(t);
        // A voicing of bar 2 with the right notes that does not keep a note bar 1 shares with it in its place.
        const pcs = chordPcs(chordOfRoman(rnsOf(t)[1] as string, key(t)) as ChordId);
        const from = ref[0] as number[];
        const only: number[][] = [];
        const lo = Math.min(...from) - 3;
        for (let a = lo; a <= Math.max(...from) + 3; a++)
          for (let b = a + 1; b <= a + 12; b++)
            for (let c = b + 1; c <= b + 12; c++) {
              const v = [a, b, c];
              const got = new Set(v.map((m) => mod(m, 12)));
              if (got.size !== 3 || !pcs.every((pc) => got.has(pc))) continue;
              const kinds = changeFaults(from, v).map((f) => f.kind);
              if (kinds.includes("common-tone")) only.push(v);
            }
        // The fewest other faults first: a held note is rarely moved without a leap somewhere.
        const bad = only.sort((x, y) => changeFaults(from, x).length - changeFaults(from, y).length)[0];
        if (!bad) continue;
        found++;
        const answer = [from, bad, ...ref.slice(2)];
        const r = grade(t, line(t, answer));
        expect([level, category, i, r.correct, ids(r).includes("harmony.common-tone")]).toEqual([
          level,
          category,
          i,
          false,
          true,
        ]);
        const g = await graderVerdict(t, line(t, answer));
        expect([level, category, i, g.faults.includes("common-tone")]).toEqual([level, category, i, true]);
      }
    expect(found).toBeGreaterThan(40);
  }, 600_000);

  test("a wrong chord fails with the chord's notes, not the voice leading", () => {
    for (const [level, category] of CASES)
      for (let i = 0; i < 40; i++) {
        const t = trial(level, category, i, "wrong");
        const ref = refOf(t);
        const last = ref.length - 1;
        // The middle note of the last chord a half step up: a note outside the chord, still a step away.
        const wrong = ref.map((c, k) =>
          k === last ? [c[0] as number, (c[1] as number) + 1, c[2] as number] : c,
        );
        const r = grade(t, line(t, wrong));
        expect([level, category, i, r.correct, ids(r).includes("harmony.pcset")]).toEqual([
          level,
          category,
          i,
          false,
          true,
        ]);
        // A changed first chord fails too: it is given.
        const moved = [[...(ref[0] as number[]).slice(1), (ref[0]?.[0] as number) + 12], ...ref.slice(1)];
        expect(grade(t, line(t, moved)).correct).toBe(false);
      }
  });

  test("three other right answers pass: another smooth path, an octave higher, and other ways to write it", async () => {
    let otherPaths = 0;
    for (const [level, category] of CASES)
      for (let i = 0; i < 25; i++) {
        const t = trial(level, category, i, "right");
        const ref = refOf(t);
        const where = [level, category, i];
        // (1) Another voicing choice that keeps the rule (a different inversion of some chord), checked by the grader.
        const paths = smoothPaths(
          t.params.given as number[],
          ref.map((c) => [...new Set(c.map((m) => mod(m, 12)))]),
        );
        const other = paths.find((p) => p.some((c, k) => c.join() !== (ref[k] as number[]).join()));
        if (other) {
          otherPaths++;
          expect([...where, grade(t, line(t, other)).correct]).toEqual([...where, true]);
          const g = await graderVerdict(t, line(t, other));
          expect([...where, g.faults, g.pcsRight]).toEqual([...where, [], true]);
        }
        // (2) The whole answer an octave higher (or lower, when high): the rule reads motion, not register.
        const shift = Math.max(...ref.flat()) > 72 ? -12 : 12;
        const octave = ref.map((c) => c.map((m) => m + shift));
        expect([...where, grade(t, line(t, octave)).correct]).toEqual([...where, true]);
        expect([...where, (await graderVerdict(t, line(t, octave))).faults]).toEqual([...where, []]);
        // (3) Written other ways the editor plays the same: stacks top first, MIDI numbers, two hits a bar.
        const reversed = line(t, ref, (c) => `[${c.slice(1, -1).split(",").reverse().join(",")}]`);
        const numbers = `chords: note("<${ref.map((c) => `[${c.join(",")}]`).join(" ")}>").s("piano")`;
        const twice = line(t, ref, (c) => `[${c} ${c}]`);
        for (const code of [reversed, numbers, twice]) {
          expect([...where, code, grade(t, code).correct]).toEqual([...where, code, true]);
          const g = await graderVerdict(t, code);
          expect([...where, code, g.faults, g.pcsRight]).toEqual([...where, code, [], true]);
        }
      }
    expect(otherPaths).toBeGreaterThan(50);
  }, 600_000);

  test("keys: sharp and flat keys up to four accidentals, in both modes", () => {
    const seen = { major: new Set<number>(), minor: new Set<number>() };
    for (const [level, category] of CASES)
      for (let i = 0; i < 200; i++) {
        const t = trial(level, category, i, "keys");
        seen[key(t).mode as "major" | "minor"].add(keyAccidentals(key(t)));
      }
    for (const mode of ["major", "minor"] as const) {
      const acc = [...seen[mode]];
      expect([mode, Math.max(...acc.map(Math.abs))]).toEqual([mode, 4]);
      expect([mode, acc.some((a) => a > 0), acc.some((a) => a < 0), acc.includes(0)]).toEqual([
        mode,
        true,
        true,
        true,
      ]);
    }
  });

  test("every generated first chord has a smooth next chord, and the reference moves least", () => {
    for (const [level, category] of CASES)
      for (let i = 0; i < SEEDS; i++) {
        const t = trial(level, category, i, "least");
        const ref = refOf(t);
        const pcs = ref.map((c) => [...new Set(c.map((m) => mod(m, 12)))]);
        expect(smoothNext(ref[0] as number[], pcs[1] as number[]).length).toBeGreaterThan(0);
        const paths = smoothPaths(ref[0] as number[], pcs);
        expect(paths[0]).toEqual(ref);
      }
  });

  test("balanced: review sets at level 3 draw major and minor about equally, a set is 4 trials", () => {
    const runtime = bindFamily(def);
    const cats: string[] = [];
    const lengths: number[] = [];
    const { open } = stateAt("U10.L06");
    for (let s = 0; s < 400; s++) {
      const plan = planSet(runtime, {
        family: def.id,
        setId: `balance-${s}`,
        level: 3,
        openCategories: open,
        categoryStats: {},
        blockedRemaining: 0,
        quiet: false,
      });
      expect(plan.trials.length).toBe(4);
      for (const spec of plan.trials.filter((x) => x.level === 3)) {
        const t = generateTrial(runtime, spec, DEFAULT_PROFILE, open);
        cats.push(t.category);
        lengths.push(rnsOf(t as Trial<Answer>).length);
      }
    }
    const minor = cats.filter((c) => c === "minor").length / cats.length;
    expect(minor).toBeGreaterThan(0.35);
    expect(minor).toBeLessThan(0.65);
    const four = lengths.filter((n) => n === 4).length / lengths.length;
    expect(four).toBeGreaterThan(0.35);
    expect(four).toBeLessThan(0.65);
    // Before U10.L06 a set never asks for the minor key.
    const early = stateAt("U08.L01").open;
    for (let s = 0; s < 100; s++) {
      const plan = planSet(runtime, {
        family: def.id,
        setId: `early-${s}`,
        level: 2,
        openCategories: early,
        categoryStats: {},
        blockedRemaining: 0,
        quiet: false,
      });
      for (const spec of plan.trials) expect(spec.category).toBe("major");
    }
  });
});
