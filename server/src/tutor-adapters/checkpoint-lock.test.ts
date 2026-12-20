// Active checkpoint lock (P1-4): while any checkpoint attempt has finishedAt === null, the tutor stays closed
// across every subject kind (general, lesson, sketch, capstone, finished drill, finished other checkpoint).
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { ContentIndex } from "../content/index.ts";
import { type Harness, harness } from "../testing/harness.ts";
import { LessonContextAdapter } from "./lessons.ts";

let h: Harness;
let adapter: LessonContextAdapter;

beforeEach(async () => {
  h = await harness();
  adapter = new LessonContextAdapter(new ContentIndex(h.server.deps.content.source), h.server.deps.repos);
});

afterEach(async () => {
  await h.close();
});

describe("active checkpoint locks the tutor across all subjects", () => {
  test("non-checkpoint subjects are locked while a checkpoint attempt is open and reopen after it finishes", async () => {
    const { checkpoints, srs } = h.server.deps.repos;
    const now = "2026-12-19T12:00:00.000Z";

    // Seed a finished drill so its subject would normally be open for debrief.
    srs.createDrill(
      {
        id: "drl_done",
        familyIds: ["fam.rhy.read"],
        setId: "set_done",
        sessionId: null,
        startedAt: now,
        finishedAt: null,
        purpose: "practice",
        levels: { "fam.rhy.read": 1 },
        openCategories: {},
        focus: {},
        trialsPlanned: 5,
      },
      null,
    );
    srs.finishDrill("drl_done", now, 5, 1);

    const subjects = [
      { subjectKind: "general", subjectId: "general" },
      { subjectKind: "lesson", subjectId: "U01.L02" },
      { subjectKind: "sketch", subjectId: "sk_1" },
      { subjectKind: "capstone", subjectId: "C0" },
      { subjectKind: "drill", subjectId: "drl_done" },
    ] as const;

    // Before any checkpoint starts, all non-checkpoint subjects are open.
    for (const ref of subjects) {
      expect((await adapter.subject(ref)).tutorOpen).toBe(true);
    }

    // Starting a checkpoint attempt locks EVERY subject kind (including non-checkpoint subjects).
    checkpoints.start("U01.CP", 1, now, []);
    for (const ref of [...subjects, { subjectKind: "checkpoint", subjectId: "U01.CP" } as const]) {
      const facts = await adapter.subject(ref);
      expect(facts.tutorOpen).toBe(false);
      expect(facts.closedReason).toContain("checkpoint");
    }

    // Finishing the checkpoint attempt reopens all subjects (and the checkpoint debrief).
    checkpoints.finish("U01.CP", 1, {
      finishedAt: now,
      score: 0.9,
      passed: true,
      softPass: false,
      perSkill: [],
      detail: null,
    });
    for (const ref of [...subjects, { subjectKind: "checkpoint", subjectId: "U01.CP" } as const]) {
      expect((await adapter.subject(ref)).tutorOpen).toBe(true);
    }
  });
});
