import { beforeAll, describe, expect, test } from "bun:test";
import type { LessonId } from "@oak/content-kit";
import { loadContent } from "./content/loader.ts";
import type { ContentSource } from "./content/types.ts";
import { CourseAdapter, nextSessionOf } from "./srs-wiring.ts";
import { CONTENT_DIR } from "./testing/course.ts";
import { harness } from "./testing/harness.ts";

let full: ContentSource;
beforeAll(async () => {
  full = await loadContent({ contentDir: CONTENT_DIR });
});

describe("nextSessionOf across DST transitions", () => {
  test("fall-back day (25h) at 04:30 local still peeks tomorrow instead of repeating today", async () => {
    // America/New_York falls back on 2026-11-01 (EDT -> EST at 06:00Z), making learner day 2026-10-31 25 hours long
    // (04:00 EDT = 2026-10-31T08:00Z through 04:00 EST = 2026-11-01T09:00Z).
    // At 2026-10-31T08:30Z (04:30 EDT), adding raw 86_400_000 ms lands at 2026-11-01T08:30Z (03:30 EST), still 2026-10-31!
    const h = await harness({ content: full, now: "2026-10-31T08:30:00.000Z" });
    try {
      const { repos, services, content } = h.server.deps;
      repos.profile.patch({ timezone: "America/New_York", rolloverHour: 4 });
      expect(services.streak.time.day()).toBe("2026-10-31");
      // Complete every lesson before U01.CP on today (2026-10-31): U01.CP waits until tomorrow (2026-11-01).
      const order = content.defaultOrder();
      const beforeCp = order.slice(0, order.indexOf("U01.CP"));
      for (const l of beforeCp) {
        if (content.lessonSite(l) === null) continue;
        repos.lessons.saveProgress({
          lessonId: l as LessonId,
          status: "completed",
          currentStep: null,
          splitPart: null,
          startedAt: "2026-10-31T08:30:00.000Z",
          completedAt: "2026-10-31T08:30:00.000Z",
          bestScore: 1,
          completedVersion: 1,
          contentHash: "h",
          updatedAt: "2026-10-31T08:30:00.000Z",
        });
      }
      // Today (2026-10-31) holds U01.CP for tomorrow, whereas tomorrow (2026-11-01) MUST be U01.CP!
      expect(new CourseAdapter(repos, content, services).next("2026-10-31")).toBeNull();
      const next = nextSessionOf(services);
      expect(next?.mapItemId).toBe("U01.CP");
    } finally {
      await h.close();
    }
  });

  test("spring-forward day (23h) at 03:30 local peeks tomorrow without skipping a day", async () => {
    // America/New_York springs forward on 2026-03-08 (EST -> EDT at 02:00 -> 03:00).
    // 2026-03-08T07:30Z is 03:30 EDT (before 04:00 rollover -> learner day 2026-03-07).
    // Adding raw 86_400_000 ms would be 2026-03-09T07:30Z = 03:30 EDT (2026-03-08), wait:
    // 2026-03-08T08:30Z is 04:30 EDT (2026-03-08); 2026-03-07T08:30Z is 03:30 EST (learner day 2026-03-06).
    // At 2026-03-08T06:30Z = 01:30 EST (learner day 2026-03-07):
    // + 86_400_000 ms = 2026-03-09T06:30Z = 02:30 EDT (learner day 2026-03-08).
    // At 2026-03-08T07:30Z = 03:30 EDT (learner day 2026-03-07) with rollover 4:
    // Let's test 2026-03-07T08:30Z (03:30 EST -> learner day 2026-03-06):
    // + 86_400_000 ms = 2026-03-08T08:30Z = 04:30 EDT -> learner day 2026-03-08 (skips 2026-03-07!).
    const h = await harness({ content: full, now: "2026-03-07T08:30:00.000Z" });
    try {
      const { repos, services, content } = h.server.deps;
      repos.profile.patch({ timezone: "America/New_York", rolloverHour: 4 });
      expect(services.streak.time.day()).toBe("2026-03-06");
      // Complete every lesson before U01.CP on 2026-03-06 and record a failed attempt on 2026-03-07:
      // If tomorrow skips 2026-03-07 to 2026-03-08, U01.CP retake would wrongly appear!
      const order = content.defaultOrder();
      const beforeCp = order.slice(0, order.indexOf("U01.CP"));
      for (const l of beforeCp) {
        if (content.lessonSite(l) === null) continue;
        repos.lessons.saveProgress({
          lessonId: l as LessonId,
          status: "completed",
          currentStep: null,
          splitPart: null,
          startedAt: "2026-03-06T12:00:00.000Z",
          completedAt: "2026-03-06T12:00:00.000Z",
          bestScore: 1,
          completedVersion: 1,
          contentHash: "h",
          updatedAt: "2026-03-06T12:00:00.000Z",
        });
      }
      repos.checkpoints.start("U01.CP", 1, "2026-03-07T12:00:00.000Z", []);
      repos.checkpoints.finish("U01.CP", 1, {
        finishedAt: "2026-03-07T12:00:00.000Z",
        score: 0.4,
        passed: false,
        softPass: false,
        perSkill: [],
        detail: { learnerDay: "2026-03-07" },
      });
      // Sanity check: 2026-03-08 WOULD offer U01.CP retake, whereas tomorrow (2026-03-07) must NOT!
      expect(new CourseAdapter(repos, content, services).next("2026-03-08")?.id).toBe("U01.CP");
      const next = nextSessionOf(services);
      expect(next?.mapItemId).not.toBe("U01.CP");
    } finally {
      await h.close();
    }
  });
});

describe("CourseAdapter.alternatives track capstone playability", () => {
  test("unplayable JC4 (no standard written) and unplayable AC1 (no open tune) are excluded from alternatives", async () => {
    // Strip JC4's standards and St. Louis Blues so JC4 has no song and AC1's only remaining tune (Sweet Georgia Brown) needs U15.L05.
    const stripped: ContentSource = {
      ...full,
      songs: full.songs.filter(
        (s) =>
          s.id !== "song.georgia-on-my-mind" &&
          s.id !== "song.body-and-soul" &&
          s.id !== "song.st-louis-blues",
      ),
    };
    const h = await harness({ content: stripped, now: "2027-06-15T12:00:00.000Z" });
    try {
      const { repos, services, content } = h.server.deps;
      // Open JC4 (J.CP2 + JC1 + JC2) and AC1 (A.CP + U11.CP), without completing U15.L05!
      for (const cp of ["J.CP2", "A.CP", "U11.CP"]) {
        repos.checkpoints.start(cp, 1, "2027-06-15T12:00:00.000Z", []);
        repos.checkpoints.finish(cp, 1, {
          finishedAt: "2027-06-15T12:00:00.000Z",
          score: 1,
          passed: true,
          softPass: false,
          perSkill: [],
          detail: { learnerDay: "2027-06-15" },
        });
      }
      for (const cap of ["JC1", "JC2"]) {
        repos.capstones.save({
          capstoneId: cap,
          status: "released",
          sessions: content.capstoneSessionIds(cap),
          sketchId: null,
          trackId: null,
          flavour: null,
          lastResult: null,
          checked: null,
          startedAt: "2027-06-15T12:00:00.000Z",
          releasedAt: "2027-06-15T12:00:00.000Z",
          updatedAt: "2027-06-15T12:00:00.000Z",
        });
      }
      expect(services.gates.capstoneStatus("JC4").status).toBe("open");
      expect(services.gates.capstoneStatus("AC1").status).toBe("open");
      const course = new CourseAdapter(repos, content, services);
      const ids = course.alternatives().map((a) => a.mapItemId as string);
      expect(ids).not.toContain("JC4.S1");
      expect(ids).not.toContain("AC1.S1");

      // Once U15.L05 is completed, AC1's Sweet Georgia Brown opens and AC1.S1 IS offered in alternatives.
      if (stripped.songs.some((s) => s.id === "song.sweet-georgia-brown")) {
        repos.lessons.saveProgress({
          lessonId: "U15.L05",
          status: "completed",
          currentStep: null,
          splitPart: null,
          startedAt: "2027-06-15T12:00:00.000Z",
          completedAt: "2027-06-15T12:00:00.000Z",
          bestScore: 1,
          completedVersion: 1,
          contentHash: "h",
          updatedAt: "2027-06-15T12:00:00.000Z",
        });
        expect(course.alternatives().map((a) => a.mapItemId as string)).toContain("AC1.S1");
      }
    } finally {
      await h.close();
    }
  });
});

describe("SideLessonsService.offer with Track A focus", () => {
  test("returns null when plan.mapItemId is already the next side lesson", async () => {
    const h = await harness({ content: full, now: "2027-06-15T12:00:00.000Z" });
    try {
      const { repos, services } = h.server.deps;
      repos.lessons.saveProgress({
        lessonId: "U03.L02",
        status: "completed",
        currentStep: null,
        splitPart: null,
        startedAt: "2027-06-15T12:00:00.000Z",
        completedAt: "2027-06-15T12:00:00.000Z",
        bestScore: 1,
        completedVersion: 1,
        contentHash: "h",
        updatedAt: "2027-06-15T12:00:00.000Z",
      });
      const base = {
        kind: "lesson" as const,
        returning: null,
        day: "2027-06-15",
        targetMinutes: 20 as const,
      };
      expect(services.sideLessons.offer({ ...base, mapItemId: "U03.L03" })?.lessonId).toBe("A1.L01");
      expect(services.sideLessons.offer({ ...base, mapItemId: "A1.L01" })).toBeNull();
    } finally {
      await h.close();
    }
  });
});
