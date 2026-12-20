import { beforeAll, describe, expect, test } from "bun:test";
import type { LessonDef, SessionId } from "@oak/api";
import { evaluateForGrading, gradeExercise, initRealm } from "@oak/grader";
import { renderToStaticMarkup } from "react-dom/server";
import jazz from "../../../content/advanced/J3/L05/lesson.ts";
import ghost from "../../../content/advanced/R1/L03/lesson.ts";
import beat from "../../../content/core/U01/L01/lesson.ts";
import pitch from "../../../content/core/U02/L01/lesson.ts";
import echo from "../../../content/core/U02/L07/lesson.ts";
import answer from "../../../content/core/U07/L06/lesson.ts";
import { courseGraph } from "../../../content/index.ts";
import { unlockedAt } from "../../../content/lib/course.ts";
import { toolbox } from "../../../content/toolbox.ts";
import { type GraderDeps, gradeStep, NEUTRAL_PROFILE } from "./grading.ts";
import { MakeChecklist } from "./MakeChecklist.tsx";
import { type MakeChecklistModel, makeChecklist, makeStatus } from "./make-checklist.ts";

const deps: GraderDeps = {
  grade: gradeExercise,
  evaluate: (code, bars, meter) => evaluateForGrading(code, { mode: "lesson", bars, lint: null, meter }),
};

beforeAll(async () => {
  await initRealm({ toolbox: [...toolbox], lockdown: false });
});

function make(def: LessonDef) {
  const ex = def.steps.find((s) => s.kind === "make")?.exercise;
  if (ex?.kind !== "code-make") throw new Error(def.id);
  return ex;
}

async function check(def: LessonDef, input: { code: string } | "pass" | "fail", ex = make(def)) {
  const response = typeof input === "string" ? ex.tests.find((t) => t.expect === input)?.response : input;
  if (!response || !("code" in response)) throw new Error(def.id);
  const result = await gradeStep(
    deps,
    {
      ownerId: def.id,
      key: def.key,
      meter: def.meter,
      bpm: def.bpm,
      unlocked: unlockedAt(courseGraph(), toolbox, def.id as SessionId),
      allowPreview: false,
      profile: NEUTRAL_PROFILE,
      ...(def.swing ? { swing: def.swing } : {}),
      ...(def.pickup ? { pickup: def.pickup } : {}),
    },
    ex,
    { code: response.code },
    { params: {}, attemptNo: 1, rung: 0, extraReplays: 0 },
  );
  return { result, list: makeChecklist(ex, result) };
}

const html = (list: MakeChecklistModel, lesson = true) =>
  renderToStaticMarkup(<MakeChecklist list={list} lesson={lesson} tried unavailable={false} />);

describe("a Make is checked against its brief", () => {
  test("one bar of C at three heights meets U02.L01 without rests or a second bar", async () => {
    const { result, list } = await check(pitch, {
      code: 'setcpm(84/4)\nmel: note("c3 c4 c5 c4").s("piano")',
    });
    expect(result.status).toBe("pass");
    expect(list.state).toBe("met");
    expect(list.required.map((r) => [r.id, r.ok])).toEqual([["three-heights", true]]);
    expect(list.optional.filter((r) => !r.ok).map((r) => r.id)).toEqual(["space", "two-bars"]);
    expect(list.optional.find((r) => r.id === "comfortable")?.ok).toBe(true);
    const markup = html(list);
    expect(markup).toContain('aria-label="Required for the brief"');
    expect(markup).toContain('aria-label="Optional ideas"');
    expect(markup).toContain("Brief met.");
    expect(markup).not.toMatch(/not yet|still open/i);
    expect(markup).toContain('role="status"');
    expect(markup).toContain('aria-atomic="true"');
  });

  test("a required miss tells the learner what to change in the sound", async () => {
    const { list } = await check(pitch, "fail");
    expect(list.state).toBe("open");
    expect(makeStatus(list, true)).toContain("C sounds at 2 heights");
    expect(html(list).match(/still open/g)).toHaveLength(1);
    expect(makeStatus(list, false)).toContain("save a work in progress");
  });

  test("the previous pass cannot mask silence, a syntax error or an untouched starter", async () => {
    const silent = await check(pitch, { code: 'mel: note("~ ~ ~ ~").s("piano")' });
    expect(silent.list.state).toBe("silent");
    expect(makeStatus(silent.list, true)).toContain("silent");
    const broken = await check(pitch, { code: 'mel: note("' });
    expect(broken.list.state).toBe("error");
    expect(html(broken.list)).not.toContain("still open");
    // The real echo starter leaves space for the learner and no longer meets the brief.
    const emptyEcho = await check(echo, { code: make(echo).code.starter });
    expect(emptyEcho.list.state).toBe("open");
    // A playable starter that already satisfies every rule still needs an original change.
    const ex = make(pitch);
    const starter = 'setcpm(84/4)\nmel: note("c3 c4 c5 c4").s("piano")';
    const unchanged = await check(pitch, { code: starter }, { ...ex, code: { ...ex.code, starter } });
    expect(unchanged.list.required.every((r) => r.ok)).toBe(true);
    expect(unchanged.list.state).toBe("unchanged");
    expect(makeStatus(unchanged.list, true)).toContain("starter");
  });

  test("a blind checklist contains the brief but no verdict", () => {
    const markup = html(makeChecklist(make(beat), null), false);
    expect(markup).toContain("Required for the brief");
    expect(markup).not.toMatch(/data-ok|still open|Brief met|role="status"/);
  });

  for (const def of [beat, ghost, answer, jazz]) {
    test(`${def.id} follows the real grader even when an optional check goes the other way`, async () => {
      for (const expected of ["pass", "fail"] as const) {
        const { result, list } = await check(def, expected);
        expect(result.status).toBe(expected);
        expect(list.state).toBe(expected === "pass" ? "met" : "open");
        expect(list.required.map((r) => r.id)).toEqual(
          result.rubric?.filter((r) => r.required).map((r) => r.ruleId) ?? [],
        );
        expect(html(list).includes("Optional ideas")).toBe(list.optional.length > 0);
        if (expected === "pass" && (def === beat || def === ghost))
          expect(list.optional.some((r) => !r.ok)).toBe(true);
        if (expected === "fail" && def === answer)
          expect(makeStatus(list, true)).toContain("Begin the answer in bar 5");
      }
    });
  }
});
