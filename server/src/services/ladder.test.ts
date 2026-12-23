// HTTP checks against isolated learner databases. The real repertoire is copied before simulating a
// reviewer, so tests never confer verification on a shipped edition. The harness grader passes valid stages.
import { afterEach, beforeAll, describe, expect, test } from "bun:test";
import type { GymPlan, GymSession, LadderItem, LadderSong, LadderState, LadderSubmitResult } from "@oak/api";
import { evaluateForGrading, gradeExercise, initRealm, lintOak } from "@oak/grader";
import type { ContentSource } from "../content/types.ts";
import { realCourse } from "../testing/course.ts";
import { gradeResult, type Harness, harness } from "../testing/harness.ts";
import { checkSlots } from "./capstone-sessions.ts";
import { coverBars } from "./song-ladder.ts";
import { standardGaps } from "./standard-ladder.ts";
import { OAK_STUDIES, studyOf } from "./studies.ts";

const DAY = 86_400_000;
const NOW = "2026-11-18T12:00:00.000Z";
const FOLK = "song.aura-lee";
const OTHER_FOLK = "song.red-river-valley";
const BLUES = "song.st-louis-blues";
const OTHER_BLUES = "song.careless-love";
const STANDARD = "song.five-foot-two";
const NEXT = { sessionId: null, gymId: null };
let real: ContentSource;
let h: Harness;
beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
  real = await realCourse();
});
afterEach(async () => {
  await h.close();
});

async function request<T>(method: string, path: string, body?: unknown) {
  const r = await h.json<T>(method, `/api${path}`, body);
  if (r.status < 200 || r.status > 299)
    throw Error(`${method} ${path} → ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
}

async function start(level: number, reviewed: string[] = []) {
  const songs = real.songs.map((s) => ({
    ...s,
    verifiedBy: reviewed.includes(s.id) ? "Test reviewer" : "pending review",
  }));
  h = await harness({ content: { ...real, songs }, dev: false, now: NOW });
  await request("PUT", "/profile", { timezone: "UTC" });
  h.server.deps.repos.ladder.saveState(level, 2, NOW);
}

const state = () => request<LadderState>("GET", "/ladder");
const pool = async () => (await request<{ items: LadderSong[] }>("GET", "/ladder/songs")).items;
const open = (songId: string) => request<LadderItem>("POST", "/ladder/items", { ...NEXT, songId });

function completeLesson(id: string) {
  const { repos, services } = h.server.deps;
  repos.lessons.saveProgress({
    ...services.gates.lessonProgress(id),
    status: "completed",
    completedAt: NOW,
  });
}

async function release(
  capstoneId: "X1" | "X2" | "CF-T",
  songId: string,
  help?: "reveal" | "tutor" | "missing",
) {
  const { sketch } = await request<{ sketch: { id: string } }>("POST", "/sketches", {
    title: "Test transcription",
    originKind: "capstone",
    originId: capstoneId,
    sessionId: null,
    code: 's("bd sd")',
    bpm: 96,
    meter: "4/4",
    key: null,
    analysis: null,
    note: null,
    tutorAssisted: help === "tutor",
    band: null,
    flags: { lockedTools: [], previewTools: [] },
    ranOk: true,
  });
  const { repos, services } = h.server.deps;
  services.library.patchSketch(sketch.id, { tags: [songId] });
  const at = h.clock.now().toISOString();
  let first = true;
  for (const session of h.server.deps.content.capstoneDef(capstoneId)?.sessionDefs ?? []) {
    for (const { check, stage } of checkSlots(session)) {
      const revealed = first && help === "reveal";
      first = false;
      if (help === "missing") continue;
      repos.capstoneSessions.saveCheck({
        capstoneId,
        checkId: check.id,
        stage,
        capstoneSessionId: session.id,
        bestScore: 1,
        passed: !revealed,
        revealed,
        attempts: 1,
        sketchId: sketch.id,
        sketchVersion: 1,
        lastResult: null,
        lastAt: at,
      });
    }
  }
  repos.capstones.save({
    capstoneId,
    status: "released",
    sessions: h.server.deps.content.capstoneSessionIds(capstoneId),
    sketchId: sketch.id,
    trackId: null,
    flavour: null,
    lastResult: null,
    checked: null,
    startedAt: at,
    releasedAt: at,
    updatedAt: at,
  });
  return sketch.id;
}

function submit(
  item: LadderItem,
  check: { sessionId?: string | null; stage?: string; phrase?: number; rung?: number } = {},
) {
  return request<LadderSubmitResult>("POST", `/ladder/items/${item.itemId}/submissions`, {
    sessionId: null,
    code: 'bass: n("0").scale("G1:major")',
    rung: 0,
    ...check,
  });
}

async function finish(songId: string, revealLast = false) {
  const item = await open(songId);
  if (item.level === 6) {
    await submit(item, { stage: "bass" });
    await submit(item, { stage: "changes" });
  }
  const phrases = item.phrases ?? [];
  expect(phrases.length).toBeGreaterThan(0);
  for (let phrase = 1; phrase <= phrases.length; phrase++) {
    const result = await submit(item, {
      ...(item.level === 6 ? { stage: "melody" } : {}),
      phrase,
      rung: revealLast && phrase === phrases.length ? 4 : 0,
    });
    expect(result.gradedPass).toBe(!revealLast && phrase === phrases.length);
  }
  return item;
}

async function passMelodies() {
  for (const seed of [441, 442]) {
    const item = await request<LadderItem>("POST", "/ladder/items", { ...NEXT, seed });
    expect((await submit(item)).gradedPass).toBe(true);
    h.clock.advance(DAY);
  }
}

describe("song availability in a normal release", () => {
  test("a score must cover the whole tune and use the same cuts for the form and the checks", async () => {
    await start(8, [STANDARD]);
    expect(
      coverBars(
        [
          [1, 2],
          [3, 5],
        ],
        5,
      ),
    ).toBe(true);
    expect(
      coverBars(
        [
          [1, 2],
          [4, 5],
        ],
        5,
      ),
    ).toBe(false);
    expect(
      coverBars(
        [
          [1, 3],
          [3, 5],
        ],
        5,
      ),
    ).toBe(false);
    const standard = real.songs.find((s) => s.id === STANDARD);
    if (!standard) throw Error("Missing test standard");
    expect(standardGaps(standard)).toEqual([]);
    const broken = {
      ...standard,
      answerKey: { ...standard.answerKey, sections: standard.answerKey.sections?.slice(1) ?? [] },
    };
    expect(standardGaps(broken)).toContain("the form map and the checks use different sections");
  });

  test("two eligible days open original scores while every pending edition stays locked", async () => {
    await start(4);
    await passMelodies();
    const songs = await pool();
    for (const level of [5, 6, 8]) {
      const entries = songs.filter((s) => s.level === level);
      const pending = entries.filter((s) => !s.study);
      expect(pending.length).toBeGreaterThan(0);
      expect(pending.every((s) => s.status === "locked" && s.lockedReason === "Being checked")).toBe(true);
      expect(entries.filter((s) => s.study && s.status === "open")).toHaveLength(level === 8 ? 4 : 3);
    }
    expect(await state()).toMatchObject({ level: 4, levelUp: { to: 5 }, gradedPasses: { "4": 2 } });
    expect(await request("POST", "/ladder/items", NEXT)).toMatchObject({ level: 4 });
    await request("PUT", "/ladder", { level: 5 });
    expect((await h.json("POST", "/api/ladder/items", { ...NEXT, songId: FOLK })).status).toBe(409);
    expect(await request("POST", "/ladder/items", NEXT)).toMatchObject({
      level: 5,
      song: { songId: "study.towpath" },
    });
  });

  test("a reviewed tune can still wait for a lesson, then can be drawn and replayed", async () => {
    const id = "song.drunken-sailor";
    await start(4, [id]);
    await passMelodies();
    expect((await pool()).find((s) => s.songId === id)?.status).toBe("locked");
    completeLesson("U14.L03");
    expect((await state()).levelUp?.to).toBe(5);
    expect(await request("PUT", "/ladder", { level: 5 })).toMatchObject({ level: 5, realism: 0 });
    expect((await h.json("POST", "/api/ladder/items", { ...NEXT, songId: FOLK })).status).toBe(409);
    const item = await finish(id);
    expect((await pool()).find((s) => s.songId === id)?.status).toBe("done");
    const again = await open(id);
    expect(again.song?.songId).toBe(id);
    expect(again.itemId).not.toBe(item.itemId);
    expect((await pool()).find((s) => s.songId === id)).toMatchObject({
      status: "open",
      passedPhrases: [],
    });
    await submit(again, { phrase: 1 });
    expect((await pool()).find((s) => s.songId === id)?.passedPhrases).toEqual([1]);
  });

  test("L5 still needs two different tunes and the blues lesson", async () => {
    await start(5);
    await finish("study.towpath");
    await finish("study.towpath");
    expect(await state()).toMatchObject({ levelUp: null, gradedPasses: { "5": 1 } });
    await finish("study.ferry-light");
    expect((await state()).levelUp).toBeNull();
    completeLesson("U11.L05");
    expect((await state()).levelUp?.to).toBe(6);
    await request("PUT", "/ladder", { level: 6 });
    expect((await h.json("POST", "/api/ladder/items", { ...NEXT, songId: BLUES })).status).toBe(409);
  });

  test("L6 studies on separate days still need the CF-T release to open L8", async () => {
    await start(6);
    await finish("study.last-tram");
    h.clock.advance(DAY);
    await finish("study.after-rain");
    expect((await state()).levelUp).toBeNull();
    await release("CF-T", STANDARD);
    expect((await state()).levelUp?.to).toBe(8);
    await request("PUT", "/ladder", { level: 8 });
    expect((await h.json("POST", "/api/ladder/items", { ...NEXT, songId: STANDARD })).status).toBe(409);
    expect(await request("POST", "/ladder/items", NEXT)).toMatchObject({
      level: 8,
      song: { songId: "study.night-window" },
    });
  });
});

describe("evidence for the next level", () => {
  test("a previous reveal cannot be erased by a fresh browser or a new day", async () => {
    await start(4, [FOLK]);
    const item = await request<LadderItem>("POST", "/ladder/items", NEXT);
    expect((await submit(item, { rung: 4 })).gradedPass).toBe(false);
    h.clock.advance(DAY);
    expect((await submit(item)).gradedPass).toBe(false);
    expect((await state()).history).toHaveLength(0);
    await submit(await request<LadderItem>("POST", "/ladder/items", NEXT));
    expect((await state()).levelUp).toBeNull();
  });

  test("a reveal or a repeat cannot inflate the score attached to a pass in Coda", async () => {
    await start(1);
    const independent = await request<LadderItem>("POST", "/ladder/items", NEXT);
    h.learner.grade = async (req) => gradeResult({ exerciseId: req.ctx.exerciseGlobalId, score: 0.88 });
    expect((await submit(independent)).gradedPass).toBe(true);
    h.learner.grade = async (req) => gradeResult({ exerciseId: req.ctx.exerciseGlobalId, score: 1 });
    expect((await submit(independent)).gradedPass).toBe(false);
    const guided = await request<LadderItem>("POST", "/ladder/items", NEXT);
    await submit(guided, { rung: 4 });
    await submit(guided);
    expect((await state()).history).toMatchObject([{ level: 1, score: 0.88, passed: true }]);
  });

  for (const help of ["reveal", "tutor", "missing"] as const) {
    test(`an X1 release with ${help} cannot replace hearing a second tune`, async () => {
      await start(5, [FOLK, OTHER_FOLK, BLUES]);
      await release("X1", FOLK, help);
      completeLesson("U11.L05");
      await finish(OTHER_FOLK);
      expect(await state()).toMatchObject({ level: 5, levelUp: null, gradedPasses: { "5": 1 } });
      expect(h.server.deps.repos.capstones.get("X1")?.status).toBe("released");
      await finish(FOLK);
      expect((await state()).levelUp?.to).toBe(6);
    });
  }

  test("a released folk transcription counts once for its tune, with the lesson still required", async () => {
    await start(5, [FOLK, OTHER_FOLK, BLUES]);
    await release("X1", FOLK);
    await finish(FOLK);
    completeLesson("U11.L05");
    expect((await state()).levelUp).toBeNull();
    await finish(OTHER_FOLK);
    expect((await state()).levelUp?.to).toBe(6);
    expect(await request("PUT", "/ladder", { level: 6 })).toMatchObject({ level: 6 });
  });

  test("one blues twice plus a release of that same tune is still one blues", async () => {
    await start(6, [BLUES, OTHER_BLUES, STANDARD]);
    await release("CF-T", STANDARD);
    await release("X2", BLUES);
    await finish(BLUES);
    h.clock.advance(DAY);
    await finish(BLUES);
    expect(await state()).toMatchObject({ levelUp: null, gradedPasses: { "6": 1, "8": 1 } });
    expect((await h.json("POST", "/api/ladder/items", { ...NEXT, level: 8 })).status).toBe(409);
    const shown = await finish(OTHER_BLUES, true);
    expect((await submit(shown, { stage: "melody", phrase: shown.phrases?.length ?? 0 })).gradedPass).toBe(
      false,
    );
    expect((await state()).levelUp).toBeNull();
    await finish(OTHER_BLUES);
    expect((await state()).levelUp?.to).toBe(8);
    expect(await request("PUT", "/ladder", { level: 8 })).toMatchObject({ level: 8 });
    expect(await request("POST", "/ladder/items", NEXT)).toMatchObject({ level: 8 });
  });

  test("two tunes in one day plus an edit on the next day do not equal two completed days", async () => {
    await start(6, [BLUES, OTHER_BLUES, STANDARD]);
    await release("CF-T", STANDARD);
    const old = await finish(BLUES);
    await finish(OTHER_BLUES);
    expect((await state()).levelUp).toBeNull();
    h.clock.advance(DAY);
    await submit(old, { stage: "bass" });
    expect((await state()).levelUp).toBeNull();
    await finish(OTHER_BLUES);
    expect((await state()).levelUp?.to).toBe(8);
  });

  test("an assisted release and a later independent X2 count on the day of the independent pass", async () => {
    await start(6, [BLUES, OTHER_BLUES, STANDARD]);
    await release("CF-T", STANDARD);
    const sketchId = await release("X2", OTHER_BLUES, "tutor");
    h.clock.advance(DAY);
    await finish(BLUES);
    expect(await state()).toMatchObject({ gradedPasses: { "6": 1 }, levelUp: null });
    const { content, services } = h.server.deps;
    const { sketch } = services.library.addSketchVersion(sketchId, {
      sessionId: null,
      code: 'bass: note("c3 f3 g3 c3")',
      bpm: 96,
      meter: "4/4",
      key: null,
      analysis: null,
      note: null,
      tutorAssisted: false,
      band: null,
      flags: { lockedTools: [], previewTools: [] },
      ranOk: true,
    });
    const recheck = async () => {
      for (const session of content.capstoneDef("X2")?.sessionDefs ?? []) {
        for (const { check, stage } of checkSlots(session)) {
          await request("POST", `/capstones/X2/checks/${check.id}`, {
            capstoneSessionId: session.id,
            sketchId,
            sketchVersion: sketch.currentVersion,
            stage,
            result: gradeResult({ exerciseId: `X2/${check.id}`, mode: "capstone" }),
          });
        }
      }
    };
    await recheck();
    expect(await state()).toMatchObject({ gradedPasses: { "6": 2 }, levelUp: null });
    services.library.patchSketch(sketchId, { archived: true });
    const restored = await harness({ content: real, now: h.clock.now().toISOString() });
    try {
      restored.server.deps.services.backup.import(services.backup.export(false).bytes);
      expect(restored.server.deps.services.ladder.state()).toMatchObject({
        gradedPasses: { "6": 2 },
        levelUp: null,
      });
    } finally {
      await restored.close();
    }
    h.clock.advance(DAY);
    await recheck();
    expect((await state()).levelUp).toBeNull();
    await finish(BLUES);
    expect((await state()).levelUp?.to).toBe(8);
  });

  test("a different X2 on a different day counts when CF-T is released", async () => {
    await start(6, [BLUES, STANDARD]);
    await finish(BLUES);
    h.clock.advance(DAY);
    await release("X2", OTHER_BLUES);
    expect((await state()).levelUp).toBeNull();
    await release("CF-T", STANDARD);
    expect((await state()).levelUp?.to).toBe(8);
  });
});

describe("gym and manual practice", () => {
  for (const saved of [5, 6, 8]) {
    test(`gym sessions at level ${saved} stay on the selected level and resume the same study`, async () => {
      await start(saved);
      completeLesson("U07.L01");
      const plan = await request<GymPlan>("GET", "/gym");
      expect(plan.next).toMatchObject({ kind: "ladder", ladderLevel: saved, realism: 2 });
      const gym = await request<GymSession>("POST", "/gym/sessions", {
        sessionId: null,
        kind: "ladder",
        transcriptionId: null,
      });
      expect(gym.ladderLevel).toBe(saved);
      const item = await request<LadderItem>("POST", "/ladder/items", { sessionId: null, gymId: gym.gymId });
      expect(item).toMatchObject({ level: saved, realism: 2 });
      expect(item.song?.songId).toStartWith("study.");
      expect(await request("POST", "/ladder/items", NEXT)).toMatchObject({ itemId: item.itemId });
      expect(await request("POST", "/ladder/items", { ...NEXT, level: 4 })).toMatchObject({ level: 4 });
    });
  }

  test("a saved R0 exercise does not earn an R2 pass when finished later", async () => {
    await start(4, [FOLK]);
    const { ladder } = h.server.deps.repos;
    ladder.saveState(4, 0, NOW);
    const easier = await request<LadderItem>("POST", "/ladder/items", NEXT);
    ladder.saveState(4, 2, NOW);
    await submit(easier);
    expect(await state()).toMatchObject({ level: 4, realism: 2, history: [{ level: 4, realism: 0 }] });
    h.clock.advance(DAY);
    await submit(await request<LadderItem>("POST", "/ladder/items", NEXT));
    expect((await state()).levelUp).toBeNull();
    h.clock.advance(DAY);
    await submit(await request<LadderItem>("POST", "/ladder/items", NEXT));
    expect((await state()).levelUp?.to).toBe(5);
  });

  test("an easier practice item on the same day cannot take over a melody pass", async () => {
    await start(4, [FOLK]);
    const melody = await request<LadderItem>("POST", "/ladder/items", NEXT);
    await submit(melody);
    const drums = await request<LadderItem>("POST", "/ladder/items", { ...NEXT, level: 1 });
    await submit(drums);
    expect((await state()).history).toMatchObject([
      { level: 4, realism: 2 },
      { level: 1, realism: 0 },
    ]);
    h.clock.advance(DAY);
    await submit(await request<LadderItem>("POST", "/ladder/items", NEXT));
    expect((await state()).levelUp?.to).toBe(5);
  });

  test("resuming an unfinished L5 song in a gym session after realism rises still reports score, pass, and level-up in gym summary", async () => {
    await start(5, [FOLK, OTHER_FOLK, BLUES]);
    completeLesson("U07.L01");
    completeLesson("U11.L05");
    h.server.deps.repos.ladder.saveState(5, 0, NOW);
    // Start OTHER_FOLK at R0 and finish only phrase 1 so it stays unfinished.
    const started = await open(OTHER_FOLK);
    expect(started.realism).toBe(0);
    await submit(started, { phrase: 1 });
    // Finish FOLK and raise ladder realism to R2 before resuming OTHER_FOLK in a gym session.
    h.clock.advance(DAY);
    await finish(FOLK);
    h.server.deps.repos.ladder.saveState(5, 2, h.clock.now().toISOString());
    h.clock.advance(DAY);
    const ses = await request<{ id: string }>("POST", "/session/start", {
      kind: "gym",
      mapItemId: "GYM.01",
      targetMinutes: 20,
    });
    const gym = await request<GymSession>("POST", "/gym/sessions", {
      sessionId: ses.id,
      kind: "ladder",
      transcriptionId: null,
    });
    const resumed = await request<LadderItem>("POST", "/ladder/items", {
      sessionId: ses.id,
      gymId: gym.gymId,
      songId: OTHER_FOLK,
    });
    expect(resumed.itemId).toBe(started.itemId);
    const phrases = resumed.phrases ?? [];
    for (let phrase = 2; phrase <= phrases.length; phrase++) {
      await submit(resumed, { sessionId: ses.id, phrase });
    }
    const summary = h.server.deps.services.gym.summary(ses.id);
    expect(summary?.ladder).toMatchObject({
      level: 5,
      realism: 2,
      bestScore: 1,
      gradedPass: true,
      realismChange: null,
      levelUp: { to: 6 },
    });
    expect(h.server.deps.services.ladder.levelUpEarnedBy(ses.id)).toMatchObject({ to: 6 });
  });

  test("submitting a lower-level practice item before the gym item in the same session keeps gym summary and level-up", async () => {
    await start(4, [FOLK]);
    completeLesson("U07.L01");
    // Day 1: first R2 pass at L4.
    await submit(await request<LadderItem>("POST", "/ladder/items", NEXT));
    h.clock.advance(DAY);
    // Day 2: start a gym session, practice L1 first, then pass the L4 gym item.
    const ses = await request<{ id: string }>("POST", "/session/start", {
      kind: "gym",
      mapItemId: "GYM.01",
      targetMinutes: 20,
    });
    const gym = await request<GymSession>("POST", "/gym/sessions", {
      sessionId: ses.id,
      kind: "ladder",
      transcriptionId: null,
    });
    const practiceL1 = await request<LadderItem>("POST", "/ladder/items", { ...NEXT, level: 1 });
    await submit(practiceL1, { sessionId: ses.id });
    const gymItem = await request<LadderItem>("POST", "/ladder/items", {
      sessionId: ses.id,
      gymId: gym.gymId,
    });
    await submit(gymItem, { sessionId: ses.id });
    const summary = h.server.deps.services.gym.summary(ses.id);
    expect(summary?.ladder).toMatchObject({
      level: 4,
      realism: 2,
      bestScore: 1,
      gradedPass: true,
      levelUp: { to: 5 },
    });
    expect(h.server.deps.services.ladder.levelUpEarnedBy(ses.id)).toMatchObject({ to: 5 });
  });

  test("practicing a lower-level or easier-realism item between two high-scoring sessions does not break the realism-promotion streak", async () => {
    await start(4, [FOLK]);
    const { ladder } = h.server.deps.repos;
    ladder.saveState(4, 0, NOW);
    const savedR0 = await request<LadderItem>("POST", "/ladder/items", NEXT);
    ladder.saveState(4, 2, NOW);
    // Session 1 at L4 R2 with score >= 0.90.
    const first = await request<LadderItem>("POST", "/ladder/items", NEXT);
    expect((await submit(first)).realismChange).toBeNull();
    // Interleaved lower-level practice AND an easier saved R0 item.
    const lower = await request<LadderItem>("POST", "/ladder/items", { ...NEXT, level: 1 });
    await submit(lower);
    await submit(savedR0);
    // Session 2 on the next day at L4 R2 with score >= 0.90 should promote R2 -> R3.
    h.clock.advance(DAY);
    const second = await request<LadderItem>("POST", "/ladder/items", NEXT);
    const res = await submit(second);
    expect(res.realismChange).toEqual({ from: 2, to: 3 });
    expect((await state()).realism).toBe(3);
  });
});

describe("production study playback and project evidence", () => {
  async function ready(level: number) {
    await start(level);
    h.learner.grade = gradeExercise;
    h.learner.analyze = (code, opts) =>
      evaluateForGrading(code, opts as Parameters<typeof evaluateForGrading>[1]);
  }
  const detail = (item: LadderItem) =>
    request<LadderItem["project"]>("GET", `/transcriptions/${item.itemId}`);
  const answer = (
    item: LadderItem,
    code: string,
    parts: {
      stage?: string;
      phrase?: number;
      rung?: number;
      formMap?: { sections: string[]; bars: number[] };
    },
  ) =>
    request<LadderSubmitResult>("POST", `/ladder/items/${item.itemId}/submissions`, {
      sessionId: null,
      code,
      rung: 0,
      ...parts,
    });
  const form = (letters: string) => ({
    stage: "form",
    formMap: { sections: [...letters], bars: [1, 9, 17, 25] },
  });

  test("the task supplies its own tempo line even before Compound Meter, without unlocking any other tool", async () => {
    await ready(6);
    const before = h.server.deps.services.unlocks.usableIn(null);
    expect(before.has("tb.meter.compound")).toBeFalse();
    const item = await open("study.after-rain");
    const code = 'setcpm(58/2)\nbass: note("<f2 f2 f2 f2 bb1 bb1 f2 f2 c2 bb1 f2 f2>")';
    let inspected = false;
    h.learner.grade = async (req) => {
      const ctx = req.ctx.lint;
      expect(ctx.meter).toBe("6/8");
      expect(ctx.unlocked).toEqual(new Set([...before, "tb.meter.compound"]));
      const tools = h.server.deps.content.toolbox();
      expect(lintOak(code, { ...ctx, unlocked: before }, tools).locked).toContain("tb.meter.compound");
      expect(lintOak(code, ctx, tools).locked).not.toContain("tb.meter.compound");
      inspected = true;
      return gradeExercise(req);
    };
    expect((await answer(item, code, { stage: "bass" })).passed).toBeTrue();
    expect(inspected).toBeTrue();
    expect(h.server.deps.services.unlocks.usableIn(null)).toEqual(before);
  });

  test("the count and the learner’s instrument work in the blank editor without earning unlocks", async () => {
    await ready(5);
    const before = h.server.deps.services.unlocks.usableIn(null);
    const item = await open("study.rowan-steps");
    const code =
      'melody: n("<[0@2 2 4] [3 2 0@2] [~ -1 0 1] [2 ~] [0@2 2 4] [5 4 3@2] [~ 2 1 -1] [0 ~]>").scale("E4:minor").s("marimba")';
    let inspected = false;
    h.learner.grade = async (req) => {
      const ctx = req.ctx.lint;
      const tools = h.server.deps.content.toolbox();
      const shown = lintOak(code, ctx, tools);
      expect(shown.diagnostics.filter((d) => d.id === "code.setcpm-missing")).toHaveLength(0);
      expect(shown.locked).not.toContain("snd.marimba");
      const outside = lintOak(code, { ...ctx, transcription: false }, tools);
      expect(outside.diagnostics.map((d) => d.id)).toContain("code.setcpm-missing");
      expect(outside.locked).toContain("snd.marimba");
      expect(lintOak(`setcpm(88/3)\n${code}`, ctx, tools).ok).toBeFalse();
      inspected = true;
      return gradeExercise(req);
    };
    expect((await answer(item, code, { phrase: 1 })).passed).toBeTrue();
    expect(inspected).toBeTrue();
    expect(h.server.deps.services.unlocks.usableIn(null)).toEqual(before);
    const stored = await detail(item);
    expect(stored.versions.at(-1)?.code).toBe(code);
    expect(stored.relisten).toEqual({ version: 1, stage: "melody", bar: 3, focus: "notes" });
  });
  test("every source reaches the pattern player at the correct length, without leaking score or form", async () => {
    await ready(8);
    const listed = await pool();
    for (const score of OAK_STUDIES) {
      const row = listed.find((s) => s.songId === score.id);
      expect(row?.study).toEqual({ style: score.style, listenFor: score.listenFor });
      const item = await request<LadderItem>("POST", "/ladder/items", {
        ...NEXT,
        level: score.ladder,
        songId: score.id,
      });
      const p = await detail(item);
      expect(p.sourceKind).toBe("generated");
      expect(p.stimulus?.bars, score.id).toBe(score.answerKey.bars);
      expect(p.stimulus?.events.length).toBeGreaterThan(score.answerKey.bars);
      for (const [part, expression] of Object.entries(score.answerKey.layers)) {
        const track = part === "melody" ? "mel" : part;
        const instrument = /\.s\("([a-z]+)"\)/.exec(expression)?.[1];
        expect(instrument).toBeTruthy();
        expect(p.stimulus?.events.find((event) => event.track === track)?.s).toEqual(instrument);
      }
      expect(p.given?.swing).toEqual(score.swing ?? null);
      expect(p.study).toMatchObject({ passed: [], shown: [] });
      expect(p.study?.source).toBeUndefined();
      expect(item.project.study?.source).toBeUndefined();
      expect(JSON.stringify(item)).not.toContain("setcpm(");
      if (score.ladder === 8) {
        expect(row?.phrases).toEqual([]);
        expect(p.given?.form).toBeNull();
        expect(p.study?.phrases).toEqual([]);
        expect(JSON.stringify(item)).not.toContain(score.form);
      }
    }
  });

  test("the score opens only for a complete set of checks, and an edited miss is not a new pass", async () => {
    await ready(5);
    const item = await open("study.towpath");
    const code = studyOf("study.towpath")?.answerKey.code ?? "";
    const draft =
      'setcpm(88/4)\nlead: note("<[c4 e4 [g4 a4] g4] [e4 d4 e4 ~] [g4 g4 a4 e4] [d4 ~] [c4 e4 [g4 a4] g4] [a4 g4 e4 ~] [d4 e4 [g4 e4] d4] c4>")';
    const miss = 'setcpm(88/4)\nlead: note("f#4")';
    const first = await answer(item, draft, { phrase: 1 });
    expect(first).toMatchObject({ passed: true, gradedPass: false });
    // A manually saved version can carry diagnostic feedback, never a ladder check target.
    await request("POST", `/transcriptions/${item.itemId}/versions`, {
      sessionId: null,
      code: draft,
      result: first.result,
      ranOk: true,
    });
    expect((await detail(item)).study).toMatchObject({ passed: ["p1"], shown: [] });
    await request("PATCH", `/transcriptions/${item.itemId}`, { status: "done" });
    expect((await detail(item)).study?.source).toBeUndefined();
    await request("PATCH", `/transcriptions/${item.itemId}`, { status: "in_progress" });
    expect(await answer(item, miss, { phrase: 2 })).toMatchObject({ passed: false, gradedPass: false });
    expect((await detail(item)).study?.source).toBeUndefined();
    expect(await answer(item, draft, { phrase: 2 })).toMatchObject({ passed: true, gradedPass: true });
    expect((await detail(item)).study?.source).toBe(code);
    h.clock.advance(DAY);
    expect(await answer(item, miss, { phrase: 1 })).toMatchObject({ passed: false, gradedPass: false });
    expect(await detail(item)).toMatchObject({ gradedPass: true, study: { source: code } });
    expect(await answer(item, draft, { phrase: 1 })).toMatchObject({ passed: true, gradedPass: false });
    expect((await state()).history).toHaveLength(1);
    expect(await state()).toMatchObject({ gradedPasses: { "5": 1 } });
    const fresh = await open("study.towpath");
    expect(fresh.itemId).not.toBe(item.itemId);
    expect(fresh.project.study).toMatchObject({ passed: [], shown: [] });
    expect(fresh.project.study?.source).toBeUndefined();
    expect((await detail(item)).study?.source).toBe(code);
  });

  test("a shown blues part cannot earn independent credit by resubmission or a new day", async () => {
    await ready(6);
    const item = await open("study.after-rain");
    const code = studyOf("study.after-rain")?.answerKey.code ?? "";
    const skip = await h.json("POST", `/api/ladder/items/${item.itemId}/submissions`, {
      sessionId: null,
      code,
      stage: "changes",
      rung: 0,
    });
    expect(skip.status).toBe(409);
    expect((await answer(item, code, { stage: "bass", rung: 4 })).gradedPass).toBe(false);
    h.clock.advance(DAY);
    await answer(item, code, { stage: "bass" });
    expect((await detail(item)).study).toMatchObject({ passed: [], shown: ["bass"] });
    expect((await state()).history).toHaveLength(0);
    await answer(item, code, { stage: "changes" });
    for (const phrase of [1, 2, 3]) {
      expect((await detail(item)).study?.source).toBeUndefined();
      expect(await answer(item, code, { stage: "melody", phrase })).toMatchObject({
        passed: true,
        gradedPass: false,
      });
    }
    expect(await detail(item)).toMatchObject({ gradedPass: false, study: { source: code, shown: ["bass"] } });
    expect((await state()).gradedPasses["6"]).toBe(0);
  });

  test("a shown section survives an invalid draft, a whole-stage retry and the final reveal", async () => {
    await ready(8);
    const item = await open("study.night-window");
    const code = studyOf("study.night-window")?.answerKey.code ?? "";
    expect((await answer(item, "", form("ABAB"))).passed).toBe(false);
    expect((await detail(item)).given?.form).toBeNull();
    expect((await answer(item, "", form("AABA"))).passed).toBe(true);
    expect((await detail(item)).given?.form).toBe("AABA");
    expect((await detail(item)).study?.phrases).toHaveLength(4);
    await answer(item, "bass: note(", { stage: "bass", phrase: 1, rung: 4 });
    expect((await detail(item)).study?.shown).toEqual(["bass.1"]);
    await answer(item, code, { stage: "bass" });
    expect((await detail(item)).study).toMatchObject({
      passed: ["form", "bass.2", "bass.3", "bass.4"],
      shown: ["bass.1"],
    });
    await answer(item, code, { stage: "changes" });
    expect((await detail(item)).study?.source).toBeUndefined();
    expect((await answer(item, code, { stage: "melody", rung: 4 })).gradedPass).toBe(false);
    expect((await answer(item, code, { stage: "melody" })).gradedPass).toBe(false);
    expect(await detail(item)).toMatchObject({
      gradedPass: false,
      study: { source: code, shown: ["bass.1", "melody.1", "melody.2", "melody.3", "melody.4"] },
    });
    expect((await state()).gradedPasses["8"]).toBe(0);
  });

  test("the chooser and gym draw the same tune, including a guided replay after a previous pass", async () => {
    await start(5);
    const auto = () => request<LadderItem>("POST", "/ladder/items", NEXT);
    const first = async () => (await pool()).find((s) => s.level === 5);
    await finish("study.towpath");
    expect((await first())?.songId).toBe("study.ferry-light");
    const untouched = await auto();
    expect(untouched.song?.songId).toBe("study.ferry-light");
    const replay = await open("study.towpath");
    await submit(replay, { phrase: 1, rung: 4 });
    expect(await first()).toMatchObject({
      songId: "study.towpath",
      status: "open",
      started: true,
      clearedPhrases: [1],
      passedPhrases: [],
    });
    expect((await auto()).itemId).toBe(replay.itemId);
    await submit(replay, { phrase: 2 });
    expect(await first()).toMatchObject({ songId: "study.ferry-light", started: true });
    expect((await auto()).itemId).toBe(untouched.itemId);
    await finish("study.ferry-light");
    expect(await first()).toMatchObject({ songId: "study.rowan-steps", status: "open" });
    await finish("study.rowan-steps");
    expect(await first()).toMatchObject({ songId: "study.towpath", status: "done" });
    expect((await auto()).song?.songId).toBe("study.towpath");
  });

  test("a revealed form map advances the picker without counting as an independent stage", async () => {
    await start(8);
    const second = await open("study.blue-stair");
    await answer(second, "", { ...form("AABA"), rung: 4 });
    const rows = (await pool()).filter((s) => s.level === 8);
    expect(rows[0]).toMatchObject({
      songId: "study.blue-stair",
      started: true,
      passedStages: [],
      clearedStages: ["form"],
    });
    expect((await request<LadderItem>("POST", "/ladder/items", NEXT)).itemId).toBe(second.itemId);
    expect((await detail(second)).given?.form).toBe("ABAC");
    expect((await detail(second)).study?.source).toBeUndefined();
  });

  test("a full independent waltz, in sections, earns a single pass", async () => {
    await ready(8);
    const item = await open("study.blue-stair");
    const code = studyOf("study.blue-stair")?.answerKey.code ?? "";
    await answer(item, "", form("ABAC"));
    for (const stage of ["bass", "changes", "melody"])
      for (const phrase of [1, 2, 3, 4]) {
        expect((await detail(item)).study?.source).toBeUndefined();
        const last = stage === "melody" && phrase === 4;
        expect(await answer(item, code, { stage, phrase })).toMatchObject({ passed: true, gradedPass: last });
      }
    expect((await detail(item)).study?.source).toBe(code);
    expect((await state()).gradedPasses["8"]).toBe(1);
    expect((await answer(item, 'mel: note("c4")', { stage: "melody", phrase: 1 })).gradedPass).toBe(false);
    expect((await state()).gradedPasses["8"]).toBe(1);
  });
});
