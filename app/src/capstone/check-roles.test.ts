import { beforeAll, expect, test } from "bun:test";
import type { Exercise, Layer, RubricRule } from "@oak/content-kit";
import { gradeCapstone, initRealm } from "@oak/grader";
import { beyondBrief, checklistOf, readiness } from "./checklist.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

const parts = (min: number, ...roles: Layer[]): RubricRule => ({
  id: "parts",
  required: true,
  label: "Bring in the players",
  skills: [],
  rule: "tracks",
  min,
  roles,
});
const trio = parts(3, "drums", "bass", "melody");
const kit = parts(2, "drums");
const beat = 'kick: s("bd ~")\nsnare: s("~ cp")\nhats: s("oh*3")';
const low = 'bass: note("d2 a1")';
const tune = 'mel: note("a4 g4 d4")';
const pitched = `${low}\n${tune}`;

/** Grade just the synthetic role requirement so partial credit is directly observable. */
async function check(music: string, rule = trio, extra: RubricRule[] = []) {
  const exercise: Extract<Exercise, { kind: "compose-brief" }> = {
    id: "voices",
    version: 1,
    kind: "compose-brief",
    role: "capstone",
    prompt: "Choose your players.",
    brief: "Let the players take turns.",
    code: { starter: "" },
    rubric: [rule, ...extra],
    review: { tutor: "offer" },
    skills: [],
    hints: null,
    tests: [],
  };
  const result = await gradeCapstone({
    exercise,
    response: { code: `setcpm(96/4)\n${music}` },
    ctx: {
      exerciseGlobalId: "qa/voices",
      key: { tonic: "C", mode: "major" },
      meter: "4/4",
      bpm: 96,
      params: {},
      attemptNo: 1,
      firstAttempt: true,
      rung: 0,
      tutorHints: 0,
      extraReplays: 0,
      lint: { profile: "graded", unlocked: new Set(), allowPreview: false, meter: "4/4", key: null },
    },
  });
  const rows = checklistOf(exercise.rubric, result);
  const notes = beyondBrief(exercise.rubric, result, {
    bars: 1,
    tracks: music.split("\n").length,
    bpm: 96,
  });
  return { ...result, row: result.rubric?.[0], detail: rows[0]?.detail, ready: readiness(rows).ready, notes };
}

test("three separate drum lines are one role and cannot earn the credit for two missing players", async () => {
  const only = await check(beat);
  expect(only).toMatchObject({ status: "fail", ready: false, notes: [] });
  expect(only.detail).toMatch(/bass.*melody/);
  expect(only.row).toMatchObject({ ok: false, value: 1, target: 3 });
  expect(only.score).toBeCloseTo(1 / 3);
  const withoutBass = await check(`${beat}\n${tune}\nvox: note("f4")`);
  expect(withoutBass).toMatchObject({ status: "fail", ready: false, notes: [] });
  expect(withoutBass.score).toBeCloseTo(2 / 3);
});

test("splitting a kit across lines earns the same role count as a combined kit", async () => {
  for (const drums of [beat, 'drums: s("bd oh cp")']) {
    const piece = await check(`${drums}\n${pitched}`);
    expect(piece.status).toBe("pass");
    expect(piece.ready).toBe(true);
    expect(piece.notes).toEqual([]);
    expect(piece.row).toMatchObject({ ok: true, value: 3, target: 3 });
  }
});

test("missing and inaudible voices cannot hide behind extra drum labels", async () => {
  for (const line of [
    'mel: s("cp")',
    'mel: note("g4").s("bd")',
    `${tune}.gain(0)`,
    `${tune}.velocity(0)`,
    `${tune}.postgain(0)`,
    `${tune}.gain(.02)`,
    `_${tune}`,
  ]) {
    const piece = await check(`${beat}\n${low}\n${line}`);
    expect([line, piece.status, piece.ready]).toEqual([line, "fail", false]);
    expect(piece.score).toBeCloseTo(2 / 3);
  }
  const duplicate = await check(`${beat}\n${low}\n${low}`);
  expect(duplicate.status).not.toBe("pass");
  expect(duplicate.diagnostics.some((d) => d.id === "code.label-duplicate")).toBe(true);
});

test("naming a bare piano or drone drums does not add a percussion role", async () => {
  for (const sound of ["piano", "drone"]) {
    const piece = await check(`drums: s("${sound}")\n${pitched}`);
    expect([sound, piece.status]).toEqual([sound, "fail"]);
    expect(piece.score).toBeCloseTo(2 / 3);
    expect(piece.detail).toMatch(/drum|percussion/i);
  }
});

test("untuned sounds and a stopped piano sample cannot carry a tune by note labels alone", async () => {
  for (const effect of ['.s("white")', '.s("speech")', '.s("piano").speed(0)', '.s("guiro")']) {
    const piece = await check(`${beat}\n${pitched}${effect}`);
    expect([effect, piece.status]).toEqual([effect, "fail"]);
    expect(piece.score).toBeCloseTo(2 / 3);
  }
  for (const sound of ["sine", "piano", "plainlead", "wt_epiano"]) {
    const piece = await check(`${beat}\n${pitched}.s("${sound}")`);
    expect([sound, piece.status]).toEqual([sound, "pass"]);
  }
});

test("a missing harmony part stays missing even with other extra lines", async () => {
  const four = parts(4, "drums", "bass", "chords", "melody");
  const lines = `${beat}\n${pitched}\nmel2: note("d4 f4")`;
  const missing = await check(`${lines}\npad: note("d3")`, four);
  expect(missing.detail).toMatch(/no chord/i);
  expect(missing.score).toBeCloseTo(0.75);
  expect(missing.ready).toBe(false);
  const full = await check(`${lines}\nkeys: note("[d3,f3,a3]")`, four);
  expect(full.ready).toBe(true);
  expect(full.notes).toEqual([]);
  expect(full.row).toMatchObject({ ok: true, value: 4, target: 4 });
});

test("creative, numbered and automatic drum lines all count and can carry an onset requirement", async () => {
  const clap: RubricRule = {
    id: "clap",
    label: "Hear the clap",
    required: true,
    skills: [],
    rule: "onsets",
    track: "@drums",
    drum: "clap",
    contains: [[1, 2]],
    perBar: true,
  };
  for (const [lowName, highName] of [
    ["$", "$"],
    ["drums", "$"],
    ["kick", "drums2"],
    ["pulse", "reply"],
  ]) {
    const piece = await check(`${lowName}: s("bd ~")\n${highName}: s("~ cp")`, kit, [clap]);
    expect([lowName, highName, piece.status]).toEqual([lowName, highName, "pass"]);
    expect(piece.row).toMatchObject({ value: 2, target: 2 });
  }
  const inferred = await check('$: s("conga*3")\ngtr: note("d2 a1")\nhorns: note("a4 g4")');
  expect(inferred.status).toBe("pass");
  // Two independently sounding $ lines have their own track IDs, even when doubled.
  const unison = await check('$: s("cp")\n$: s("cp")', kit);
  expect(unison.row).toMatchObject({ ok: true, value: 2 });
  const muted = await check('$: s("cp")\n$: s("cp").gain(0)', kit);
  expect(muted.row).toMatchObject({ ok: false, value: 1 });
  const percussion = await check('$: s("brush:2")\n$: s("guiro")', kit);
  expect(percussion.row).toMatchObject({ ok: true, value: 2 });
  const secondMelody = await check(`${tune}\nmel2: note("f4 a4")`, parts(2, "melody"));
  expect(secondMelody.row).toMatchObject({ ok: true, value: 2 });
});

test("when the brief asks for drum lines, only additional playing drum lines earn praise", async () => {
  const two = 'kick: s("bd")\nhats: s("hh*4")';
  const exact = await check(`${two}\n${pitched}\nsnare: s("cp").gain(0)`, kit);
  expect(exact.status).toBe("pass");
  expect(exact.notes).toEqual([]);
  const extra = await check(`${beat}\n${pitched}`, kit);
  expect(extra.notes).toHaveLength(1);
  expect(extra.notes[0]).toMatch(/3 drum lines.*2/);
});
