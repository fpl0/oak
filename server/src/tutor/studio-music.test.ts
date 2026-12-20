import { expect, test } from "bun:test";
import { parseTurnBody } from "./http/schemas.ts";
import { prepareTurn } from "./prepare.ts";
import { parseTurnRequest } from "./request.ts";
import { makePorts } from "./testing/fakes.ts";
import { LESSON_ID, OPEN_FACTS, SOLUTION_CODE, STEP_ID } from "./testing/fixtures.ts";
import { createToolSession } from "./tools/execute.ts";
import type { TurnRequest } from "./types.ts";

const thread = { subjectKind: "sketch", subjectId: "sk1" } as const;
const chat = { thread, kind: "chat", userText: "How do I count this?" } as const;
const code = 'mel: note("d4 a4")';
const music = { meter: "6/8", bpm: 72, key: { tonic: "D", mode: "dorian" } };
const request = { ...chat, learnerCode: code, studioMusic: music };
const saved = { meter: "3/4", key: "Eb minor", bpm: 96 };

test("the Studio turn and its tools share the live pulse, key and degree vocabulary", async () => {
  const ports = makePorts();
  ports.lessons.facts.set("sketch:sk1", { ...OPEN_FACTS, music: saved });
  const result = await prepareTurn(request, ports);
  expect(result.user.oakContext).toContain("key: D dorian · meter: 6/8 · bpm: 72");
  expect(result.user.oakContext).toContain("scale: dorian · degrees 1 2 b3 4 5 6 b7");
  expect(result.user.oakContext).not.toContain("Eb minor");
  const session = createToolSession({ ports, ctx: result.ctx, emit: () => {} });
  async function call(name: string, input: unknown) {
    const out = await session.execute({ id: name, name, input }, new AbortController().signal);
    expect(out.isError).toBeFalse();
    return JSON.parse(out.content);
  }
  await call("evaluate_strudel", { code, key: null, bars: 1, from_bar: 1 });
  await call("propose_code", {
    code,
    bars: 1,
    kind: "example",
    title: "Try this",
    explanation: "Tap the beat.",
  });
  expect(ports.grader.evaluated).toHaveLength(2);
  for (const ev of ports.grader.evaluated)
    expect(ev).toMatchObject({ meter: "6/8", key: "D dorian", defaultBpm: 72 });
  expect(ports.grader.evaluated.map((ev) => ev.origin)).toEqual(["learner", "tutor"]);
  await call("evaluate_strudel", { code: `${code} `, key: null, bars: 1, from_bar: 1 });
  expect(ports.grader.evaluated.at(-1)?.origin).toBe("tutor");
  await call("compare_haps", {
    learner_code: null,
    target: { kind: "code", ref: code },
    from_bar: 1,
    bars: 1,
    mode: "auto",
  });
  expect(ports.grader.compared[0]).toMatchObject({ meter: "6/8", key: "D dorian" });

  const other = await call("get_lesson_context", { lesson_id: LESSON_ID, step_id: STEP_ID });
  expect(other.step.solution).toBeNull();
  expect(JSON.stringify(other)).not.toContain(SOLUTION_CODE);
  expect(result.ctx.revealAllowed).toBeFalse();
});

test("a private chat has no saved defaults and a listening note still describes the save", async () => {
  const ports = makePorts();
  ports.lessons.facts.set("sketch:sk1", { ...OPEN_FACTS, music: saved });
  const hidden = await prepareTurn(chat, ports);
  expect(hidden.ctx.music).toBeUndefined();
  expect(hidden.user.oakContext).not.toContain("meter: 3/4");
  expect(hidden.user.oakContext).not.toContain("Eb minor");
  const note = await prepareTurn({ ...chat, kind: "listening", learnerCode: code }, ports);
  expect(note.ctx.music).toEqual(saved);
  expect(note.user.oakContext).toContain("key: Eb minor · meter: 3/4 · bpm: 96");
});

test("a forged draft cannot alter lessons, reviews, checks or a chat without code", async () => {
  const ports = makePorts();
  for (const patch of [
    { thread: { subjectKind: "lesson", subjectId: LESSON_ID } },
    { lessonId: LESSON_ID, stepId: STEP_ID },
    { stepId: STEP_ID },
    { kind: "hint", lessonId: LESSON_ID, stepId: STEP_ID },
    { kind: "review-capstone" },
    { kind: "review-transcription" },
    { kind: "listening" },
    { learnerCode: " " },
    { studioMusic: { ...music, key: { tonic: "F#", mode: "reveal" } } },
  ] satisfies Partial<TurnRequest>[]) {
    const forged = { ...request, ...patch };
    expect(parseTurnRequest(forged).ok).toBeFalse();
    await expect(prepareTurn(forged, ports)).rejects.toMatchObject({ kind: "bad_request" });
  }
  const { kind, ...body } = request;
  expect(parseTurnBody(kind, body)).toEqual({ ok: true, request });
  expect(parseTurnBody("listening", body).ok).toBeFalse();
  expect(ports.progress.advances).toHaveLength(0);
});
