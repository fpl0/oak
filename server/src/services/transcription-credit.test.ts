import { expect, test } from "bun:test";
import type { CapstoneSessions, SketchSaved } from "@oak/api";
import { realCourse } from "../testing/course.ts";
import { gradeResult, harness } from "../testing/harness.ts";
import { checkSlots, transcribedByEar } from "./capstone-sessions.ts";

test("X1 keeps by-ear credit on the unaided passing version while reporting the latest attempt", async () => {
  const h = await harness({ content: await realCourse() });
  try {
    const { repos, content, config, clock, services } = h.server.deps;
    const credit = () => transcribedByEar({ repos, content, clock, appVersion: config.appVersion }, "X1");
    const version = (pitch: string, tutorAssisted: boolean) => ({
      sessionId: null,
      code: `mel: note("${pitch}").s("piano")`,
      bpm: 92,
      meter: "4/4",
      key: null,
      analysis: null,
      note: null,
      tutorAssisted,
      band: null,
      flags: { lockedTools: [], previewTools: [] },
      ranOk: true,
    });
    const created = await h.json<SketchSaved>("POST", "/api/sketches", {
      ...version("c4", false),
      title: "First transcription",
      originKind: "capstone",
      originId: "X1",
    });
    expect(created.status).toBe(200);
    const sketchId = created.body.sketch.id;
    const at = clock.now().toISOString();
    // Revisit a released transcription. Every other phrase already has an independent pass.
    repos.capstones.save({
      capstoneId: "X1",
      status: "released",
      sessions: content.capstoneSessionIds("X1"),
      sketchId,
      trackId: null,
      flavour: null,
      lastResult: null,
      checked: null,
      startedAt: at,
      releasedAt: at,
      updatedAt: at,
    });
    const [target, ...others] = (content.capstoneDef("X1")?.sessionDefs ?? []).flatMap((s) =>
      checkSlots(s).map(({ check, stage }) => ({ checkId: check.id, stage, capstoneSessionId: s.id })),
    );
    if (!target) throw new Error("Missing X1 checks");
    for (const slot of others)
      repos.capstoneSessions.saveCheck({
        ...slot,
        capstoneId: "X1",
        bestScore: 1,
        passed: true,
        revealed: false,
        attempts: 1,
        sketchId,
        sketchVersion: 1,
        lastResult: null,
        lastAt: at,
      });

    const { checkId, stage, capstoneSessionId } = target;
    const attempt = async (pitch: string, tutor: boolean, score: number, reveal = false) => {
      const saved = await h.json<SketchSaved>(
        "POST",
        `/api/sketches/${sketchId}/versions`,
        version(pitch, tutor),
      );
      expect(saved.status).toBe(200);
      const sketchVersion = saved.body.sketch.currentVersion;
      const result = gradeResult({ exerciseId: `X1/${checkId}`, score, mode: "capstone" });
      if (reveal) result.assist = { ...result.assist, rung: 4, revealed: false };
      const posted = await h.json<CapstoneSessions>("POST", `/api/capstones/X1/checks/${checkId}`, {
        capstoneSessionId,
        stage,
        sketchId,
        sketchVersion,
        result,
      });
      expect(posted.status).toBe(200);
      expect(repos.capstoneSessions.check("X1", checkId, stage)?.lastResult).toEqual(result);
      return credit();
    };

    expect(await attempt("d4", true, 1)).toBe(false);
    expect(await attempt("e4", false, 0)).toBe(false);
    expect(await attempt("f4", false, 1)).toBe(true);
    expect(await attempt("g4", true, 0)).toBe(true);
    expect(repos.capstoneSessions.check("X1", checkId, stage)?.byEar).toEqual({
      sketchId,
      sketchVersion: 4,
      passedAt: at,
    });

    const read = await h.json<CapstoneSessions>("GET", "/api/capstones/X1/sessions");
    expect(read.status).toBe(200);
    const current = read.body.sessions
      .flatMap((s) => s.checks)
      .find((c) => c.checkId === checkId && c.stage === stage);
    expect(current).toMatchObject({
      attempts: 4,
      score: 1,
      passed: true,
      lastCheck: { sketchId, version: 5, score: 0 },
    });
    expect(current).not.toHaveProperty("byEar");

    // A reveal clears a release requirement but remains disqualifying on later retries.
    expect(await attempt("a4", false, 1, true)).toBe(false);
    expect(await attempt("b4", false, 1)).toBe(false);
    expect(services.capstoneSessions.checksCleared("X1")).toBe(true);
  } finally {
    await h.close();
  }
}, 30_000);
