import { expect, test } from "bun:test";
import { prepareTurn } from "./prepare.ts";
import { parseTurnRequest } from "./request.ts";
import { makePorts } from "./testing/fakes.ts";
import { GRADE, LESSON_ID, MAKE_STEP, MAKE_STEP_ID, OPEN_FACTS, STEP_ID } from "./testing/fixtures.ts";
import { createToolSession } from "./tools/execute.ts";
import type { TurnRequest } from "./types.ts";

const request: TurnRequest = {
  thread: { subjectKind: "lesson", subjectId: LESSON_ID },
  kind: "chat",
  userText: "I used three notes to make the answer gentler. What should I listen for?",
  stepId: MAKE_STEP_ID,
  learnerCode: 'n("0 1 2 0").scale("D4:dorian")',
};
const rules = [
  { id: "degrees", label: "Three different degrees", required: true },
  { id: "space", label: "A rest at the end", required: false },
];
const shared = {
  ...GRADE,
  rubric: [
    { ruleId: "space", ok: false },
    { ruleId: "degrees", ok: true },
    { ruleId: "untrusted words", ok: true },
  ],
};

async function prepare(input: TurnRequest) {
  const ports = makePorts();
  ports.lessons.steps.set(MAKE_STEP_ID, { ...MAKE_STEP, rubric: rules });
  ports.lessons.facts.set("capstone:C1", {
    ...OPEN_FACTS,
    brief: { prompt: "Write a four-bar answer.", rubric: rules },
  });
  ports.progress.set(MAKE_STEP_ID, { rubricMet: [false, true], passed: true });
  ports.progress.set(STEP_ID, { rung: 2, matchedMistakes: ["melody.degree-off-by-one"] });
  const parsed = parseTurnRequest(input);
  if (!parsed.ok) throw Error(parsed.problems.join(" "));
  const prep = await prepareTurn(parsed.request, ports);
  const session = createToolSession({ ctx: prep.ctx, ports, emit: () => {} });
  const call = async (step?: string) => {
    const result = await session.execute(
      {
        id: step ?? "progress",
        name: step ? "get_lesson_context" : "get_learner_progress",
        input: step ? { lesson_id: LESSON_ID, step_id: step } : {},
      },
      new AbortController().signal,
    );
    expect(result.isError).toBeFalse();
    return JSON.parse(result.content);
  };
  return { ctx: prep.user.oakContext, call };
}

test("a private or edited Make does not acquire the previous rubric, even through a tool", async () => {
  for (const turn of [request, { ...request, learnerCode: "" }]) {
    const { ctx, call } = await prepare(turn);
    expect(ctx).toContain("Three different degrees (required): no check shared");
    expect(ctx).not.toContain("not met");
    expect(ctx).not.toContain("checker:");
    const make = await call(MAKE_STEP_ID);
    expect(make.step.rubric).toMatchObject([{ met: null }, { met: null }]);
    expect(make.step.passed).toBeTrue();
    expect((await call(STEP_ID)).step.known_mistakes).toEqual([]);
    expect((await call()).recent_feedback).toEqual([]);
  }
});

test("only the shared check supplies verdicts, by id and only for this step", async () => {
  const { ctx, call } = await prepare({ ...request, graderResult: shared });
  expect(ctx).toContain("Three different degrees (required): met");
  expect(ctx).toContain("A rest at the end (a suggestion, not a requirement): not met");
  expect(ctx).not.toContain("untrusted words");
  expect((await call(MAKE_STEP_ID)).step.rubric).toMatchObject([{ met: true }, { met: false }]);
  const other = (await call(STEP_ID)).step;
  expect(other.rubric).toMatchObject([{ met: null }, { met: null }]);
  expect(other.known_mistakes).toEqual([]);
  expect(other.rung).toBe(2);
  expect(other.solution).toBeNull();
});

test("a matching wrong variant needs a shared issue as well as an adequate server rung", async () => {
  const graded = { ...request, stepId: STEP_ID };
  const hidden = await prepare(graded);
  expect((await hidden.call(STEP_ID)).step.known_mistakes).toEqual([]);
  const shown = await prepare({
    ...graded,
    graderResult: {
      ...GRADE,
      issues: GRADE.issues.map((i) => ({ ...i, feedback: "melody.degree-off-by-one" })),
    },
  });
  const step = (await shown.call(STEP_ID)).step;
  expect(step.known_mistakes).toHaveLength(1);
  expect(step.known_mistakes[0].code).toBeUndefined();
  expect(step.solution).toBeNull();
});

test("a capstone chat can discuss the brief without manufacturing a verdict", async () => {
  const chat = {
    thread: { subjectKind: "capstone", subjectId: "C1" },
    kind: "chat",
    userText: request.userText,
  } as const;
  const hidden = await prepare(chat);
  expect(hidden.ctx).toContain("brief: Write a four-bar answer.");
  expect(hidden.ctx).toContain("no check shared for this draft");
  expect(hidden.ctx).not.toContain("not met");
  const current = await prepare({ ...chat, graderResult: shared });
  expect(current.ctx).toContain("Three different degrees (required): met");
  expect(current.ctx).not.toContain("untrusted words");
  const duplicate = await prepare({
    ...chat,
    graderResult: { ...shared, rubric: [...shared.rubric, { ruleId: "degrees", ok: false }] },
  });
  expect(duplicate.ctx).toContain("Three different degrees (required): no check shared");
});
