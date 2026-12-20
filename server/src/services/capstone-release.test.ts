import { beforeAll, describe, expect, test } from "bun:test";
import type { CapstoneDef, LessonId } from "@oak/content-kit";
import { loadContent } from "../content/loader.ts";
import type { ContentSource } from "../content/types.ts";
import { ApiError } from "../errors.ts";
import { CONTENT_DIR } from "../testing/course.ts";
import { gradeResult, type Harness, harness } from "../testing/harness.ts";
import { TRACK_ORDER } from "./track-plan.ts";

const NOW = "2027-06-15T12:00:00.000Z";
let full: ContentSource;
let withAc1Versions: ContentSource;
beforeAll(async () => {
  full = await loadContent({ contentDir: CONTENT_DIR });
  withAc1Versions = {
    ...full,
    capstones: full.capstones.map((c) =>
      c.id === "AC1" && c.versions === undefined
        ? ({
            ...c,
            versions: [
              { id: "a", label: "Version one", startsIn: "AC1.S1" },
              { id: "b", label: "Version two", startsIn: "AC1.S2" },
            ],
          } as CapstoneDef)
        : c,
    ),
  };
});

async function makeSketch(h: Harness, capstoneId: string, sessionId: string, code: string) {
  const res = await h.json<{ sketch: { id: string; currentVersion: number } }>("POST", "/api/sketches", {
    title: `${capstoneId} draft`,
    originKind: "capstone",
    originId: sessionId,
    sessionId: null,
    code,
    bpm: 100,
    meter: "4/4",
    key: { tonic: "C", mode: "major" },
    analysis: null,
    note: null,
    tutorAssisted: false,
    band: null,
    flags: { lockedTools: [], previewTools: [] },
    ranOk: true,
  });
  expect(res.status).toBe(200);
  return res.body.sketch;
}

async function addVersion(h: Harness, sketchId: string, code: string) {
  const res = await h.json<{ sketch: { id: string; currentVersion: number } }>(
    "POST",
    `/api/sketches/${sketchId}/versions`,
    {
      sessionId: null,
      code,
      bpm: 100,
      meter: "4/4",
      key: { tonic: "C", mode: "major" },
      analysis: null,
      note: null,
      tutorAssisted: false,
      band: null,
      flags: { lockedTools: [], previewTools: [] },
      ranOk: true,
    },
  );
  expect(res.status).toBe(200);
  return res.body.sketch.currentVersion;
}

function completeEverythingExcept(h: Harness, skip: Set<string>) {
  const { repos, content } = h.server.deps;
  for (const s of content.allLessons()) {
    const id = s.meta.id as string;
    if (skip.has(id)) continue;
    repos.lessons.saveProgress({
      lessonId: id as LessonId,
      status: "completed",
      currentStep: null,
      splitPart: null,
      startedAt: NOW,
      completedAt: NOW,
      bestScore: 1,
      completedVersion: 1,
      contentHash: "h",
      updatedAt: NOW,
    });
  }
  for (const cp of content.checkpoints()) {
    const id = cp.id as string;
    if (skip.has(id)) continue;
    repos.checkpoints.start(id, 1, NOW, []);
    repos.checkpoints.finish(id, 1, {
      finishedAt: NOW,
      score: 1,
      passed: true,
      softPass: false,
      perSkill: [],
      detail: { learnerDay: NOW.slice(0, 10) },
    });
  }
  for (const c of content.capstones()) {
    const id = c.id as string;
    if (skip.has(id)) continue;
    repos.capstones.save({
      capstoneId: id,
      status: "released",
      sessions: content.capstoneSessionIds(id),
      sketchId: null,
      trackId: null,
      flavour: null,
      lastResult: gradeResult({ exerciseId: `${id}/brief`, mode: "capstone" }),
      checked: null,
      startedAt: NOW,
      releasedAt: NOW,
      updatedAt: NOW,
    });
  }
}

describe("AC1 two-version release check", () => {
  test("checking A+B lets release succeed from Editor A or Editor B, while editing A after checking B returns 409", async () => {
    const h = await harness({ content: withAc1Versions, now: NOW });
    try {
      const { repos, services } = h.server.deps;
      // Open AC1 by passing A.CP and U11.CP.
      for (const cp of ["A.CP", "U11.CP"]) {
        repos.checkpoints.start(cp, 1, NOW, []);
        repos.checkpoints.finish(cp, 1, {
          finishedAt: NOW,
          score: 1,
          passed: true,
          softPass: false,
          perSkill: [],
          detail: { learnerDay: NOW.slice(0, 10) },
        });
      }
      const a = await makeSketch(h, "AC1", "AC1.S1", 'setcpm(100/4)\ndrums: s("bd sd")');
      const b = await makeSketch(h, "AC1", "AC1.S2", 'setcpm(130/4)\ndrums: s("hh*4")');
      services.capstoneSessions.saveDraft("AC1", {
        capstoneSessionId: "AC1.S1",
        sessionId: null,
        sketchId: a.id,
        sketchVersion: 1,
        versionId: "a",
      });
      services.course.capstoneCompleteSession("AC1", {
        capstoneSessionId: "AC1.S1",
        sketchId: a.id,
        flavour: null,
      });
      services.capstoneSessions.saveDraft("AC1", {
        capstoneSessionId: "AC1.S2",
        sessionId: null,
        sketchId: b.id,
        sketchVersion: 1,
        versionId: "b",
      });
      services.course.capstoneCompleteSession("AC1", {
        capstoneSessionId: "AC1.S2",
        sketchId: b.id,
        flavour: null,
      });

      // Check A, then check B.
      const pass = gradeResult({ exerciseId: "AC1/brief", mode: "capstone", score: 0.95 });
      services.course.capstoneCheck("AC1", { sketchId: a.id, sketchVersion: 1, result: pass });
      services.course.capstoneCheck("AC1", { sketchId: b.id, sketchVersion: 1, result: pass });
      expect(services.course.capstoneState("AC1").draftChangedSinceCheck).toBe(false);

      // Edit A to v2 after checking B: releasing from Editor B must fail with 409!
      const v2 = await addVersion(h, a.id, 'setcpm(100/4)\ndrums: s("bd*4")');
      services.capstoneSessions.saveDraft("AC1", {
        capstoneSessionId: "AC1.S3",
        sessionId: null,
        sketchId: a.id,
        sketchVersion: v2,
        versionId: "a",
      });
      expect(services.course.capstoneState("AC1").draftChangedSinceCheck).toBe(true);
      const staleRes = await h.json("POST", "/api/capstones/AC1/release", {
        sessionId: null,
        sketchId: b.id,
        sketchVersion: 1,
        title: "One Tune",
        flavour: null,
        linerNotesMd: "Two versions.",
        theoryTags: [],
        includeReviewNote: false,
      });
      expect(staleRes.status).toBe(409);

      // Re-check from Editor B now that A is v2, then release from Editor A: must succeed!
      services.course.capstoneCheck("AC1", { sketchId: b.id, sketchVersion: 1, result: pass });
      expect(services.course.capstoneState("AC1").draftChangedSinceCheck).toBe(false);
      const okRes = await h.json<{ track: { versions: { sketchId: string; sketchVersion: number }[] } }>(
        "POST",
        "/api/capstones/AC1/release",
        {
          sessionId: null,
          sketchId: a.id,
          sketchVersion: v2,
          title: "One Tune",
          flavour: null,
          linerNotesMd: "Two versions.",
          theoryTags: [],
          includeReviewNote: false,
        },
      );
      expect(okRes.status).toBe(200);
      expect(okRes.body.track.versions.map((v) => [v.sketchId, v.sketchVersion])).toEqual([
        [a.id, v2],
        [b.id, 1],
      ]);
    } finally {
      await h.close();
    }
  });
});

describe("syncWhole on final completion", () => {
  test("final capstone release records course_state immediately", async () => {
    const h = await harness({ content: full, now: NOW });
    try {
      const { repos, services } = h.server.deps;
      completeEverythingExcept(h, new Set(["AC2"]));
      services.tracks.syncCore(null);
      expect(repos.courseState.get()).toBeNull();
      const sk = await makeSketch(h, "AC2", "AC2.S3", 'setcpm(110/4)\ndrums: s("bd sd")');
      repos.capstones.save({
        capstoneId: "AC2",
        status: "in_progress",
        sessions: ["AC2.S1", "AC2.S2"],
        sketchId: sk.id,
        trackId: null,
        flavour: null,
        lastResult: gradeResult({ exerciseId: "AC2/brief", mode: "capstone" }),
        checked: { sketchId: sk.id, version: 1 },
        startedAt: NOW,
        releasedAt: null,
        updatedAt: NOW,
      });
      services.release.release("AC2", {
        sessionId: null,
        sketchId: sk.id,
        sketchVersion: 1,
        title: "Final Mix",
        flavour: null,
        linerNotesMd: "Done.",
        theoryTags: [],
        includeReviewNote: false,
      });
      expect(repos.courseState.get()).not.toBeNull();
      expect(services.tracks.whole().completedAt).toBe(NOW);
    } finally {
      await h.close();
    }
  });

  test("final lesson completion records course_state immediately", async () => {
    const h = await harness({ content: full, now: NOW });
    try {
      const { repos, services } = h.server.deps;
      const lastLesson = TRACK_ORDER.A.find((id) => full.lessons.some((l) => l.id === id)) as string;
      completeEverythingExcept(h, new Set([lastLesson]));
      services.tracks.syncCore(null);
      expect(repos.courseState.get()).toBeNull();
      await services.course.complete(
        lastLesson,
        { sessionId: null, sketchId: "", lessonVersion: 1, contentHash: "h", splitPart: null },
        { allowUnauthored: true, sketchOptional: true },
      );
      expect(repos.courseState.get()).not.toBeNull();
      expect(services.tracks.whole().completedAt).toBe(NOW);
    } finally {
      await h.close();
    }
  });

  test("final checkpoint pass records course_state immediately", async () => {
    const h = await harness({ content: full, now: NOW });
    try {
      const { repos, services } = h.server.deps;
      completeEverythingExcept(h, new Set(["A.CP"]));
      services.tracks.syncCore(null);
      expect(repos.courseState.get()).toBeNull();
      const attempt = services.course.checkpointStart("A.CP");
      const items = attempt.items.map((item) => ({
        idx: item.idx,
        score: 1,
        skipped: false,
        response: { code: "" },
        result: gradeResult({ exerciseId: `A.CP/${item.idx}`, score: 1 }),
      }));
      const out = services.course.checkpointSubmit("A.CP", {
        attemptNo: attempt.attemptNo,
        startedAt: attempt.startedAt,
        sessionId: null,
        items,
        acceptSoftPass: false,
        makeSketchId: null,
      });
      expect(out.passed).toBe(true);
      expect(repos.courseState.get()).not.toBeNull();
      expect(services.tracks.whole().completedAt).toBe(NOW);
    } finally {
      await h.close();
    }
  });
});

describe("capstoneCheck unknown capstone ID", () => {
  test("unknown capstone ID returns 404 instead of 409", async () => {
    const h = await harness({ content: full, now: NOW });
    try {
      const sk = await makeSketch(h, "C0", "C0.S1", 's("bd")');
      const res = await h.json("POST", "/api/capstones/NOPE/checks", {
        sessionId: null,
        sketchId: sk.id,
        sketchVersion: 1,
        result: gradeResult({ exerciseId: "NOPE/brief", mode: "capstone" }),
      });
      expect(res.status).toBe(404);
      expect(() =>
        h.server.deps.services.course.capstoneCheck("NOPE", {
          sketchId: sk.id,
          sketchVersion: 1,
          result: gradeResult({ exerciseId: "NOPE/brief", mode: "capstone" }),
        }),
      ).toThrow(ApiError);
    } finally {
      await h.close();
    }
  });
});

describe("capstone release tutor review attachment & liner note ownership", () => {
  const sampleReview = (linerNote: string) => ({
    strengths: [
      {
        text: "Four steady bars of drums in 4/4 with a clear turnaround fill in bar 4.",
        bars: [1, 4] as [number, number],
      },
    ],
    revisions: [
      {
        title: "Open the hat on bar 4",
        bars: [4, 4] as [number, number],
        why: "Adds lift into the turnaround.",
        tryCode: 'drums: s("bd sd, hh*4 oh")',
        skills: ["R03"],
      },
    ],
    listeningQuestion: "Does bar 4 feel like a fresh turn back to bar 1?",
    linerNote,
  });

  function storeReview(h: Harness, capstoneId: string, convId: string, day: string, linerNote: string) {
    const { tutor } = h.server.deps.repos;
    tutor.createConversation({
      id: convId,
      key: { subjectKind: "capstone", subjectId: capstoneId, day, lane: "review" },
      effort: "low",
      prefixVersion: "test",
      model: "fake",
      at: `${day}T12:00:00.000Z`,
    });
    tutor.append(
      convId,
      {
        role: "assistant",
        kind: "review-capstone",
        text: "Review ready.",
        learnerCode: null,
        cardIds: [],
        review: sampleReview(linerNote),
        stepId: null,
        rung: null,
        summary: null,
        backend: "anthropic-api",
        excluded: false,
        errorKind: null,
      },
      new Date(`${day}T12:01:00.000Z`),
    );
  }

  test("attaches unattached review with conversationId without baking linerNote into linerNotesMd, and skips re-attaching stale review on v2", async () => {
    const h = await harness({ content: full, now: NOW });
    try {
      const { repos, services } = h.server.deps;
      repos.checkpoints.start("U01.CP", 1, NOW, []);
      repos.checkpoints.finish("U01.CP", 1, {
        finishedAt: NOW,
        score: 1,
        passed: true,
        softPass: false,
        perSkill: [],
        detail: { learnerDay: NOW.slice(0, 10) },
      });
      const sk = await makeSketch(h, "C0", "C0.S1", 'setcpm(100/4)\ndrums: s("bd sd")');
      repos.capstones.save({
        capstoneId: "C0",
        status: "in_progress",
        sessions: [],
        sketchId: sk.id,
        trackId: null,
        flavour: null,
        lastResult: gradeResult({ exerciseId: "C0/brief", mode: "capstone" }),
        checked: { sketchId: sk.id, version: 1 },
        startedAt: NOW,
        releasedAt: null,
        updatedAt: NOW,
      });

      const note1 = "A steady four-bar groove with a clean turnaround.";
      storeReview(h, "C0", "conv-c0-v1", "2027-06-15", note1);

      const r1 = services.release.release("C0", {
        sessionId: null,
        sketchId: sk.id,
        sketchVersion: 1,
        title: "First Groove",
        flavour: null,
        linerNotesMd: "My own notes.",
        theoryTags: [],
        includeReviewNote: true,
      });
      const v1 = r1.track.versions[0];
      expect(v1?.linerNotesMd).toBe("My own notes.");
      expect(v1?.includeReviewNote).toBe(true);
      expect(v1?.review).toEqual(sampleReview(note1));
      expect(repos.album.reviewConversation(r1.track.id, 1)).toBe("conv-c0-v1");

      // Revising to v2 without a new review must not stamp v1's review onto v2.
      const sv2 = await addVersion(h, sk.id, 'setcpm(104/4)\ndrums: s("bd sd bd sd")');
      const r2 = services.release.release("C0", {
        sessionId: null,
        sketchId: sk.id,
        sketchVersion: sv2,
        title: "First Groove",
        flavour: null,
        linerNotesMd: "Updated drums.",
        theoryTags: [],
        includeReviewNote: true,
      });
      const v2 = r2.track.versions.find((v) => v.version === 2);
      expect(v2?.review).toBeNull();
      expect(v2?.includeReviewNote).toBe(false);
      expect(v2?.linerNotesMd).toBe("Updated drums.");
      expect(repos.album.reviewConversation(r2.track.id, 2)).toBeNull();
    } finally {
      await h.close();
    }
  });

  test("AC1 two-version release sets includeReviewNote false on v1 and attaches review with conversationId only to v2", async () => {
    const h = await harness({ content: withAc1Versions, now: NOW });
    try {
      const { repos, services } = h.server.deps;
      for (const cp of ["A.CP", "U11.CP"]) {
        repos.checkpoints.start(cp, 1, NOW, []);
        repos.checkpoints.finish(cp, 1, {
          finishedAt: NOW,
          score: 1,
          passed: true,
          softPass: false,
          perSkill: [],
          detail: { learnerDay: NOW.slice(0, 10) },
        });
      }
      const a = await makeSketch(h, "AC1", "AC1.S1", 'setcpm(100/4)\ndrums: s("bd sd")');
      const b = await makeSketch(h, "AC1", "AC1.S2", 'setcpm(130/4)\ndrums: s("hh*4")');
      services.capstoneSessions.saveDraft("AC1", {
        capstoneSessionId: "AC1.S1",
        sessionId: null,
        sketchId: a.id,
        sketchVersion: 1,
        versionId: "a",
      });
      services.course.capstoneCompleteSession("AC1", {
        capstoneSessionId: "AC1.S1",
        sketchId: a.id,
        flavour: null,
      });
      services.capstoneSessions.saveDraft("AC1", {
        capstoneSessionId: "AC1.S2",
        sessionId: null,
        sketchId: b.id,
        sketchVersion: 1,
        versionId: "b",
      });
      services.course.capstoneCompleteSession("AC1", {
        capstoneSessionId: "AC1.S2",
        sketchId: b.id,
        flavour: null,
      });
      const pass = gradeResult({ exerciseId: "AC1/brief", mode: "capstone", score: 0.95 });
      services.course.capstoneCheck("AC1", { sketchId: a.id, sketchVersion: 1, result: pass });
      services.course.capstoneCheck("AC1", { sketchId: b.id, sketchVersion: 1, result: pass });

      const note = "Two contrasting settings of the same tune.";
      storeReview(h, "AC1", "conv-ac1", "2027-06-15", note);

      const rel = services.release.release("AC1", {
        sessionId: null,
        sketchId: b.id,
        sketchVersion: 1,
        title: "One Tune, Two Settings",
        flavour: null,
        linerNotesMd: "Two versions.",
        theoryTags: [],
        includeReviewNote: true,
      });
      const [v1, v2] = rel.track.versions;
      expect(v1?.review).toBeNull();
      expect(v1?.includeReviewNote).toBe(false);
      expect(v1?.linerNotesMd).toBe("Two versions.");
      expect(v2?.review).toEqual(sampleReview(note));
      expect(v2?.includeReviewNote).toBe(true);
      expect(v2?.linerNotesMd).toBe("Two versions.");
      expect(repos.album.reviewConversation(rel.track.id, 1)).toBeNull();
      expect(repos.album.reviewConversation(rel.track.id, 2)).toBe("conv-ac1");
    } finally {
      await h.close();
    }
  });
});
