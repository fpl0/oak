import { beforeAll, describe, expect, test } from "bun:test";
import { loadContent } from "../content/loader.ts";
import type { ContentSource } from "../content/types.ts";
import { CONTENT_DIR } from "../testing/course.ts";
import { harness } from "../testing/harness.ts";

const DAY1 = "2027-06-10T12:00:00.000Z";
const DAY2 = "2027-06-11T12:00:00.000Z";

let full: ContentSource;
beforeAll(async () => {
  full = await loadContent({ contentDir: CONTENT_DIR });
});

describe("TracksService milestone snapshot stats", () => {
  test("core completion stats stay frozen at core completion after later track sessions are completed", async () => {
    const h = await harness({ content: full, now: DAY1 });
    try {
      const { repos, services } = h.server.deps;
      const db = repos.db;

      // Finish one core session and create one sketch before core completion.
      const s1 = services.sessions.start({ kind: "lesson", mapItemId: "U00.L01", targetMinutes: 20 });
      services.sessions.heartbeat(s1.id, { phase: "main", activeMs: 12 * 60_000, stepId: null });
      services.sessions.end(s1.id, {
        wrappedEarly: false,
        phaseMs: { warmup: 0, main: 12 * 60_000, make: 0, coda: 0 },
      });
      services.library.createSketch({
        title: "Core sketch",
        originKind: "free",
        originId: null,
        code: 's("bd")',
        meter: "4/4",
        bpm: 100,
        key: { tonic: "C", mode: "major" },
        analysis: null,
        note: null,
        tutorAssisted: false,
        band: null,
        flags: { lockedTools: [], previewTools: [] },
        ranOk: true,
        sessionId: s1.id,
      });

      // Mark every core lesson, checkpoint and capstone as done so coreStage === "complete".
      for (const l of full.syllabus.units.filter((u) => u.track === "core").flatMap((u) => u.lessons)) {
        db.run(
          "INSERT OR REPLACE INTO lesson_progress (lesson_id, status, started_at, completed_at, updated_at) VALUES (?, 'completed', ?, ?, ?)",
          [l.id, DAY1, DAY1, DAY1],
        );
      }
      for (const cp of full.checkpoints.filter((c) => c.covers.every((u) => u.startsWith("U")))) {
        repos.checkpoints.start(cp.id, 1, DAY1, []);
        repos.checkpoints.finish(cp.id, 1, {
          finishedAt: DAY1,
          score: 1,
          passed: true,
          softPass: false,
          perSkill: [],
          detail: { learnerDay: DAY1.slice(0, 10) },
        });
      }
      for (const cap of full.syllabus.capstones.filter((c) => !/^(JC|RC|AC)\d/.test(c.id))) {
        repos.capstones.save({
          capstoneId: cap.id,
          status: "released",
          sessions: [],
          sketchId: null,
          trackId: null,
          flavour: null,
          lastResult: null,
          checked: null,
          startedAt: DAY1,
          releasedAt: DAY1,
          updatedAt: DAY1,
        });
      }
      services.tracks.syncCore(s1.id);

      const coreBefore = services.tracks.completion();
      expect(coreBefore.stage).toBe("complete");
      expect(coreBefore.stats.sessions).toBe(1);
      expect(coreBefore.stats.days).toBe(1);
      expect(coreBefore.stats.sketches).toBe(1);

      // Advance a day and complete a later track session + sketch.
      h.clock.set(DAY2);
      const s2 = services.sessions.start({ kind: "lesson", mapItemId: "J1.L01", targetMinutes: 20 });
      services.sessions.heartbeat(s2.id, { phase: "main", activeMs: 18 * 60_000, stepId: null });
      services.sessions.end(s2.id, {
        wrappedEarly: false,
        phaseMs: { warmup: 0, main: 18 * 60_000, make: 0, coda: 0 },
      });
      services.library.createSketch({
        title: "Track sketch",
        originKind: "free",
        originId: null,
        code: 's("sd")',
        meter: "4/4",
        bpm: 100,
        key: { tonic: "C", mode: "major" },
        analysis: null,
        note: null,
        tutorAssisted: false,
        band: null,
        flags: { lockedTools: [], previewTools: [] },
        ranOk: true,
        sessionId: s2.id,
      });

      const coreAfter = services.tracks.completion();
      const wholeAfter = services.tracks.whole();

      // Core completion (ms.07) stays at its completion snapshot instead of growing with later track work.
      expect(coreAfter.stats.sessions).toBe(1);
      expect(coreAfter.stats.days).toBe(1);
      expect(coreAfter.stats.sketches).toBe(1);

      // Whole course totals reflect all sessions and sketches so far.
      expect(wholeAfter.stats.sessions).toBe(2);
      expect(wholeAfter.stats.days).toBe(2);
      expect(wholeAfter.stats.sketches).toBe(2);
    } finally {
      await h.close();
    }
  });
});
