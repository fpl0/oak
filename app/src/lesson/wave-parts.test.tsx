import { beforeAll, expect, test } from "bun:test";
import { gradeExercise, initRealm } from "@oak/grader";
import { renderToStaticMarkup } from "react-dom/server";
import lesson from "../../../content/advanced/A1/L01/lesson.ts";
import { MakeChecklist } from "./MakeChecklist.tsx";
import { makeChecklist, makeStatus } from "./make-checklist.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

function waveBrief() {
  const ex = lesson.steps.find((s) => s.kind === "make")?.exercise;
  if (ex?.kind !== "code-make") throw new Error("Missing wave brief");
  return ex;
}
const make = waveBrief();
const saw = '.s("sawtooth").partials([.8,.4])';
const table = '.s("wt_chip")';
const plain = '.s("sine")';
const hollow = '.s("square")';
const score = async (bass: string, lead: string, extra = "") => {
  const code = [
    "setcpm(93/4)",
    'drums: s("cp ~")',
    bass && `bass: note("a1 b1")${bass}`,
    lead && `mel: note("f4 a4 e4")${lead}`,
    extra,
  ]
    .filter(Boolean)
    .join("\n");
  const result = await gradeExercise({
    exercise: make,
    response: { code },
    ctx: {
      exerciseGlobalId: "qa/waves",
      mode: "lesson",
      key: lesson.key,
      meter: "4/4",
      bpm: 93,
      params: {},
      attemptNo: 1,
      firstAttempt: true,
      rung: 0,
      tutorHints: 0,
      extraReplays: 0,
      lint: { profile: "graded", unlocked: new Set(), allowPreview: false, meter: "4/4", key: null },
    },
  });
  const list = makeChecklist(make, result);
  return {
    status: result.status,
    list,
    progress: list.required.map((row) => row.ok),
    detail: makeStatus(list, true),
  };
};

test("the wave brief shows the two goals independently and keeps one required grade", async () => {
  expect(make.rubric.filter((r) => r.required)).toHaveLength(1);
  for (const [low, high] of [
    [saw, plain],
    [plain, saw],
  ] as const) {
    const piece = await score(low, high);
    expect(piece.status).toBe("fail");
    expect(piece.progress).toEqual([false, true]);
    expect(piece.detail).toContain(low === plain ? "bass" : "riff");
    const markup = renderToStaticMarkup(<MakeChecklist list={piece.list} tried lesson unavailable={false} />);
    expect(markup.match(/still open/g)).toHaveLength(1);
    expect(markup).toContain("partials");
  }
  const noList = await score(table, hollow);
  expect(noList.progress).toEqual([true, false]);
  expect(noList.detail).toContain("partials");
});

test("the wave brief hears only the active partials of the actual bass or riff", async () => {
  for (const pair of [
    [saw, table],
    [hollow, '.s("triangle").partials([1,0,.8])'],
    ['.s("saw").partials([0,.5,1])', hollow],
    ['.s("square").partials([1,1,1])', '.s("<wt_voice wt_epiano>")'],
  ] as const) {
    const piece = await score(pair[0], pair[1]);
    expect([pair, piece.status, piece.progress, piece.detail]).toMatchObject([
      pair,
      "pass",
      [true, true],
      expect.any(String),
    ]);
  }
  for (const wave of ["triangle", "square"]) {
    const piece = await score(`.s("${wave}").partials([1,1])`, table);
    expect(piece.status).toBe("fail");
    expect(piece.detail).toMatch(/odd.*1.*3/i);
  }
  for (const lead of [
    "",
    plain,
    '.s("wt_missing")',
    '.s("piano")',
    `${table}.gain(0)`,
    '.s("sawtooth").partials([1])',
    '.s("square").partials([0,1,0])',
  ]) {
    expect([lead, (await score(saw, lead)).status]).toEqual([lead, "fail"]);
  }
  for (const lead of [
    '.s("sawtooth").partials(5)',
    `${saw}.partials([1])`,
    `${hollow}.partials([1,0,0.000001])`,
    `${table}.partials([1,1])`,
    `${plain}.partials([1,1])`,
  ]) {
    expect([lead, (await score(table, lead)).status]).toEqual([lead, "fail"]);
  }
  expect((await score(hollow, table, `pad: note("d3")${saw}`)).status).toBe("fail");
});

test("the list editor accepts equivalent levels but cannot close the list and change the wave", async () => {
  const edit = lesson.steps.find((s) => s.exercise?.id === "build-a-sawtooth")?.exercise;
  if (edit?.kind !== "code-modify") throw new Error("Missing list editor");
  for (const [insert, status] of [
    ["1.0,1.00,1,0.0,0", "pass"],
    ["1,1,1,", "pass"],
    ["1,1,1,,", "fail"],
    ['1,1,1]).s("sine").partials([1', "fail"],
    ['1,1,1]).s("square").partials([1,1,1,1', "fail"],
  ] as const) {
    const result = await gradeExercise({
      exercise: edit,
      response: { code: edit.code.starter.replace(/⟪.*?⟫/, insert) },
      ctx: {
        exerciseGlobalId: "qa/list",
        mode: "lesson",
        key: lesson.key,
        meter: "4/4",
        bpm: lesson.bpm,
        params: {},
        attemptNo: 1,
        firstAttempt: true,
        rung: 0,
        tutorHints: 0,
        extraReplays: 0,
        lint: { profile: "graded", unlocked: new Set(), allowPreview: false, meter: "4/4", key: null },
      },
    });
    expect([insert, result.status]).toEqual([insert, status]);
  }
});
