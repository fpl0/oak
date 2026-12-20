// Fixed synthetic progress only. Exercise the real gates, order and links independently of any grades or drafts.
import { afterEach, beforeAll, beforeEach, expect, test } from "bun:test";
import { loadContent } from "../content/loader.ts";
import type { ContentSource } from "../content/types.ts";
import { CONTENT_DIR } from "../testing/course.ts";
import { type Harness, harness } from "../testing/harness.ts";
import { TRACK_ORDER } from "./track-plan.ts";

let source: ContentSource;
let h: Harness;
beforeAll(async () => {
  source = await loadContent({ contentDir: CONTENT_DIR });
});
beforeEach(async () => {
  h = await harness({ content: source });
});
afterEach(() => h.close());

function finish(id: string, pass = true) {
  const {
    repos,
    content,
    services: { gates },
  } = h.server.deps;
  expect(gates.sessionOpen(id), id).toBe(true);
  const at = h.clock.now().toISOString();
  if (content.lessonSite(id)) {
    expect(content.lessonDef(id), id).not.toBeNull();
    repos.lessons.saveProgress({ ...gates.lessonProgress(id), status: "completed", completedAt: at });
  } else if (content.checkpointMeta(id)) {
    const n = repos.checkpoints.attempts(id).length + 1;
    repos.checkpoints.start(id, n, at, []);
    repos.checkpoints.finish(id, n, {
      finishedAt: at,
      score: pass ? 1 : 0,
      passed: pass,
      softPass: false,
      perSkill: [],
      detail: null,
    });
  } else {
    const capstoneId = id.replace(/\.S\d+$/, "");
    const sessions = [...(repos.capstones.get(capstoneId)?.sessions ?? []), id];
    const released = content.capstoneSessionIds(capstoneId).at(-1) === id;
    repos.capstones.save({
      capstoneId,
      status: released ? "released" : "in_progress",
      sessions,
      sketchId: null,
      trackId: null,
      flavour: null,
      lastResult: null,
      startedAt: at,
      releasedAt: released ? at : null,
      updatedAt: at,
    });
  }
}

async function core() {
  const {
    content,
    services: { tracks },
  } = h.server.deps;
  for (const id of content.defaultOrder()) {
    // Separate learning requirement for the transcription project. The fact of attending
    // the preceding gym slots on its own does not provide melodic dictation evidence.
    if (id === "X1.S1") {
      const {
        services: { gates, capstoneSessions },
      } = h.server.deps;
      const familyId = "fam.mel.dictation";
      const family = content.family(familyId);
      const srs = h.server.deps.srs();
      if (!family || !srs?.otherWork) throw new Error("Missing melodic dictation");
      expect(gates.lessonCompleted(family.unlock.lesson)).toBe(true);
      await srs.seedLesson(family.unlock.lesson);
      const gate = () => capstoneSessions.gate("X1");
      expect(gate().open).toBe(false);
      for (let i = 0; i < 6; i++) {
        const before = gate().gymSetsToOpen;
        const practice = () => srs.otherWork?.({ familyId, source: "practice", meanCredit: 0.9 });
        await practice();
        expect(gate().gymSetsToOpen).toBe(Number(before) - 1);
        if (!i) {
          await practice();
          expect(gate().gymSetsToOpen).toBe(Number(before) - 1);
        }
        h.clock.advanceDays(1);
      }
      expect(gate().open).toBe(true);
    }
    if (!id.startsWith("GYM.")) finish(id);
    h.clock.advanceDays(1);
  }
  expect(tracks.coreStage()).toBe("complete");
}

test("the ending follows the offered checkpoint and project, including a return to session two", async () => {
  await core();
  const {
    content,
    services: { tracks },
  } = h.server.deps;
  for (const id of content.lessonsCovered("J.CP1")) finish(id);
  h.clock.advanceDays(1);
  for (const id of ["J.CP1", "JC1.S1", "JC1.S2", "J2.L04"] as const) {
    const t = tracks.trackState("J");
    expect(t.nextSession?.mapItemId).toBe(id);
    expect(tracks.open().find((o) => o.title === t.title)).toMatchObject({ id, available: true });
    finish(id);
  }
});

test("the side lessons can be left for later, then picked up to reach the sound checkpoint", async () => {
  await core();
  const {
    content,
    services: { tracks, gates },
  } = h.server.deps;
  const sound = tracks.trackState("A");
  const rows = tracks.open();
  expect(rows.find((e) => e.title === sound.title)).toMatchObject({ id: "A1.L05", available: true });
  expect(rows.filter((e) => e.id === "A1.L01")).toHaveLength(1);
  const lessons = content.lessonsCovered("A.CP");
  for (const id of lessons) if (!content.lessonSite(id)?.meta.side) finish(id);
  expect(gates.checkpointOpen("A.CP")).toBe(false);
  for (const id of lessons) {
    if (!content.lessonSite(id)?.meta.side) continue;
    expect(tracks.trackState("A").nextSession?.mapItemId).toBe(id);
    finish(id);
    h.clock.advanceDays(1);
  }
  expect(tracks.trackState("A").nextSession?.mapItemId).toBe("A.CP");
});

test("checkpoint waiting day and failed attempt give way to a real retake", async () => {
  await core();
  const {
    content,
    services: { tracks },
  } = h.server.deps;
  for (const id of content.lessonsCovered("R.CP")) finish(id);
  for (const status of ["open", "failed"] as const) {
    const t = tracks.trackState("R");
    expect(t.checkpoints?.[0]?.status).toBe(status);
    expect(t.nextSession).toBeNull();
    expect(t.note).toMatch(/checkpoint.*tomorrow/i);
    h.clock.advanceDays(1);
    expect(tracks.trackState("R").nextSession?.mapItemId).toBe("R.CP");
    finish("R.CP", status === "failed");
  }
  expect(tracks.trackState("R").nextSession?.mapItemId).toBe("RC1.S1");
});

test("a legacy final session without a release stays reachable without repeating any session", async () => {
  await core();
  const {
    repos,
    services: { tracks },
  } = h.server.deps;
  for (const id of TRACK_ORDER.R) finish(id);
  for (const id of ["CF-A", "RC2"]) {
    const row = repos.capstones.get(id);
    if (!row) throw new Error(id);
    repos.capstones.save({ ...row, status: "in_progress", releasedAt: null });
  }
  const c = tracks.completion();
  expect(c.stage).toBe("lessons-done");
  expect(c.remaining.map((r) => r.id)).toEqual(["CF-A"]);
  for (const id of ["CF-A", "RC2"]) {
    const entry = c.open.find((e) => e.id === id);
    expect(entry?.available, id).toBe(true);
    expect(entry?.note, id).toContain("release");
  }
  const rhythm = tracks.trackState("R");
  expect(rhythm.sessionsDone).toBe(rhythm.sessionsTotal);
  expect(rhythm.nextSession).toBeNull();
  expect(rhythm.note).toContain("release");
});

test("Sound first explains its cross-track wait, then every remaining session is reachable", async () => {
  await core();
  const {
    content,
    services: { tracks, gates, trackPlan },
  } = h.server.deps;
  const walk = (track: keyof typeof TRACK_ORDER) => {
    for (let i = 0; i < TRACK_ORDER[track].length; i++) {
      const offer = trackPlan.nextSession(track);
      if (!offer) return;
      expect(gates.sessionDone(offer.id)).toBe(false);
      finish(offer.id);
      h.clock.advanceDays(1);
    }
  };
  walk("A");
  const waiting = tracks.trackState("A");
  expect(waiting.nextSession).toBeNull();
  expect(waiting.note).toContain(content.lessonTitle("J3.L04"));
  expect(waiting.note).toContain(content.lessonTitle("R1.L05"));
  expect(tracks.courseStage()).toBe("in-progress");
  walk("J");
  expect(tracks.trackState("A").note).not.toContain(content.lessonTitle("J3.L04"));
  walk("R");
  expect(tracks.trackState("A").nextSession?.mapItemId).toBe("AC2.S1");
  walk("A");
  expect(tracks.courseStage()).toBe("complete");
  expect(
    Object.values(TRACK_ORDER)
      .flat()
      .every((id) => gates.sessionDone(id)),
  ).toBe(true);
});
