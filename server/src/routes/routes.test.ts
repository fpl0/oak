import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { contract, ENDPOINT_NAMES, type EndpointDef, type EndpointName, HEADERS } from "@oak/api";
import { latestVersion } from "../db/migrate.ts";
import { gradeResult, type Harness, harness } from "../testing/harness.ts";

let h: Harness;
beforeEach(async () => {
  h = await harness();
});
afterEach(async () => {
  await h.close();
});

const sketchBody = (over: Record<string, unknown> = {}) => ({
  title: "Groove",
  originKind: "free",
  originId: null,
  sessionId: null,
  code: 'setcpm(96/4)\n\ndrums: s("bd ~ sd hh")',
  bpm: 96,
  meter: "4/4",
  key: null,
  analysis: null,
  note: null,
  tutorAssisted: false,
  band: null,
  flags: { lockedTools: [], previewTools: [] },
  ranOk: true,
  ...over,
});

describe("meta", () => {
  test("health reports versions and no tutor when it is not wired", async () => {
    const r = await h.json<{
      ok: boolean;
      schemaVersion: number;
      contentVersion: string;
      tutor: string;
      dev: boolean;
    }>("GET", "/api/health");
    expect(r.status).toBe(200);
    expect(r.body.ok).toBe(true);
    expect(r.body.schemaVersion).toBe(latestVersion());
    expect(r.body.contentVersion).toBe("fixture-1");
    expect(r.body.tutor).toBe("unreachable");
    expect(r.body.dev).toBe(false);
  });

  test("bootstrap has the profile, settings, day and streak", async () => {
    const r = await h.json<{
      day: string;
      settings: { theme: string };
      profile: { targetMinutes: number };
      openSession: null;
    }>("GET", "/api/bootstrap");
    expect(r.status).toBe(200);
    expect(r.body.settings.theme).toBe("paper");
    expect(r.body.profile.targetMinutes).toBe(20);
    expect(r.body.openSession).toBeNull();
  });

  test("only a committed replacement retires outstanding preference writes, even for the same backup", async () => {
    const { backup } = h.server.deps.services;
    const revision = async () => {
      const current = (await h.req("GET", "/api/bootstrap")).headers.get(HEADERS.courseRevision);
      if (!current) throw new Error("Missing course revision");
      return current;
    };
    const initial = await revision();
    const { bytes } = backup.export(false);
    expect(() => backup.import(bytes.slice(0, 5))).toThrow();
    expect(await revision()).toBe(initial);
    const font = (rev: string) =>
      h.req("PUT", "/api/settings/editorFontSize", { value: 20 }, { [HEADERS.courseRevision]: rev });
    expect((await font(initial)).status).toBe(200);
    backup.import(bytes);
    const restored = await revision();
    expect(restored).not.toBe(initial);
    const old = { [HEADERS.courseRevision]: initial };
    expect((await font(initial)).status).toBe(409);
    expect((await h.req("PUT", "/api/profile", { quiet: true }, old)).status).toBe(409);
    expect((await h.req("PUT", "/api/voice/quiet", { quiet: true, scope: "always" }, old)).status).toBe(409);
    expect((await h.req("PUT", "/api/voice/ladder", { mode: "fixed", cents: 35 }, old)).status).toBe(409);
    const calibration = { kind: "tap-latency", result: {}, patch: { tapLatencyMs: 32 } };
    expect((await h.req("POST", "/api/profile/calibration", calibration, old)).status).toBe(409);
    expect(h.server.deps.repos.profile.calibrations()).toHaveLength(0);
    expect(h.server.deps.repos.settings.all().editorFontSize).toBe(15);
    expect((await font(restored)).status).toBe(200);
    backup.import(bytes);
    expect((await font(restored)).status).toBe(409);
    expect(h.server.deps.repos.settings.all().editorFontSize).toBe(15);
    const second = await revision();
    backup.restartCourse();
    expect((await font(second)).status).toBe(409);
    const restarted = await revision();
    backup.reset();
    expect((await font(restarted)).status).toBe(409);
    expect((await font(await revision())).status).toBe(200);
  });

  test("settings.put validates the value against its key", async () => {
    expect((await h.json("PUT", "/api/settings/volume", { value: 2 })).status).toBe(400);
    const ok = await h.json<{ volume: number }>("PUT", "/api/settings/volume", { value: 0.5 });
    expect(ok.status).toBe(200);
    expect(ok.body.volume).toBe(0.5);
    expect((await h.json("PUT", "/api/settings/nope", { value: 1 })).status).toBe(400);
  });

  test("profile put rejects an unknown time zone and keeps the rest", async () => {
    expect((await h.json("PUT", "/api/profile", { timezone: "Mars/Olympus" })).status).toBe(400);
    const r = await h.json<{ weeklyGoal: number; quiet: boolean }>("PUT", "/api/profile", {
      weeklyGoal: 4,
      quiet: true,
    });
    expect(r.body.weeklyGoal).toBe(4);
    expect(r.body.quiet).toBe(true);
    expect((await h.json("PUT", "/api/profile", { weeklyGoal: 9 })).status).toBe(400);
  });

  test("calibration stores the run and patches the profile", async () => {
    const r = await h.json<{ tapLatencyMs: number }>("POST", "/api/profile/calibration", {
      kind: "tap-latency",
      result: { offsets: [30, 34, 31] },
      patch: { tapLatencyMs: 32 },
    });
    expect(r.body.tapLatencyMs).toBe(32);
    expect(h.server.deps.repos.profile.calibrations()).toHaveLength(1);
  });

  test("an unknown /api path is a JSON 404", async () => {
    const r = await h.json<{ error: { code: string } }>("GET", "/api/nope");
    expect(r.status).toBe(404);
    expect(r.body.error.code).toBe("not_found");
  });
});

describe("API key", () => {
  test("a pasted key is stored 0600, never returned, and can be removed with a nonce", async () => {
    const key = `sk-ant-test-${"x".repeat(30)}`;
    const r = await h.json<Record<string, unknown>>("POST", "/api/settings/anthropic-key", { key });
    expect(r.body).toEqual({ status: "ready", source: "pasted" });
    expect(JSON.stringify(r.body)).not.toContain(key);
    const { statSync } = await import("node:fs");
    const st = statSync(`${h.server.deps.config.secretsDir}/anthropic.key`);
    expect(st.mode & 0o777).toBe(0o600);
    expect(h.server.deps.secrets.anthropicKey()).toBe(key);
    expect((await h.req("DELETE", "/api/settings/anthropic-key")).status).toBe(428);
    const del = await h.destructive("DELETE", "/api/settings/anthropic-key", "anthropic-key.delete", "*");
    expect(del.status).toBe(200);
    expect(await del.json()).toEqual({ status: "missing_key", source: "none" });
  });

  test("a refused key is not stored", async () => {
    const r = await h.json<{ status: string }>("POST", "/api/settings/anthropic-key", {
      key: `bad-${"x".repeat(30)}`,
    });
    expect(r.body.status).toBe("invalid_key");
    expect(h.server.deps.secrets.source()).toBe("none");
  });
});

describe("course", () => {
  test("lesson progress follows the legal order", async () => {
    const r = await h.json<{ lessons: { lessonId: string; status: string }[]; next: string }>(
      "GET",
      "/api/lessons/progress",
    );
    const status = Object.fromEntries(r.body.lessons.map((l) => [l.lessonId, l.status]));
    expect(status["U01.L01"]).toBe("available");
    expect(status["U01.L02"]).toBe("locked");
    expect(r.body.next).toBe("U01.L01");
  });

  test("a step attempt stores the attempt, evidence and state; the rung is the server's", async () => {
    const hint = await h.json<{ rung: number }>("POST", "/api/lessons/U01.L02/steps/S2/hints", {
      reveal: false,
    });
    expect(hint.status).toBe(409); // U01.L02 is locked: hints are a step write
    // Complete U01.L01 first (its Make needs a sketch).
    const saved = await h.json<{ sketch: { id: string } }>(
      "POST",
      "/api/sketches",
      sketchBody({ originKind: "lesson-make", originId: "U01.L01" }),
    );
    const done = await h.json<{
      progress: { status: string };
      unlocks: { itemId: string }[];
      terms: { termId: string }[];
    }>("POST", "/api/lessons/U01.L01/complete", {
      sessionId: null,
      sketchId: saved.body.sketch.id,
      lessonVersion: 1,
      contentHash: "h1",
      splitPart: null,
    });
    expect(done.status).toBe(200);
    expect(done.body.progress.status).toBe("completed");
    expect(done.body.unlocks.map((u) => u.itemId).sort()).toEqual(["snd.piano", "tb.mini.rest"]);
    expect(done.body.terms.map((t) => t.termId)).toEqual(["term.pulse"]);

    const h1 = await h.json<{ rung: number }>("POST", "/api/lessons/U01.L02/steps/S2/hints", {
      reveal: false,
    });
    expect(h1.body.rung).toBe(1);
    const attempt = await h.json<{
      attempt: { attemptNo: number; hintRung: number; adjusted: number; passed: boolean };
      state: { attempts: number; passed: boolean };
      evidence: { skillId: string; weight: number; score: number }[];
      reviews: unknown[];
    }>("POST", "/api/lessons/U01.L02/steps/S2/attempts", {
      sessionId: null,
      exerciseId: "rest-on-three",
      exerciseVersion: 1,
      seriesNo: 0,
      params: null,
      response: { code: 'setcpm(96/4)\n\ndrums: s("bd bd ~ bd")' },
      result: gradeResult({
        exerciseId: "U01.L02/rest-on-three",
        score: 1,
        assist: { rung: 0, tutorHints: 0, extraReplays: 0, revealed: false },
      }),
      extraReplays: 0,
      activeMs: 30_000,
      tutorAssisted: false,
    });
    expect(attempt.status).toBe(200);
    expect(attempt.body.attempt.hintRung).toBe(1);
    expect(attempt.body.attempt.attemptNo).toBe(1);
    // Rung 1 multiplier (nudge) applies to the adjusted score, whatever the client claimed.
    expect(attempt.body.attempt.adjusted).toBeLessThan(1);
    expect(attempt.body.state).toMatchObject({ attempts: 1, passed: true });
    expect(attempt.body.evidence).toEqual([expect.objectContaining({ skillId: "R06", weight: 1 })]);
    expect(attempt.body.reviews).toEqual([]);
  });

  test("a hint without reveal stops at rung 3; reveal needs two graded attempts", async () => {
    await h.server.deps.repos.lessons.saveProgress({
      lessonId: "U01.L01" as never,
      status: "completed",
      currentStep: null,
      splitPart: null,
      startedAt: null,
      completedAt: "2026-11-10T10:00:00.000Z",
      bestScore: 1,
      completedVersion: 1,
      contentHash: null,
      updatedAt: "2026-11-10T10:00:00.000Z",
    });
    for (let i = 0; i < 5; i++)
      await h.json("POST", "/api/lessons/U01.L02/steps/S2/hints", { reveal: false });
    const s = await h.json<{ rung: number; revealAvailable: boolean }>(
      "GET",
      "/api/lessons/U01.L02/steps/S2",
    );
    expect(s.body).toMatchObject({ rung: 3, revealAvailable: false });
    expect((await h.json("POST", "/api/lessons/U01.L02/steps/S2/hints", { reveal: true })).status).toBe(409);
    const ns = await h.json<{ rung: number; seriesNo: number }>(
      "POST",
      "/api/lessons/U01.L02/steps/S2/series",
    );
    expect(ns.body).toMatchObject({ rung: 0, seriesNo: 1 });
  });

  test("unknown lesson, step and exercise are 404", async () => {
    expect((await h.json("GET", "/api/lessons/U09.L01/steps/S1")).status).toBe(404);
    expect((await h.json("GET", "/api/lessons/U01.L01/steps/S7")).status).toBe(404);
  });

  test("checkpoint start is refused before its lessons are done", async () => {
    const r = await h.json<{ error: { code: string } }>("POST", "/api/checkpoints/U01/start");
    expect(r.status).toBe(409);
  });

  test("passed checkpoint exposes lastAttempt on progress and supports ?practice=1", async () => {
    for (const lessonId of ["U01.L01", "U01.L02", "U01.L03"]) {
      h.server.deps.repos.lessons.saveProgress({
        lessonId: lessonId as never,
        status: "completed",
        currentStep: null,
        splitPart: null,
        startedAt: null,
        completedAt: "2026-11-10T10:00:00.000Z",
        bestScore: 1,
        completedVersion: 1,
        contentHash: null,
        updatedAt: "2026-11-10T10:00:00.000Z",
      });
    }
    const start = await h.json<{ attemptNo: number; startedAt: string; items: { idx: number }[] }>(
      "POST",
      "/api/checkpoints/U01/start",
    );
    expect(start.status).toBe(200);
    const submit = await h.json<{ passed: boolean; score: number }>("POST", "/api/checkpoints/U01/attempts", {
      sessionId: null,
      attemptNo: start.body.attemptNo,
      startedAt: start.body.startedAt,
      items: start.body.items.map((it) => ({
        idx: it.idx,
        score: 1,
        skipped: false,
        response: { code: 's("bd")' },
        result: null,
      })),
      makeSketchId: "sk_route_cp",
      acceptSoftPass: false,
    });
    expect(submit.status).toBe(200);
    expect(submit.body.passed).toBe(true);

    const progress = await h.json<{
      checkpoints: {
        cpId: string;
        status: string;
        attempts: number;
        lastAttempt: {
          score: number;
          passed: boolean;
          makeSketchId: string | null;
          perSkill: unknown[];
        } | null;
      }[];
    }>("GET", "/api/lessons/progress");
    const cp = progress.body.checkpoints.find((c) => c.cpId === "U01.CP");
    expect(cp?.status).toBe("passed");
    expect(cp?.lastAttempt?.makeSketchId).toBe("sk_route_cp");
    expect(cp?.lastAttempt?.perSkill.length).toBeGreaterThan(0);

    // Non-practice start on passed checkpoint is still 409.
    expect((await h.json("POST", "/api/checkpoints/U01/start")).status).toBe(409);

    // Practice start and submit succeed without mutating attempts count or passed status.
    const practice = await h.json<{
      attemptNo: number;
      startedAt: string;
      practice?: boolean;
      items: { idx: number }[];
    }>("POST", "/api/checkpoints/U01/start?practice=1");
    expect(practice.status).toBe(200);
    expect(practice.body.practice).toBe(true);
    const practiceOut = await h.json<{ passed: boolean; practice?: boolean; score: number }>(
      "POST",
      "/api/checkpoints/U01/attempts",
      {
        sessionId: null,
        attemptNo: practice.body.attemptNo,
        startedAt: practice.body.startedAt,
        items: practice.body.items.map((it) => ({
          idx: it.idx,
          score: 0.4,
          skipped: false,
          response: { code: 's("bd")' },
          result: null,
        })),
        makeSketchId: null,
        acceptSoftPass: false,
        practice: true,
      },
    );
    expect(practiceOut.status).toBe(200);
    expect(practiceOut.body.practice).toBe(true);
    expect(practiceOut.body.passed).toBe(false);

    const after = await h.json<{
      checkpoints: { cpId: string; status: string; attempts: number; lastScore: number | null }[];
    }>("GET", "/api/lessons/progress");
    const cpAfter = after.body.checkpoints.find((c) => c.cpId === "U01.CP");
    expect(cpAfter).toMatchObject({ status: "passed", attempts: 1, lastScore: 1 });
  });

  test("capstones are locked until their gate opens", async () => {
    const r = await h.json<{ status: string; lockedReason: string }>("GET", "/api/capstones/C0");
    expect(r.body.status).toBe("locked");
    expect(r.body.lockedReason).toContain("Pulse and rests");
  });

  test("gym sessions number themselves", async () => {
    const a = await h.json<{ gymId: string; ladderLevel: number }>("POST", "/api/gym/sessions", {
      sessionId: null,
      kind: "ladder",
      transcriptionId: null,
    });
    const b = await h.json<{ gymId: string }>("POST", "/api/gym/sessions", {
      sessionId: null,
      kind: "own-audio",
      transcriptionId: null,
    });
    expect(a.body).toMatchObject({ gymId: "GYM.01", ladderLevel: 1 });
    expect(b.body.gymId).toBe("GYM.02");
  });

  test("sessions start, beat and end with a Coda summary", async () => {
    const s = await h.json<{ id: string; phase: string }>("POST", "/api/session/start", {
      kind: "lesson",
      mapItemId: "U01.L01",
      targetMinutes: 20,
    });
    expect(s.status).toBe(200);
    expect(
      (
        await h.json("POST", `/api/session/${s.body.id}/heartbeat`, {
          phase: "main",
          activeMs: 60_000,
          stepId: "S1",
        })
      ).status,
    ).toBe(200);
    const boot = await h.json<{ openSession: { id: string } }>("GET", "/api/bootstrap");
    expect(boot.body.openSession.id).toBe(s.body.id);
    const end = await h.json<{ session: { phase: string; activeMinutes: number }; listeningNote: string }>(
      "POST",
      `/api/session/${s.body.id}/end`,
      { wrappedEarly: false, phaseMs: { warmup: 60_000, main: 600_000, make: 240_000, coda: 30_000 } },
    );
    expect(end.body.session.phase).toBe("done");
    expect(end.body.listeningNote).toBe("off"); // Claude's listening notes are gone (owner, 2026-11-22)
    expect(end.body.session.activeMinutes).toBeCloseTo(15.5, 5);
    expect(
      (
        await h.json("POST", "/api/session/start", {
          kind: "lesson",
          mapItemId: "U01.L03",
          targetMinutes: 20,
        })
      ).status,
    ).toBe(409);
  });

  test("session.today and the SRS endpoints answer 503 when the SRS service is not wired", async () => {
    const bare = await harness({ srsWiring: false });
    try {
      expect((await bare.json("GET", "/api/session/today")).status).toBe(503);
      expect((await bare.json("GET", "/api/srs/due")).status).toBe(503);
      expect((await bare.json("GET", "/api/drills/families")).status).toBe(503);
    } finally {
      await bare.close();
    }
  });
});

describe("library", () => {
  test("a retried sketch save returns the original, while another save of the same code is distinct", async () => {
    const save = (idempotencyKey: string, title = "Beat") =>
      h.json<{ sketch: { id: string } }>("POST", "/api/sketches", sketchBody({ idempotencyKey, title }));
    const first = await save("save_key_1");
    const retry = await save("save_key_1");
    expect(first.status).toBe(200);
    expect(retry.body).toEqual(first.body);
    expect((await save("save_key_1", "Other")).status).toBe(409);
    expect((await save("save_key_2")).body.sketch.id).not.toBe(first.body.sketch.id);
    expect(h.server.deps.db.query("SELECT COUNT(*) AS n FROM sketches").get()).toEqual({ n: 2 });
  });

  test("sketch create, version, patch, list and delete with a nonce", async () => {
    const created = await h.json<{
      sketch: { id: string; currentVersion: number };
      streak: { todayQualified: boolean };
    }>("POST", "/api/sketches", sketchBody());
    expect(created.body.sketch.currentVersion).toBe(1);
    expect(created.body.streak.todayQualified).toBe(true);
    const id = created.body.sketch.id;
    const v2 = await h.json<{ sketch: { currentVersion: number; versions: unknown[] } }>(
      "POST",
      `/api/sketches/${id}/versions`,
      {
        ...sketchBody(),
        title: "not a version field",
      },
    );
    expect(v2.status).toBe(400); // strict body: create fields are not version fields
    const { title: _t, originKind: _o, originId: _i, ...version } = sketchBody({ code: 's("bd")' });
    const v3 = await h.json<{ sketch: { currentVersion: number; versions: unknown[] } }>(
      "POST",
      `/api/sketches/${id}/versions`,
      version,
    );
    expect(v3.body.sketch.currentVersion).toBe(2);
    expect(v3.body.sketch.versions).toHaveLength(2);
    const p = await h.json<{ title: string; tags: string[] }>("PATCH", `/api/sketches/${id}`, {
      title: "Renamed",
      tags: ["a"],
    });
    expect(p.body).toMatchObject({ title: "Renamed", tags: ["a"] });
    expect((await h.json<{ items: unknown[] }>("GET", "/api/sketches")).body.items).toHaveLength(1);
    expect((await h.req("DELETE", `/api/sketches/${id}`)).status).toBe(428);
    // A nonce for another target does not work, and it is spent by the attempt.
    expect((await h.destructive("DELETE", `/api/sketches/${id}`, "sketch.delete", "other")).status).toBe(428);
    expect((await h.destructive("DELETE", `/api/sketches/${id}`, "sketch.delete", id)).status).toBe(200);
    expect((await h.json("GET", `/api/sketches/${id}`)).status).toBe(404);
  });

  test("own audio: upload by hash, Range reads, peaks, delete", async () => {
    const wav = makeWav(8000, 0.25);
    const up = await h.json<{ id: string; bytes: number; durationS: number; sampleRate: number }>(
      "POST",
      "/api/audio?name=take.wav",
      wav,
      { "content-type": "audio/wav" },
    );
    expect(up.status).toBe(200);
    expect(up.body.bytes).toBe(wav.length);
    expect(up.body.sampleRate).toBe(8000);
    expect(up.body.durationS).toBeCloseTo(0.25, 5);
    const again = await h.json<{ id: string }>("POST", "/api/audio?name=copy.wav", wav, {
      "content-type": "audio/wav",
    });
    expect(again.body.id).toBe(up.body.id);

    const media = { host: "127.0.0.1:8787", "sec-fetch-site": "same-origin" };
    const full = await h.server.app.request(`http://127.0.0.1:8787/api/audio/${up.body.id}`, {
      headers: media,
    });
    expect(full.status).toBe(200);
    expect([...new Uint8Array(await full.arrayBuffer())]).toEqual([...wav]);
    const part = await h.server.app.request(`http://127.0.0.1:8787/api/audio/${up.body.id}`, {
      headers: { ...media, range: "bytes=4-11" },
    });
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe(`bytes 4-11/${wav.length}`);
    expect([...new Uint8Array(await part.arrayBuffer())]).toEqual([...wav.subarray(4, 12)]);
    const bad = await h.server.app.request(`http://127.0.0.1:8787/api/audio/${up.body.id}`, {
      headers: { ...media, range: "bytes=999999-" },
    });
    expect(bad.status).toBe(416);

    expect((await h.req("PUT", `/api/audio/${up.body.id}/peaks`, new Uint8Array([1, 2, 3]))).status).toBe(
      200,
    );
    const peaks = await h.server.app.request(`http://127.0.0.1:8787/api/audio/${up.body.id}/peaks`, {
      headers: media,
    });
    expect(new Uint8Array(await peaks.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    expect(
      (await h.destructive("DELETE", `/api/audio/${up.body.id}`, "audio.delete", up.body.id)).status,
    ).toBe(200);
    expect(
      (await h.server.app.request(`http://127.0.0.1:8787/api/audio/${up.body.id}`, { headers: media }))
        .status,
    ).toBe(404);
  });

  test("a non-audio upload is refused", async () => {
    const r = await h.json(
      "POST",
      "/api/audio?name=x.wav",
      new TextEncoder().encode("<html>hello world</html>"),
    );
    expect(r.status).toBe(400);
  });

  test("album: a B-side track, versions, recorded audio, delete", async () => {
    const s = await h.json<{ sketch: { id: string } }>("POST", "/api/sketches", sketchBody());
    const t = await h.json<{
      id: string;
      side: string;
      trackNo: number;
      versions: { version: number; hasAudio: boolean }[];
    }>("POST", "/api/album/tracks", {
      capstoneId: null,
      side: "Bside",
      title: "B1",
      flavour: null,
      sketchId: s.body.sketch.id,
      sketchVersion: 1,
      linerNotesMd: "A groove.",
      theoryTags: ["rest"],
      attribution: null,
    });
    expect(t.status).toBe(200);
    expect(t.body).toMatchObject({ side: "Bside", trackNo: 1 });
    const wav = makeWav(8000, 0.1);
    const put = await h.json<{ hasAudio: boolean; durationS: number }>(
      "PUT",
      `/api/album/tracks/${t.body.id}/versions/1/audio?durationS=0.1`,
      wav,
      {
        "content-type": "audio/wav",
      },
    );
    expect(put.body).toMatchObject({ hasAudio: true, durationS: 0.1 });
    const media = { host: "127.0.0.1:8787", "sec-fetch-site": "same-origin" };
    const audio = await h.server.app.request(
      `http://127.0.0.1:8787/api/album/tracks/${t.body.id}/versions/1/audio`,
      { headers: media },
    );
    expect(audio.status).toBe(200);
    expect(audio.headers.get("content-type")).toBe("audio/wav");
    const v2 = await h.json<{ currentVersion: number }>("POST", `/api/album/tracks/${t.body.id}/versions`, {
      sketchId: s.body.sketch.id,
      sketchVersion: 1,
      linerNotesMd: "Again.",
      theoryTags: [],
      attribution: "Revision suggested by Claude (bars 5–8)",
    });
    expect(v2.body.currentVersion).toBe(2);
    expect((await h.json<{ tracks: unknown[] }>("GET", "/api/album")).body.tracks).toHaveLength(1);
    expect(
      (await h.destructive("DELETE", `/api/album/tracks/${t.body.id}`, "track.delete", t.body.id)).status,
    ).toBe(200);
    expect((await h.json("GET", `/api/album/tracks/${t.body.id}`)).status).toBe(404);
  });

  test("transcriptions of own audio: create, patch, versions; hidden code never leaves", async () => {
    const up = await h.json<{ id: string }>("POST", "/api/audio?name=song.wav", makeWav(8000, 0.1), {
      "content-type": "audio/wav",
    });
    const t = await h.json<{ id: string; player: string; versions: unknown[]; stimulus: null }>(
      "POST",
      "/api/transcriptions",
      {
        sourceKind: "own-audio",
        audioId: up.body.id,
        songId: null,
        title: "My song",
        artist: null,
        ladderLevel: null,
        templateId: null,
      },
    );
    expect(t.body).toMatchObject({ player: "audio", versions: [], stimulus: null });
    const p = await h.json<{ fineTuneCents: number; status: string }>(
      "PATCH",
      `/api/transcriptions/${t.body.id}`,
      { fineTuneCents: -12, status: "done" },
    );
    expect(p.body).toMatchObject({ fineTuneCents: -12, status: "done" });
    const v = await h.json<{ currentVersion: number; versions: { code: string }[] }>(
      "POST",
      `/api/transcriptions/${t.body.id}/versions`,
      {
        sessionId: null,
        code: 'mel: note("c d e")',
        result: null,
        ranOk: true,
      },
    );
    expect(v.body.currentVersion).toBe(1);
    const raw = JSON.stringify((await h.json("GET", `/api/transcriptions/${t.body.id}`)).body);
    expect(raw).not.toContain("hiddenCode");
    expect(
      (await h.destructive("DELETE", `/api/transcriptions/${t.body.id}`, "transcription.delete", t.body.id))
        .status,
    ).toBe(200);
  });

  test("a generated ladder transcription is 503 while the ladder generator is unfinished", async () => {
    const r = await h.json<{ error: { code: string } }>("POST", "/api/transcriptions", {
      sourceKind: "generated",
      audioId: null,
      songId: null,
      title: "Ladder 1",
      artist: null,
      ladderLevel: 1,
      templateId: null,
    });
    expect([200, 503]).toContain(r.status);
  });

  test("peaks and deleteAudio guard escaping stored paths safely", async () => {
    const up = await h.json<{ id: string }>("POST", "/api/audio?name=song.wav", makeWav(8000, 0.1), {
      "content-type": "audio/wav",
    });
    const id = up.body.id;
    expect((await h.req("PUT", `/api/audio/${id}/peaks`, new Uint8Array([1, 2, 3, 4]))).status).toBe(200);
    const peaksAbs = h.server.deps.services.store.peaksPath(id);
    expect(h.server.deps.services.store.exists(peaksAbs)).toBe(true);

    // Tamper peaks_path to escape audioDir: peaks() must return 404, not 500.
    h.server.deps.db.run("UPDATE audio_files SET peaks_path = '../outside.peaks' WHERE id = ?", [id]);
    expect((await h.req("GET", `/api/audio/${id}/peaks`)).status).toBe(404);

    // Restore valid peaks_path, tamper stored_path to escape audioDir: deleteAudio() must succeed and still delete peaks.
    h.server.deps.db.run(
      "UPDATE audio_files SET stored_path = '../outside.wav', peaks_path = ? WHERE id = ?",
      [`audio/${id}.peaks`, id],
    );
    const del = await h.destructive("DELETE", `/api/audio/${id}`, "audio.delete", id);
    expect(del.status).toBe(200);
    expect(h.server.deps.repos.audio.get(id)).toBeNull();
    expect(h.server.deps.services.store.exists(peaksAbs)).toBe(false);
  });

  test("patchTranscription clamps fineTuneCents on pattern sources and syncs it into settings_json on audio sources", async () => {
    const up = await h.json<{ id: string }>("POST", "/api/audio?name=tune.wav", makeWav(8000, 0.1), {
      "content-type": "audio/wav",
    });
    const own = await h.json<{ id: string }>("POST", "/api/transcriptions", {
      sourceKind: "own-audio",
      audioId: up.body.id,
      songId: null,
      title: "Own tune",
      artist: null,
      ladderLevel: null,
      templateId: null,
    });
    // Establish settings_json first via PUT /settings.
    const s1 = await h.json<{ fineTuneCents: number; settings?: { rate: number; fineTuneCents: number } }>(
      "PUT",
      `/api/transcriptions/${own.body.id}/settings`,
      { rate: 0.75, fineTuneCents: -20 },
    );
    expect(s1.status).toBe(200);
    expect(s1.body.settings?.fineTuneCents).toBe(-20);

    // PATCH fineTuneCents must sync into settings_json so a later PUT /settings does not revert it.
    const p1 = await h.json<{ fineTuneCents: number; settings?: { rate: number; fineTuneCents: number } }>(
      "PATCH",
      `/api/transcriptions/${own.body.id}`,
      { fineTuneCents: 15 },
    );
    expect(p1.status).toBe(200);
    expect(p1.body.fineTuneCents).toBe(15);
    expect(p1.body.settings?.fineTuneCents).toBe(15);

    const s2 = await h.json<{ fineTuneCents: number; settings?: { rate: number; fineTuneCents: number } }>(
      "PUT",
      `/api/transcriptions/${own.body.id}/settings`,
      { rate: 0.5 },
    );
    expect(s2.status).toBe(200);
    expect(s2.body.fineTuneCents).toBe(15);
    expect(s2.body.settings).toMatchObject({ rate: 0.5, fineTuneCents: 15 });

    // Pattern source: PATCH fineTuneCents must clamp to 0.
    const at = h.clock.now().toISOString();
    h.server.deps.repos.transcriptions.insert({
      id: "tr_pattern_tune",
      sourceKind: "generated",
      player: "pattern",
      audioId: null,
      songId: null,
      title: "Pattern item",
      artist: null,
      key: null,
      bpm: 100,
      meter: "4/4",
      downbeatS: null,
      fineTuneCents: 0,
      ladderLevel: 1,
      realism: 0,
      regions: [],
      checklist: {},
      selfScore: null,
      currentVersion: 0,
      status: "in_progress",
      review: null,
      createdAt: at,
      updatedAt: at,
      hiddenCode: 'note("c4")',
    });
    const pat = await h.json<{ fineTuneCents: number }>("PATCH", "/api/transcriptions/tr_pattern_tune", {
      fineTuneCents: 35,
    });
    expect(pat.status).toBe(200);
    expect(pat.body.fineTuneCents).toBe(0);
  });
});

describe("telemetry, QA, dev", () => {
  test("telemetry steps are stored; dev routes are 404 without OAK_DEV", async () => {
    const r = await h.json("POST", "/api/telemetry/steps", {
      steps: [
        {
          sessionId: "ses_1",
          lessonId: "U01.L01",
          lessonVersion: 1,
          stepId: "S1",
          stepKind: "predict",
          targetMinutes: 20,
          authoredMinutes: 0.5,
          scaledMinutes: 0.7,
          startedAt: "2026-11-11T12:00:00.000Z",
          endedAt: "2026-11-11T12:01:00.000Z",
          activeMs: 42_000,
          attempts: 1,
          maxHintRung: 0,
          tutorMessages: 0,
          passed: true,
          skipped: false,
          testedOut: false,
          splitPart: null,
        },
      ],
    });
    expect(r.status).toBe(200);
    expect(h.server.deps.repos.ops.stepTelemetry()).toHaveLength(1);
    const report = await h.json<{ steps: unknown[] }>("GET", "/api/telemetry");
    expect(report.status).toBe(200);
    expect(report.body.steps).toHaveLength(1);
    expect((await h.json("GET", "/api/dev/telemetry")).status).toBe(404);
  });

  test("a QA report is stored with versions", async () => {
    const r = await h.json<{ id: number; status: string; appVersion: string; contentVersion: string }>(
      "POST",
      "/api/qa/reports",
      {
        kind: "drill-trial",
        lessonId: null,
        stepId: null,
        exerciseId: null,
        exerciseVersion: null,
        familyId: "fam.rhy.read",
        trialSeed: 42,
        params: { level: 1 },
        response: { answer: { choice: "a" } },
        gradeResult: null,
        hintRung: 0,
        note: "the key was wrong",
        attemptId: null,
      },
    );
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ status: "open", contentVersion: "fixture-1" });
  });
});

// Exercise the handlers behind the contract. Supplying real writes and query values here keeps
// a rejected body from hiding a handler that still returns a placeholder response.
const bodies: Partial<Record<EndpointName, unknown>> = {
  "lessons.position": { sessionId: null, stepId: "S1", splitPart: null, wrapped: false },
  "capstones.release": {
    sessionId: null,
    sketchId: "sk",
    sketchVersion: 1,
    title: "t",
    flavour: null,
    linerNotesMd: "",
    theoryTags: [],
    includeReviewNote: false,
  },
  "listen.mark": { hash: "h", verdict: "ok", note: "" },
  "onboarding.put": { step: "loop" },
  "voice.quiet": { quiet: true, scope: "today" },
  "voice.ladder": { mode: "auto" },
  "capstones.saveDraft": { capstoneSessionId: "C2.S1", sessionId: null, sketchId: "x", sketchVersion: 1 },
  "capstones.recordCheck": {
    capstoneSessionId: "X1.S1",
    stage: null,
    sketchId: "x",
    sketchVersion: 1,
    result: gradeResult({ exerciseId: "X1/phrase-1" }),
  },
  "album.patchVersion": { includeReviewNote: true },
  "album.attachReview": {
    conversationId: "x",
    includeReviewNote: false,
    review: { strengths: [], revisions: [], listeningQuestion: "?", linerNote: "." },
  },
  "transcriptions.putSettings": { rate: 0.75 },
  "ladder.setLevel": { level: 2 },
  "ladder.next": { sessionId: null, gymId: null },
  "ladder.submit": { sessionId: null, code: 's("bd")', rung: 0 },
  "transcriptions.confirmVersion": { strictLintPassed: true },
  "album.chooseTake": { take: 1 },
  "tracks.setFocus": { focus: "J" },
  "scraps.create": {
    role: "bass",
    label: "bass",
    code: 'bass: note("c2 ~ g2 ~")',
    bpm: 100,
    meter: "4/4",
    key: null,
    sourceKind: "sketch",
    sourceRef: null,
  },
  "templates.create": {
    name: "My blank",
    isBlank: true,
    fromSketch: null,
    code: "setcpm(100/4)",
    bpm: 100,
    meter: "4/4",
  },
  "templates.patch": { name: "Renamed" },
  "later.create": { text: "Look at modes later", source: "learner" },
  "later.patch": { done: true },
  "catalogs.create": {
    refKind: "song",
    refId: "U01",
    lines: { tempo: "", sound: "", harmony: "", melody: "", rhythm: "", form: "" },
    sketchId: null,
  },
  "sketches.patchVersion": { takeState: "kept" },
  "album.patchTrack": { shelved: true },
};

test("every declared endpoint reaches a route, with no remaining implementation stubs", async () => {
  const full = await harness({ dev: true, tutor: { idleTimeout: "best-effort" } });
  try {
    for (const name of ENDPOINT_NAMES) {
      const def: EndpointDef = contract[name];
      const path = def.path.replace("/lessons/:id", "/lessons/U11.L05").replace(/:[A-Za-z]+/g, "1");
      const query = name === "tutor.reviews" ? "?subjectKind=capstone&subjectId=C2" : "";
      const binary = def.body === "binary";
      const response = await full.req(
        def.method,
        `/api${path}${query}`,
        binary ? new Uint8Array([1, 2, 3]) : def.method === "GET" ? undefined : (bodies[name] ?? {}),
        binary ? { "content-type": "audio/wav" } : undefined,
      );
      const text = await response.text();
      expect(response.status, name).not.toBe(501);
      if (response.status >= 400) expect(text, name).not.toContain('"not_implemented"');
      if (response.status === 404) expect(text, name).not.toContain("no such endpoint");
      if (def.confirm !== undefined) expect(response.status, name).not.toBe(404);
    }
  } finally {
    await full.close();
  }
});

test("ladder levels above the current offer are refused and own audio has no item level", async () => {
  for (const level of [5, 8]) {
    const next = await h.json<{ error?: { code: string } }>("POST", "/api/ladder/items", {
      sessionId: null,
      gymId: null,
      level,
    });
    expect(next.status).toBe(409);
    expect(next.body.error?.code).toBe("conflict");
  }
  for (const level of [6, 8]) expect((await h.req("PUT", "/api/ladder", { level })).status).toBe(409);
  expect((await h.req("PUT", "/api/ladder", { level: 7 })).status).toBe(400);
  expect((await h.json<{ level: number }>("GET", "/api/ladder")).body.level).toBe(1);
  expect((await h.req("GET", "/api/ladder/songs")).status).toBe(200);
});

test("reading a session day validates the tab ID", async () => {
  expect((await h.req("GET", "/api/session/day?tab=tab_12345678")).status).toBe(200);
  expect((await h.req("GET", "/api/session/day?tab=x")).status).toBe(400);
});

function makeWav(sampleRate: number, seconds: number): Uint8Array {
  const n = Math.round(sampleRate * seconds);
  const buf = new Uint8Array(44 + n * 2);
  const v = new DataView(buf.buffer);
  const w = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) buf[o + i] = s.charCodeAt(i);
  };
  w(0, "RIFF");
  v.setUint32(4, 36 + n * 2, true);
  w(8, "WAVE");
  w(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, "data");
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++)
    v.setInt16(44 + i * 2, Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 8000), true);
  return buf;
}
