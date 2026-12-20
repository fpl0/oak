import { beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import type { FamilyId, KeySpec, SessionId, Trial } from "@oak/api";
import { createRegistry, DECKS, FAMILIES, gradeTrial } from "@oak/drills";
import { evaluateForGrading, initRealm } from "@oak/grader";
import { courseGraph } from "../../../content/index.ts";
import { unlockedAt } from "../../../content/lib/course.ts";
import { toolbox } from "../../../content/toolbox.ts";
import { familyTrial, gradedLint, NEUTRAL_PROFILE } from "../lesson/grading.ts";
import { readCodeAnswer } from "./code-answer.ts";
import { expectedText, gradeDrillTrial, sequenceCue } from "./model.ts";
import { minePlan } from "./plans.ts";
import { expectedStaffValue, staffAnswer } from "./staff.ts";
import { bassLineTrialOf } from "./wave5.ts";

const registry = createRegistry(FAMILIES, DECKS);
setDefaultTimeout(30000);
beforeAll(async () => {
  await initRealm({ toolbox: [...toolbox], lockdown: false });
});

function trial(id: FamilyId, level: number, category: string, seed = 42) {
  return familyTrial(id, level, category, seed, NEUTRAL_PROFILE);
}
const lint = (id: SessionId, t: Trial) =>
  gradedLint({
    unlocked: unlockedAt(courseGraph(), toolbox, id),
    allowPreview: false,
    meter: "4/4",
    key: t.params.key as KeySpec,
  });
async function check(t: Trial, code: string, session?: SessionId, written = t) {
  const read = await readCodeAnswer(
    written,
    code,
    evaluateForGrading,
    session ? lint(session, written) : undefined,
  );
  if (!read.ok) throw Error(`${read.detail} ${code}`);
  const fam = registry.family(t.family);
  const response = { answer: { text: [code] }, rtMs: 4200, replays: 0, performed: read.performed };
  const r = gradeDrillTrial(fam, t, response, NEUTRAL_PROFILE);
  if (t === written) expect(gradeTrial(fam, t, response, NEUTRAL_PROFILE).credit).toBe(r.credit);
  return { ...r, ...read };
}
test("a written staff answer checks and plays its actual pitches, even after a transposition or a reversal", async () => {
  const t = trial("fam.not.read", 1, "treble");
  const code = String(t.params.answerCode);
  const exact = await check(t, code, "U02.CP");
  expect(exact.correct).toBe(true);
  const shifted = await check(t, `${code}.transpose(1)`, "U02.CP");
  expect(shifted.credit).toBe(0);
  expect(sequenceCue(t, shifted, false)).toContain("bar 1, beat 1");
  expect(shifted.notes.map((n) => n.midi)).toEqual(exact.notes.map((n) => n.midi + 1));
  expect(minePlan(t, shifted.notes).events.map((e) => e.value.note)).toEqual(
    shifted.performed.map((e) => e.midi),
  );
  expect((await check(t, `${code}.rev()`)).correct).toBe(false);
  expect((await check(t, `${code}.rev().rev()`)).correct).toBe(true);
  expect((await check(t, `${code}.gain(0)`)).credit).toBe(0);
  const reversed = await readCodeAnswer(t, `${code}.rev()`, evaluateForGrading, lint("U02.CP", t));
  expect(reversed.ok).toBe(false);
});
test("one- and two-bar writing keeps the audition window in cycles, with the opening cadence excluded", async () => {
  for (const [level, cat, unit] of [
    [4, "leaps", "U03.CP"],
    [5, "two-bars", "U07.CP"],
    [6, "nct", "U07.CP"],
  ] as const) {
    const t = trial("fam.mel.dictation", level, cat);
    const code = String(t.params.answerCode);
    const original = await check(t, code, unit);
    expect(original.correct).toBe(true);
    const slow = await check(t, `${code}.slow(2)`, unit);
    expect(slow.credit).toBeLessThan(1);
    expect(slow.notes.map((n) => n.t)).toEqual(
      original.notes.map((n) => 2 * n.t).filter((t0) => t0 < Number(t.params.answerBars)),
    );
    expect((await check(t, `${code}.slow(2).fast(2)`, unit)).correct).toBe(true);
    expect((await check(t, `${code}.transpose(2)`, unit)).credit).toBe(0);
    expect((await check(t, `// ${code}\nmel: note("~")`)).credit).toBe(0);
    expect((await readCodeAnswer(t, 'n("0 1 2 3")', evaluateForGrading)).ok).toBe(false);
  }
});
test("reading a bass line keeps the octave freedom but a transposed or stretched root is different", async () => {
  for (const category of ["minor", "lines"]) {
    const t = trial("fam.har.bass", 5, category, 77);
    const line = bassLineTrialOf(t) as Trial;
    const code = String(line.params.answerCode);
    const answer = (s: string) => check(t, s, undefined, line);
    expect((await answer(code)).correct).toBe(true);
    expect((await answer(`${code}.transpose(12)`)).correct).toBe(true);
    expect((await answer(`${code}.transpose(-1)`)).correct).toBe(false);
    expect((await answer(`${code}.slow(2)`)).correct).toBe(false);
  }
});
test("mini-notation retains bare patterns, named drums and their played onsets", async () => {
  for (const [level, category] of [
    [1, "seq"],
    [2, "sub"],
    [4, "alt"],
    [5, "stack"],
    [6, "euclid"],
    [6, "polymeter"],
  ] as const) {
    const t = Array.from({ length: 16 }, (_, i) => trial("fam.code.mini", level, category, i + 1)).find(
      (t) => t.params.ui === "code",
    ) as Trial;
    const bare = t.expected.text?.[0] as string;
    expect(expectedText({ ui: "code", starter: 's("")' }, t.expected)).toBe(bare);
    expect((await check(t, bare)).correct).toBe(true);
    const code = `s(${JSON.stringify(bare)})`;
    expect((await check(t, code)).correct).toBe(true);
    expect((await check(t, `${code}.gain(0)`)).credit).toBe(0);
    expect((await check(t, `${code}.fast(2)`)).correct).toBe(false);
  }
});
test("the bass can leave the scale at L6 without the starter signalling which chord is borrowed", async () => {
  const heard = new Set<string>();
  const fam = registry.family("fam.har.bass");
  for (const category of ["chromatic", "borrowed", "two-per-bar", "lines"]) {
    for (let seed = 1; seed <= 24; seed++) {
      const t = trial(fam.def.id, 6, category, seed);
      const line = bassLineTrialOf(t) as Trial;
      const starter = String(line.params.starter);
      expect(starter).toStartWith('note("<~ ~ ~ ~>").s(');
      expect((await check(t, starter, undefined, line)).credit).toBe(0);
      const read = await check(t, String(line.params.answerCode), undefined, line);
      expect(read.correct).toBe(true);
      expect(read.notes.map((e) => e.midi)).toEqual(
        t.events.filter((e) => e.track === "bass").map((e) => e.midi),
      );
      const fromStaff = staffAnswer(line, expectedStaffValue(line) as string);
      if (!fromStaff) throw Error("No usable staff response");
      expect(
        gradeDrillTrial(fam, t, { answer: fromStaff, rtMs: 4200, replays: 0 }, NEUTRAL_PROFILE).correct,
      ).toBe(true);
      for (const degree of t.expected.degrees ?? []) heard.add(degree);
    }
  }
  for (const d of ["b3", "b6", "b7"]) expect(heard.has(d)).toBe(true);
});
test("the rhythm grader also follows the actual onsets and ignores the choice of percussion", async () => {
  const t = trial("fam.rhy.dictation", 3, "sixteenths");
  expect((await check(t, t.code)).correct).toBe(true);
  expect((await check(t, `${t.code}.fast(2)`)).correct).toBe(false);
  expect((await check(t, `${t.code}.s("hh")`)).correct).toBe(true);
});
