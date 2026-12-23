import { describe, expect, mock, test } from "bun:test";
import type { Exercise, GradeResult, LessonDef, StepState } from "@oak/api";
import { QueryClient } from "@tanstack/react-query";

const apiCalls: { name: string; input: unknown }[] = [];
const interruptions: string[] = [];

mock.module(new URL("../lib/api.ts", import.meta.url).pathname, () => ({
  callApi: async (name: string, input?: unknown) => {
    apiCalls.push({ name, input });
    if (interruptions[0] === name) {
      interruptions.shift();
      throw new Error("Connection interrupted");
    }
    if (name === "steps.attempt") {
      return {
        attempt: { id: 42 },
        state: {
          stepId: "S1",
          attempts: 1,
          passed: true,
          rung: 0,
          seriesNo: 0,
          revealAvailable: false,
          practiceNext: false,
        } satisfies StepState,
        testedOut: [],
      };
    }
    if (name === "sketches.create") {
      return { sketch: { id: "sk-1", currentVersion: 1 } };
    }
    if (name === "lessons.complete") {
      return { completed: true, unlocks: [], milestone: null };
    }
    return {};
  },
}));

mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({}),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({}) },
  useContent: () => ({ data: undefined, isPending: false, isError: false }),
}));

mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  graderHost: async () => ({}),
  analyzeCode: async () => ({}),
  gradeInBrowser: async () => ({}),
  lintInBrowser: async () => ({ ok: true, locked: [], diagnostics: [] }),
  disposeGraderHost: async () => {},
}));

mock.module(new URL("../studio/piece-read.ts", import.meta.url).pathname, () => ({
  analysisForSave: async () => null,
}));

const { serverDeps } = await import("./server.ts");

const lesson: LessonDef = {
  id: "U05.L07",
  version: 1,
  title: "Test lesson",
  unit: "U05",
  key: "C major",
  meter: "4/4",
  bpm: 100,
  steps: [
    {
      id: "S1",
      kind: "make",
      title: "Make",
      graded: true,
      ui: { panels: { roll: true, staff: false } },
      exercise: {
        id: "ex-1",
        version: 1,
        kind: "code-make",
        prompt: "Make",
        starter: 'note("c4")',
        bars: [1, 4],
        rubric: [],
        hints: null,
      } as unknown as Exercise,
    },
  ],
} as unknown as LessonDef;

const pass: GradeResult = {
  status: "pass",
  score: 1,
  checks: [],
  summary: "ok",
} as unknown as GradeResult;

describe("saving a lesson through an interruption", () => {
  const make = { stepId: "S1", code: 'note("c4")', title: "Beat", result: pass, tutorAssisted: false };
  const setup = (...fail: string[]) => {
    apiCalls.length = 0;
    interruptions.splice(0, interruptions.length, ...fail);
    let ms = 100;
    return serverDeps({
      qc: new QueryClient(),
      lesson,
      sessionId: () => null,
      splitPart: () => null,
      contentHash: "hash",
      activeMs: () => ++ms,
      band: () => null,
      ranOk: () => true,
      gradeMake: async () => pass,
    });
  };
  const calls = (name: string) => apiCalls.filter((x) => x.name === name).map((x) => x.input);

  test("a lost grade reply is retried once before completion, with exactly the same body", async () => {
    const deps = setup("steps.attempt");
    await deps.finish(make);
    const attempts = calls("steps.attempt");
    expect(attempts).toHaveLength(2);
    expect(attempts[1]).toEqual(attempts[0]);
    expect(apiCalls.at(-1)?.name).toBe("lessons.complete");
  });

  test("a failed grade keeps the sketch and holds completion until Save succeeds", async () => {
    const deps = setup("steps.attempt", "steps.attempt");
    await expect(deps.finish(make)).rejects.toThrow("confirm the grade");
    expect(calls("lessons.complete")).toHaveLength(0);
    await deps.finish(make);
    expect(calls("sketches.create")).toHaveLength(1);
    expect(calls("steps.attempt")[2]).toEqual(calls("steps.attempt")[0]);
    expect(calls("lessons.complete")).toHaveLength(1);
  });

  test("an unconfirmed sketch retries with its original key, then a new save gets a fresh key", async () => {
    const deps = setup("sketches.create");
    await expect(deps.finish(make)).rejects.toThrow();
    await deps.finish(make);
    await deps.finish(make);
    const [first, retry, next] = calls("sketches.create");
    expect(first).toMatchObject({ body: { idempotencyKey: expect.any(String) } });
    expect(retry).toEqual(first);
    expect(next).not.toEqual(first);
  });

  for (const part of ["A", null] as const) {
    test(`Quick sketch retries just the interrupted ${part ? "split" : "position"} write`, async () => {
      const endpoint = part ? "lessons.complete" : "lessons.position";
      const deps = setup(endpoint);
      const quick = { ...make, part, resumeStep: "S2" };
      await expect(deps.quickSketch(quick)).rejects.toThrow("in Studio");
      await deps.quickSketch(quick);
      expect(calls(endpoint)).toHaveLength(2);
      expect(calls("sketches.create")).toHaveLength(1);
      expect(calls("steps.attempt")).toHaveLength(0);
    });
  }
});

describe("serverDeps query invalidations", () => {
  test("postAttempt invalidates lessons.progress, skills.map, gates.voicing and voice.get", async () => {
    apiCalls.length = 0;
    const qc = new QueryClient();
    const invalidated: string[] = [];
    qc.invalidateQueries = ((opts?: { queryKey?: readonly unknown[] }) => {
      if (opts?.queryKey?.[0] === "api" && typeof opts.queryKey[1] === "string") {
        invalidated.push(opts.queryKey[1]);
      }
      return Promise.resolve();
    }) as QueryClient["invalidateQueries"];

    const deps = serverDeps({
      qc,
      lesson,
      sessionId: () => null,
      splitPart: () => null,
      contentHash: "hash",
      activeMs: () => 1000,
      band: () => null,
      ranOk: () => true,
      gradeMake: async () => pass,
    });

    await deps.postAttempt({
      stepId: "S1",
      exercise: lesson.steps[0]?.exercise as Exercise,
      seriesNo: 0,
      params: {},
      response: { code: 'note("c4")' },
      result: pass,
      extraReplays: 0,
      tutorAssisted: false,
      idempotencyKey: "k1",
    });

    expect(invalidated).toEqual(
      expect.arrayContaining(["lessons.progress", "skills.map", "gates.voicing", "voice.get"]),
    );
  });

  test("finish invalidates side lessons, goals, tracks, families, srs, terms, next unlocks and progress", async () => {
    apiCalls.length = 0;
    const qc = new QueryClient();
    const invalidated: string[] = [];
    qc.invalidateQueries = ((opts?: { queryKey?: readonly unknown[] }) => {
      if (opts?.queryKey?.[0] === "api" && typeof opts.queryKey[1] === "string") {
        invalidated.push(opts.queryKey[1]);
      }
      return Promise.resolve();
    }) as QueryClient["invalidateQueries"];

    const deps = serverDeps({
      qc,
      lesson,
      sessionId: () => null,
      splitPart: () => null,
      contentHash: "hash",
      activeMs: () => 1000,
      band: () => null,
      ranOk: () => true,
      gradeMake: async () => pass,
    });

    await deps.finish({
      stepId: "S1",
      code: 'note("c4")',
      title: "My make",
      result: pass,
      tutorAssisted: false,
    });

    expect(invalidated).toEqual(
      expect.arrayContaining([
        "lessons.progress",
        "skills.map",
        "unlocks.list",
        "unlocks.next",
        "cando.list",
        "ladder.get",
        "gym.plan",
        "ladder.songs",
        "session.today",
        "bootstrap",
        "sideLessons.list",
        "goals.list",
        "tracks.list",
        "families.list",
        "srs.due",
        "terms.introduced",
        "progress.get",
      ]),
    );
  });
});
