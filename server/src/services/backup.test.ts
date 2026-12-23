import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import type { AudioFile } from "@oak/api";
import { SAMPLE_WALKTHROUGH } from "../../../content/walkthroughs/_sample/def.ts";
import { SAMPLE_STEP_FILES, writeSampleWalkthrough } from "../../../content/walkthroughs/_sample/fixture.ts";
import { fixtureContent } from "../content/fixture.ts";
import { tableNames } from "../db/index.ts";
import { crc32, readZip, writeZip, ZipError } from "../lib/zip.ts";
import { BROWSER, gradeResult, type Harness, harness } from "../testing/harness.ts";
import { sha256 } from "./audio-store.ts";
import { dailyBackup, KEEP_DAILY, lastAutomatic } from "./backup.ts";

const wav = (() => {
  const n = 400;
  const b = new Uint8Array(44 + n * 2);
  const v = new DataView(b.buffer);
  const w = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i);
  };
  w(0, "RIFF");
  v.setUint32(4, 36 + n * 2, true);
  w(8, "WAVE");
  w(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true);
  v.setUint32(28, 16000, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, "data");
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + 2 * i, (i * 37) % 2000, true);
  return b;
})();

describe("zip", () => {
  test("CRC-32 of a known string", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
  test("round trip, and damage is detected", () => {
    const entries = [
      { name: "backup.json", data: new TextEncoder().encode('{"a":1}') },
      { name: "audio/x.wav", data: wav },
    ];
    const zip = writeZip(entries);
    const back = readZip(zip);
    expect([...back.keys()]).toEqual(["backup.json", "audio/x.wav"]);
    expect(back.get("audio/x.wav")).toEqual(wav);
    const bad = zip.slice();
    bad[43] = (bad[43] ?? 0) ^ 0xff; // header 30 + name 11: byte 43 is entry data
    expect(() => readZip(bad)).toThrow(ZipError);
    expect(() => readZip(new TextEncoder().encode("not a zip at all, sorry"))).toThrow(ZipError);
  });
});

let a: Harness;
let b: Harness;
beforeEach(async () => {
  a = await harness();
  b = await harness();
});
afterEach(async () => {
  await a.close();
  await b.close();
});

async function seed(h: Harness): Promise<{ audioId: string; trackId: string }> {
  h.server.deps.repos.profile.patch({ displayName: "Filipe", weeklyGoal: 4, timezone: "UTC" });
  const sk = await h.json<{ sketch: { id: string } }>("POST", "/api/sketches", {
    title: "Groove",
    originKind: "lesson-make",
    originId: "U01.L01",
    sessionId: null,
    code: 's("bd ~ sd hh")',
    bpm: 96,
    meter: "4/4",
    key: { tonic: "C", mode: "major" },
    analysis: null,
    note: "first",
    tutorAssisted: false,
    band: null,
    flags: { lockedTools: [], previewTools: [] },
    ranOk: true,
  });
  await h.json("POST", "/api/lessons/U01.L01/complete", {
    sessionId: null,
    sketchId: sk.body.sketch.id,
    lessonVersion: 1,
    contentHash: "h",
    splitPart: null,
  });
  await h.server.deps.services.course.attempt("U01.L02", "S2", {
    sessionId: null,
    exerciseId: "rest-on-three",
    exerciseVersion: 1,
    seriesNo: 0,
    params: null,
    response: { code: "x" },
    result: gradeResult({ exerciseId: "U01.L02/rest-on-three" }),
    extraReplays: 0,
    activeMs: 1,
    tutorAssisted: false,
  });
  const audio = await h.json<{ id: string }>("POST", "/api/audio?name=take.wav", wav, {
    "content-type": "audio/wav",
  });
  await h.req("PUT", `/api/audio/${audio.body.id}/peaks`, new Uint8Array([9, 9, 9]));
  const track = await h.json<{ id: string }>("POST", "/api/album/tracks", {
    capstoneId: null,
    side: "Bside",
    title: "B1",
    flavour: null,
    sketchId: sk.body.sketch.id,
    sketchVersion: 1,
    linerNotesMd: "notes",
    theoryTags: [],
    attribution: null,
  });
  await h.req("PUT", `/api/album/tracks/${track.body.id}/versions/1/audio`, wav, {
    "content-type": "audio/wav",
  });
  // Tutor history is append-only: the import must carry it across its triggers.
  const repos = h.server.deps.repos;
  repos.tutor.createConversation({
    id: "lesson:U01.L02:2026-11-11:chat",
    key: { subjectKind: "lesson", subjectId: "U01.L02", day: "2026-11-11", lane: "chat" },
    effort: "medium",
    prefixVersion: "p1",
    model: "claude-opus-5-5",
    at: "2026-11-11T12:00:00.000Z",
  });
  repos.tutor.append(
    "lesson:U01.L02:2026-11-11:chat",
    {
      role: "user",
      kind: "chat",
      text: "Why a rest?",
      learnerCode: null,
      cardIds: [],
      review: null,
      stepId: null,
      rung: null,
      summary: null,
      backend: null,
      excluded: false,
      errorKind: null,
    },
    new Date("2026-11-11T12:00:01.000Z"),
  );
  return { audioId: audio.body.id, trackId: track.body.id };
}

function dump(h: Harness): Record<string, unknown[]> {
  const db = h.server.deps.db;
  return Object.fromEntries(tableNames(db).map((t) => [t, db.query(`SELECT * FROM "${t}"`).all()]));
}

describe("backup", () => {
  test("interrupted import preserves every old row and recording, then retries cleanly", async () => {
    const incoming = await seed(a);
    const old = await seed(b);
    const other = wav.slice();
    other[44] = 51;
    a.server.deps.services.library.addTrackTake(incoming.trackId, 1, other, "audio/wav", null);
    const bytes = a.server.deps.services.backup.export(true).bytes;
    const { backup, store } = b.server.deps.services;
    const before = dump(b);
    const write = store.write.bind(store);
    let attempts = 0;
    try {
      store.write = (path, data) => {
        if (++attempts !== 2) return write(path, data);
        write(path, data.subarray(0, 25));
        throw new Error("simulated disk full");
      };
      expect(() => backup.import(bytes)).toThrow("simulated disk full");
    } finally {
      store.write = write;
    }
    expect(attempts).toBe(2);
    expect(dump(b)).toEqual(before);
    const { albumDir } = b.server.deps.config;
    expect(readdirSync(albumDir)).toEqual([old.trackId]);
    expect(new Uint8Array(readFileSync(join(albumDir, old.trackId, "v1.wav")))).toEqual(wav);
    expect(backup.import(bytes).ok).toBe(true);
    expect(new Uint8Array(readFileSync(join(albumDir, incoming.trackId, "v1-t2.wav")))).toEqual(other);
  });

  test("a failed final rename rolls back the database and restores displaced audio", async () => {
    const incoming = await seed(a);
    const old = await seed(b);
    const other = wav.slice();
    other[44] = 87;
    a.server.deps.services.library.addTrackTake(incoming.trackId, 1, other, "audio/wav", null);
    const bytes = a.server.deps.services.backup.export(true).bytes;
    const { albumDir } = b.server.deps.config;
    // Both temporary writes fit. The second rename must fail after the
    // old file was moved aside and the first new file installed.
    mkdirSync(join(albumDir, incoming.trackId, "v1-t2.wav"), { recursive: true });
    const before = dump(b);
    expect(() => b.server.deps.services.backup.import(bytes)).toThrow();
    expect(dump(b)).toEqual(before);
    expect(readdirSync(join(albumDir, incoming.trackId))).toEqual(["v1-t2.wav"]);
    expect(new Uint8Array(readFileSync(join(albumDir, old.trackId, "v1.wav")))).toEqual(wav);
  });

  test("an interrupted walkthrough restore gives every overwritten step back, then permits a clean retry", async () => {
    const content = { ...fixtureContent(), walkthroughs: [SAMPLE_WALKTHROUGH] };
    const source = await harness({ content });
    const target = await harness({ content });
    try {
      await writeSampleWalkthrough(join(source.dir, "walkthroughs/wt.sample"));
      const archive = source.server.deps.services.backup.export(false).bytes;
      const steps = join(target.dir, "walkthroughs/wt.sample/steps");
      const first = join(steps, "01.strudel");
      // Staging succeeds. Installing step two fails after the first replacement.
      const second = join(steps, "02.strudel");
      mkdirSync(second, { recursive: true });
      const original = 'drums: s("bd ~ rim ~")';
      writeFileSync(first, original);
      const before = dump(target);
      const { backup } = target.server.deps.services;
      expect(() => backup.import(archive)).toThrow();
      expect(dump(target)).toEqual(before);
      expect(readdirSync(steps).sort()).toEqual(["01.strudel", "02.strudel"]);
      expect(readFileSync(first, "utf8")).toBe(original);
      rmSync(second, { recursive: true });
      const restored = backup.import(archive);
      expect(restored.orphanedFiles).toBe(0);
      expect(readFileSync(first, "utf8")).toBe(SAMPLE_STEP_FILES["steps/01.strudel"] as string);
      expect(readFileSync(second, "utf8")).toBe(SAMPLE_STEP_FILES["steps/02.strudel"] as string);
      expect(
        readFileSync(
          join(restored.safetyCopy.replace(/\.db$/, "-walkthroughs"), "wt.sample/steps/01.strudel"),
          "utf8",
        ),
      ).toBe(original);
    } finally {
      await source.close();
      await target.close();
    }
  });

  test("walkthrough backup restores steps, progress and release links without video or unrelated files", async () => {
    const content = { ...fixtureContent(), walkthroughs: [SAMPLE_WALKTHROUGH] };
    const source = await harness({ content });
    const target = await harness({ content });
    try {
      const dir = join(source.dir, "walkthroughs/wt.sample");
      await writeSampleWalkthrough(dir);
      writeFileSync(join(dir, "unlisted.strudel"), "not declared");
      rmSync(join(dir, "steps/03.strudel"));
      const base = "/api/walkthroughs/wt.sample";
      await source.req("POST", `${base}/start`);
      await source.req("PUT", `${base}/step`, { step: 2 });
      await source.req("POST", `${base}/finish`);
      await source.req("POST", `${base}/release`);
      const archive = source.server.deps.services.backup.export(false).bytes;
      expect([...readZip(archive).keys()].sort()).toEqual([
        "backup.json",
        "walkthroughs/wt.sample/steps/01.strudel",
        "walkthroughs/wt.sample/steps/02.strudel",
      ]);
      const res = await target.destructive("POST", "/api/backup/import", "backup.import", "*", archive);
      expect(res.status).toBe(200);
      for (const path of ["steps/01.strudel", "steps/02.strudel"])
        expect(readFileSync(join(target.dir, "walkthroughs/wt.sample", path), "utf8")).toBe(
          SAMPLE_STEP_FILES[path] as string,
        );
      expect(existsSync(join(target.dir, "walkthroughs/wt.sample/video.mp4"))).toBe(false);
      for (const table of ["walkthrough_progress", "walkthrough_tracks"])
        expect(target.server.deps.db.query(`SELECT * FROM ${table}`).all()).toEqual(
          source.server.deps.db.query(`SELECT * FROM ${table}`).all(),
        );
      expect((await target.req("GET", `${base}/files/steps%2F01.strudel`)).status).toBe(200);
    } finally {
      await source.close();
      await target.close();
    }
  });

  test("walkthrough imports reject undeclared, nonbackup and unsafe paths before changing data", async () => {
    const content = { ...fixtureContent(), walkthroughs: [SAMPLE_WALKTHROUGH] };
    const target = await harness({ content });
    try {
      const original = readZip(target.server.deps.services.backup.export(false).bytes);
      const manifest = JSON.parse(new TextDecoder().decode(original.get("backup.json")));
      const before = dump(target);
      const data = new TextEncoder().encode("untrusted bytes");
      for (const path of [
        "walkthroughs/wt.sample/video.mp4",
        "walkthroughs/wt.sample/unknown.strudel",
        "walkthroughs/wt.unknown/steps/01.strudel",
        "walkthroughs/wt.sample/../oak.db",
        "walkthroughs/wt.sample/steps/../../oak.db",
        "walkthroughs/wt.sample/%2e%2e/oak.db",
        "walkthroughs/wt.sample//steps/01.strudel",
        "walkthroughs/wt.sample/steps\\01.strudel",
      ]) {
        const archive = writeZip([
          {
            name: "backup.json",
            data: new TextEncoder().encode(
              JSON.stringify({ ...manifest, files: [{ path, bytes: data.length, sha256: sha256(data) }] }),
            ),
          },
          { name: path, data },
        ]);
        expect([
          path,
          (await target.destructive("POST", "/api/backup/import", "backup.import", "*", archive)).status,
        ]).toEqual([path, 400]);
        expect(dump(target)).toEqual(before);
      }
    } finally {
      await target.close();
    }
  });

  test("walkthrough export skips symlinks and import refuses a symlink destination", async () => {
    const content = { ...fixtureContent(), walkthroughs: [SAMPLE_WALKTHROUGH] };
    const source = await harness({ content });
    const target = await harness({ content });
    try {
      const dir = join(source.dir, "walkthroughs/wt.sample");
      await writeSampleWalkthrough(dir);
      const archive = source.server.deps.services.backup.export(false).bytes;
      const step = join(dir, "steps/01.strudel");
      rmSync(step);
      symlinkSync(join(source.dir, "oak.db"), step);
      expect(
        readZip(source.server.deps.services.backup.export(false).bytes).has(
          "walkthroughs/wt.sample/steps/01.strudel",
        ),
      ).toBe(false);
      symlinkSync(source.dir, join(target.dir, "walkthroughs"));
      expect(
        (await target.destructive("POST", "/api/backup/import", "backup.import", "*", archive)).status,
      ).toBe(400);
    } finally {
      await source.close();
      await target.close();
    }
  });

  test("export → import round trip with audio; secrets never included", async () => {
    const { audioId, trackId } = await seed(a);
    a.server.deps.secrets.savePasted(`sk-ant-secret-${"z".repeat(30)}`);
    const info = await a.json<{ bytesWithAudio: number; bytesWithoutAudio: number }>("GET", "/api/backup");
    expect(info.body.bytesWithAudio).toBeGreaterThan(info.body.bytesWithoutAudio + 2 * wav.length);
    const res = await a.req("GET", "/api/backup/export?audio=1");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toContain(".oakbackup");
    const archive = new Uint8Array(await res.arrayBuffer());
    expect(new TextDecoder().decode(archive)).not.toContain("sk-ant-secret");
    const files = readZip(archive);
    expect([...files.keys()].sort()).toEqual(
      ["backup.json", `audio/${audioId}.peaks`, `audio/${audioId}.wav`, `album/${trackId}/v1.wav`].sort(),
    );

    expect((await b.req("POST", "/api/backup/import", archive)).status).toBe(428);
    const imported = await b.destructive("POST", "/api/backup/import", "backup.import", "*", archive);
    expect(imported.status).toBe(200);
    const result = (await imported.json()) as {
      tables: number;
      rows: number;
      audioFiles: number;
      migratedFrom: null;
      safetyCopy: string;
    };
    expect(result.audioFiles).toBe(3);
    expect(result.migratedFrom).toBeNull();
    expect(existsSync(result.safetyCopy)).toBe(true);
    // Imported code is flagged for the strict lint before its first run (§11.3); everything else is equal.
    const flagged = dump(b);
    for (const t of ["sketch_versions", "album_track_versions"]) {
      const rows = flagged[t] as { flags_json: string }[];
      expect(rows.length).toBeGreaterThan(0);
      for (const r of rows) {
        expect(JSON.parse(r.flags_json)).toMatchObject({ reviewBeforeRun: true });
        const { reviewBeforeRun: _, ...rest } = JSON.parse(r.flags_json) as Record<string, unknown>;
        r.flags_json = JSON.stringify(rest);
      }
    }
    // Wave 5 (c2): imported transcription versions and typed lesson attempts carry the review marks too.
    for (const r of (flagged.transcription_versions ?? []) as { review_before_run: number }[]) {
      expect(r.review_before_run).toBe(1);
      r.review_before_run = 0;
    }
    for (const r of (flagged.step_attempts ?? []) as { imported: number; code: string | null }[]) {
      expect(r.imported).toBe(r.code === null ? 0 : 1);
      r.imported = 0;
    }
    expect(flagged).toEqual(dump(a));
    const sketch = await b.json<{ versions: { flags: { reviewBeforeRun?: boolean } }[] }>(
      "GET",
      `/api/sketches/${(flagged.sketches as { id: string }[])[0]?.id}`,
    );
    expect(sketch.body.versions[0]?.flags.reviewBeforeRun).toBe(true);
    // Triggers are back: history is still append-only after the import.
    expect(() => b.server.deps.db.run("DELETE FROM tutor_messages")).toThrow(/append-only/);
    expect(() => b.server.deps.db.run("DELETE FROM unlocks")).toThrow(/never deleted/);
    // Audio is served from the new data directory.
    const media = { host: "127.0.0.1:8787", "sec-fetch-site": "same-origin" };
    const got = await b.server.app.request(`http://127.0.0.1:8787/api/audio/${audioId}`, { headers: media });
    expect(new Uint8Array(await got.arrayBuffer())).toEqual(wav);
    const track = await b.server.app.request(
      `http://127.0.0.1:8787/api/album/tracks/${trackId}/versions/1/audio`,
      { headers: media },
    );
    expect(track.status).toBe(200);
    expect(b.server.deps.secrets.source()).toBe("none");
  });

  test("import moves the replaced learner's unreferenced audio beside the safety copy", async () => {
    // a has no audio at all: everything b recorded becomes unreferenced.
    const old = await seed(b);
    const archive = new Uint8Array(await (await a.req("GET", "/api/backup/export?audio=0")).arrayBuffer());
    const res = await b.destructive("POST", "/api/backup/import", "backup.import", "*", archive);
    expect(res.status).toBe(200);
    const result = (await res.json()) as { orphanedFiles: number; safetyCopy: string };
    // b's take, its peaks and its album version.
    expect(result.orphanedFiles).toBe(3);
    const { audioDir, albumDir } = b.server.deps.config;
    expect(readdirSync(audioDir)).toEqual([]);
    expect(readdirSync(albumDir)).toEqual([]);
    const aside = result.safetyCopy.replace(/\.db$/, "-audio");
    expect(readdirSync(join(aside, "audio")).sort()).toEqual([`${old.audioId}.peaks`, `${old.audioId}.wav`]);
    expect(readdirSync(join(aside, "album", old.trackId))).toEqual(["v1.wav"]);
  });

  test("import preserves a different recording at the same album take path", async () => {
    const { trackId } = await seed(a);
    const restore = async () => {
      const archive = new Uint8Array(await (await a.req("GET", "/api/backup/export?audio=1")).arrayBuffer());
      const res = await b.destructive("POST", "/api/backup/import", "backup.import", "*", archive);
      expect(res.status).toBe(200);
      return (await res.json()) as { orphanedFiles: number; safetyCopy: string };
    };
    await restore();
    // Both copies of the track now record a second take independently.
    const record = async (h: Harness, sample: number) => {
      const take = wav.slice();
      take[44] = sample;
      const res = await h.req("PUT", `/api/album/tracks/${trackId}/versions/1/audio`, take, {
        "content-type": "audio/wav",
      });
      expect(res.ok).toBe(true);
      return take;
    };
    const incoming = await record(a, 12);
    const previous = await record(b, 23);
    const result = await restore();
    // The identical first take, source audio and peaks are shared.
    expect(result.orphanedFiles).toBe(1);
    const aside = result.safetyCopy.replace(/\.db$/, "-audio");
    const path = join(trackId, "v1-t2.wav");
    expect(new Uint8Array(readFileSync(join(aside, "album", path)))).toEqual(previous);
    expect(new Uint8Array(readFileSync(join(b.server.deps.config.albumDir, path)))).toEqual(incoming);
    expect((await restore()).orphanedFiles).toBe(0);
  });

  test("an audio export refuses a missing or damaged recording while data-only export stays available", async () => {
    const { audioId, trackId } = await seed(a);
    const { store } = a.server.deps.services;
    const own = store.ownPath(audioId, "wav");
    const album = store.albumPath(trackId, 1, "wav");
    const refused = async (label: string) => {
      const res = await a.req("GET", "/api/backup/export?audio=1");
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({ error: { message: expect.stringContaining(label) } });
      expect((await a.req("GET", "/api/backup/export?audio=0")).status).toBe(200);
    };
    rmSync(own);
    await refused("take.wav");
    writeFileSync(own, wav.subarray(0, 84));
    await refused("take.wav");
    const changed = wav.slice();
    changed[80] = 123;
    writeFileSync(own, changed);
    await refused("take.wav");
    writeFileSync(own, wav);
    writeFileSync(album, wav.subarray(0, 84));
    await refused("v1.wav");
    rmSync(album);
    await refused("v1.wav");
    writeFileSync(album, wav);
    // The waveform is a rebuildable cache. Losing it need not block an audio backup.
    rmSync(join(store.audioDir, `${audioId}.peaks`));
    const restored = b.server.deps.services.backup.import(a.server.deps.services.backup.export(true).bytes);
    expect(restored.audioFiles).toBe(2);
    const response = await b.req("GET", `/api/audio/${audioId}`);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(wav);
  });

  test("export without audio carries the tables only", async () => {
    await seed(a);
    const res = await a.req("GET", "/api/backup/export?audio=0");
    const files = readZip(new Uint8Array(await res.arrayBuffer()));
    expect([...files.keys()]).toEqual(["backup.json"]);
    const manifest = JSON.parse(new TextDecoder().decode(files.get("backup.json"))) as {
      format: string;
      files?: unknown;
      tables: Record<string, unknown[]>;
    };
    expect(manifest.format).toBe("oak-backup");
    expect(manifest.files).toBeUndefined();
    expect(manifest.tables.sketches).toHaveLength(1);
  });

  test("a backup without audio retains the chosen take and never promises a missing recording", async () => {
    const { trackId } = await seed(a);
    const { backup, library } = b.server.deps.services;
    backup.import(a.server.deps.services.backup.export(false).bytes);
    const current = () => library.track(trackId).versions[0];
    expect(current()).toMatchObject({
      hasAudio: false,
      currentTake: 1,
      takes: [{ take: 1, bytes: wav.length, missing: true }],
    });
    expect(() => library.chooseTrackTake(trackId, 1, 1)).toThrow();
    expect(() => library.trackAudio(trackId, 1)).toThrow();
    library.addTrackTake(trackId, 1, wav, "audio/wav", null);
    expect(current()).toMatchObject({
      hasAudio: true,
      currentTake: 2,
      takes: [{ take: 1, missing: true }, { take: 2 }],
    });
    expect(() => library.chooseTrackTake(trackId, 1, 1)).toThrow();
    expect(current()?.currentTake).toBe(2);
    const response = await b.req("GET", `/api/album/tracks/${trackId}/versions/1/audio?take=2`);
    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(wav);
    backup.import(a.server.deps.services.backup.export(true).bytes);
    expect(current()).toMatchObject({ hasAudio: true, currentTake: 1 });
    expect(current()?.takes?.[0]).not.toHaveProperty("missing");
  });

  test("re-uploading original audio repairs a tables-only restore without duplicating metadata", async () => {
    const { audioId } = await seed(a);
    const { backup, library } = b.server.deps.services;
    backup.import(a.server.deps.services.backup.export(false).bytes);
    expect((await b.req("GET", `/api/audio/${audioId}`)).status).toBe(404);
    const { store } = b.server.deps.services;
    const write = store.write.bind(store);
    try {
      store.write = (path, data) => {
        write(path, data.subarray(0, 8));
        throw new Error("interrupted upload");
      };
      expect(() => library.uploadAudio("retry.wav", wav, "audio/wav")).toThrow("interrupted upload");
    } finally {
      store.write = write;
    }
    expect(readdirSync(store.audioDir)).toEqual([]);
    expect((await b.req("GET", `/api/audio/${audioId}`)).status).toBe(404);
    const upload = await b.json<AudioFile>("POST", "/api/audio?name=recovered.wav", wav, {
      "content-type": "audio/wav",
    });
    expect(upload.status).toBe(200);
    const response = await b.req("GET", `/api/audio/${audioId}`);
    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(wav);
    expect(upload.body).toMatchObject({ id: audioId, originalName: "take.wav", hasPeaks: false });
    expect(library.audioList()).toEqual([upload.body]);
    library.putPeaks(audioId, new Uint8Array([5, 6, 7]));
    expect(library.uploadAudio("another.wav", wav, "audio/wav")).toMatchObject({
      id: audioId,
      originalName: "take.wav",
      hasPeaks: true,
    });
    expect(library.audioList()).toHaveLength(1);
  });

  test("a damaged, foreign or newer archive is refused and nothing changes", async () => {
    await seed(b);
    const before = dump(b);
    const tryImport = async (bytes: Uint8Array) =>
      (await b.destructive("POST", "/api/backup/import", "backup.import", "*", bytes)).status;
    expect(await tryImport(new TextEncoder().encode("garbage"))).toBe(400);
    expect(
      await tryImport(
        writeZip([{ name: "backup.json", data: new TextEncoder().encode('{"format":"other"}') }]),
      ),
    ).toBe(400);
    const newer = {
      format: "oak-backup",
      formatVersion: 1,
      schemaVersion: 99,
      contentVersion: null,
      exportedAt: "2026-11-11T00:00:00.000Z",
      tables: {},
    };
    expect(
      await tryImport(
        writeZip([{ name: "backup.json", data: new TextEncoder().encode(JSON.stringify(newer)) }]),
      ),
    ).toBe(400);
    const lying = {
      ...newer,
      schemaVersion: 1,
      files: [{ path: `audio/${"a".repeat(64)}.wav`, bytes: 3, sha256: "0".repeat(64) }],
    };
    expect(
      await tryImport(
        writeZip([
          { name: "backup.json", data: new TextEncoder().encode(JSON.stringify(lying)) },
          { name: `audio/${"a".repeat(64)}.wav`, data: new Uint8Array([1, 2, 3]) },
        ]),
      ),
    ).toBe(400);
    // schemaVersion 0 must be refused (400) and never silently wipe the DB or write a pre-import copy.
    const preImports = () =>
      readdirSync(b.server.deps.config.backupsDir).filter((f) => f.startsWith("pre-import-"));
    const zeroVersion = { ...newer, schemaVersion: 0 };
    expect(
      await tryImport(
        writeZip([{ name: "backup.json", data: new TextEncoder().encode(JSON.stringify(zeroVersion)) }]),
      ),
    ).toBe(400);
    expect(dump(b)).toEqual(before);
    expect(preImports()).toEqual([]);
  });

  test("malformed goals in v14-v28 and invalid column values in v29 return 400 without mutating DB or leaving pre-import copies", async () => {
    await seed(b);
    const before = dump(b);
    const preImports = () =>
      readdirSync(b.server.deps.config.backupsDir).filter((f) => f.startsWith("pre-import-"));
    const tryImport = async (manifest: Record<string, unknown>) =>
      (
        await b.destructive(
          "POST",
          "/api/backup/import",
          "backup.import",
          "*",
          writeZip([{ name: "backup.json", data: new TextEncoder().encode(JSON.stringify(manifest)) }]),
        )
      ).status;

    const badOlderGoal = {
      format: "oak-backup",
      formatVersion: 1,
      schemaVersion: 28,
      contentVersion: null,
      exportedAt: "2026-11-11T00:00:00.000Z",
      tables: {
        goals: [
          {
            id: "goal_00000000000000000001",
            title: "Broken",
            note: "",
            kind: "project",
            target_date: null,
            target: null,
            steps_json: "not-valid-json",
            baseline: 0,
            pinned: 0,
            revision: 1,
            created_at: "2026-11-11T00:00:00.000Z",
            updated_at: "2026-11-11T00:00:00.000Z",
            source: null,
            sketch_id: null,
          },
        ],
      },
    };
    expect(await tryImport(badOlderGoal)).toBe(400);
    expect(dump(b)).toEqual(before);
    expect(preImports()).toEqual([]);

    // v29 invalid column value (CHECK constraint violation on listening_takes.take)
    const badCurrentRow = {
      format: "oak-backup",
      formatVersion: 1,
      schemaVersion: 29,
      contentVersion: null,
      exportedAt: "2026-11-11T00:00:00.000Z",
      tables: {
        listening_takes: [
          {
            unit: "INVALID_UNIT",
            take: 99,
            first_day: "not-a-date",
            matched_day: null,
            result: "retry",
            supports_mask: null,
            start_mode: null,
          },
        ],
      },
    };
    expect(await tryImport(badCurrentRow)).toBe(400);
    expect(dump(b)).toEqual(before);
    expect(preImports()).toEqual([]);
  });

  test("restartCourse clears graded ladder passes from ladder and progress while keeping user transcriptions", async () => {
    await seed(a);
    const { repos } = a.server.deps;
    const at = a.clock.now().toISOString();
    repos.transcriptions.insert({
      id: "tr_pre_restart",
      sourceKind: "generated",
      player: "pattern",
      audioId: null,
      songId: null,
      title: "Ladder L1 pass",
      artist: null,
      key: { tonic: "C", mode: "major" },
      bpm: 96,
      meter: "4/4",
      downbeatS: null,
      fineTuneCents: 0,
      ladderLevel: 1,
      realism: 2,
      regions: [],
      checklist: {},
      selfScore: null,
      currentVersion: 1,
      status: "done",
      review: null,
      createdAt: at,
      updatedAt: at,
      hiddenCode: 'note("c4 d4 e4 f4")',
      gradedPass: true,
      gymId: "GYM.01",
    });
    repos.transcriptions.insertVersion({
      transcriptionId: "tr_pre_restart",
      version: 1,
      code: 'note("c4 d4 e4 f4")',
      result: null,
      createdAt: at,
    });
    const beforeLadder = await a.json<{ gradedPasses: Record<string, number> }>("GET", "/api/ladder");
    expect(beforeLadder.body.gradedPasses["1"]).toBe(1);

    const restart = await a.destructive("POST", "/api/data/restart", "data.restart", "*");
    expect(restart.status).toBe(200);

    const afterLadder = await a.json<{ gradedPasses: Record<string, number> }>("GET", "/api/ladder");
    expect(afterLadder.body.gradedPasses).toEqual({ "1": 0, "2": 0, "3": 0, "4": 0, "5": 0, "6": 0, "8": 0 });
    const progress = await a.json<{ milestones: { id: string; reachedAt: string | null }[] }>(
      "GET",
      "/api/progress",
    );
    expect(progress.body.milestones.every((m) => m.reachedAt === null)).toBe(true);
    // User transcription work and its versions stay accessible.
    const tr = await a.json<{ id: string; gradedPass?: boolean; versions: { code: string }[] }>(
      "GET",
      "/api/transcriptions/tr_pre_restart",
    );
    expect(tr.status).toBe(200);
    expect(tr.body.id).toBe("tr_pre_restart");
    expect(tr.body.gradedPass).toBe(false);
    expect(tr.body.versions).toHaveLength(1);
  });

  test("backup import backfills missing families and track gates without needing a server restart", async () => {
    const manifest = {
      format: "oak-backup",
      formatVersion: 1,
      schemaVersion: 29,
      contentVersion: null,
      exportedAt: "2026-11-11T00:00:00.000Z",
      tables: {
        lesson_progress: [
          {
            lesson_id: "U01.L01",
            status: "completed",
            current_step: null,
            split_part: null,
            started_at: "2026-11-10T10:00:00.000Z",
            completed_at: "2026-11-10T10:05:00.000Z",
            best_score: 1,
            completed_version: 1,
            content_hash: null,
            updated_at: "2026-11-10T10:05:00.000Z",
          },
          {
            lesson_id: "U01.L02",
            status: "completed",
            current_step: null,
            split_part: null,
            started_at: "2026-11-10T10:10:00.000Z",
            completed_at: "2026-11-10T10:15:00.000Z",
            best_score: 1,
            completed_version: 1,
            content_hash: null,
            updated_at: "2026-11-10T10:15:00.000Z",
          },
        ],
      },
    };
    const archive = writeZip([
      { name: "backup.json", data: new TextEncoder().encode(JSON.stringify(manifest)) },
    ]);
    const imp = await b.destructive("POST", "/api/backup/import", "backup.import", "*", archive);
    expect(imp.status).toBe(200);
    // U01.L02 unlocks fam.ear.pulse and fam.rhy.read; family backfill runs immediately on import.
    expect(b.server.deps.repos.srs.card("fam.ear.pulse")).not.toBeNull();
    expect(b.server.deps.repos.srs.card("fam.rhy.read")).not.toBeNull();
  });

  test("restarting the course requires its own confirmation and preserves the learner’s work", async () => {
    await seed(a);
    a.server.deps.repos.profile.patch({ onboardedAt: a.clock.now().toISOString() });
    const settings = a.server.deps.repos.settings;
    const userSettings = settings.all();
    const db = a.server.deps.repos.db;
    for (const [key, value] of [
      ["srs.state", { sessionDays: ["2026-01-02"] }],
      ["voice.cpOffers", { CP1: "2026-01-02" }],
    ] as const)
      db.query("INSERT OR REPLACE INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)").run(
        key,
        JSON.stringify(value),
        a.clock.now().toISOString(),
      );
    a.clock.advanceDays(21);
    const before = dump(a);
    expect(before.lesson_progress?.length).toBeGreaterThan(0);
    const wrong = await a.destructive("POST", "/api/data/restart", "data.reset", "*");
    expect(wrong.status).toBe(428);
    expect(dump(a)).toEqual(before);
    const restart = await a.destructive("POST", "/api/data/restart", "data.restart", "*");
    expect(restart.status).toBe(200);
    expect(db.query("SELECT key FROM settings WHERE key IN ('srs.state', 'voice.cpOffers')").all()).toEqual(
      [],
    );
    expect(settings.all()).toEqual(userSettings);
    expect((await a.req("GET", "/api/bootstrap")).status).toBe(200);
    const after = dump(a);
    expect(after.streak_weeks).toEqual([]);
    expect(after.lesson_progress).toEqual([]);
    expect(after.step_attempts).toEqual([]);
    expect(a.server.deps.repos.profile.get()).toMatchObject({ weeklyGoal: 4, onboardedAt: null });
    for (const table of [
      "sketches",
      "sketch_versions",
      "album_tracks",
      "album_track_versions",
      "audio_files",
      "tutor_messages",
      "tutor_usage",
    ])
      expect(after[table]).toEqual(before[table]);
    expect(readdirSync(a.server.deps.config.audioDir).length).toBeGreaterThan(0);
    expect(readdirSync(a.server.deps.config.backupsDir).some((f) => f.startsWith("pre-restart-"))).toBe(true);
  });

  test("data reset empties every table and the audio folders, after a safety copy", async () => {
    await seed(a);
    const r = await a.destructive("POST", "/api/data/reset", "data.reset", "*");
    expect(r.status).toBe(200);
    const d = dump(a);
    expect(Object.values(d).every((rows) => rows.length === 0)).toBe(true);
    expect(readdirSync(a.server.deps.config.audioDir)).toEqual([]);
    expect(readdirSync(a.server.deps.config.backupsDir).some((f) => f.startsWith("pre-reset-"))).toBe(true);
    // The app still works: the profile is recreated with defaults.
    expect((await a.json<{ weeklyGoal: number }>("GET", "/api/profile")).body.weeklyGoal).toBe(5);
  });

  test("the daily backup runs once a day and keeps 14", () => {
    const dir = join(a.dir, "daily");
    const db = a.server.deps.db;
    expect(dailyBackup(db, dir, "2026-11-11")).toBe(join(dir, "oak-20261111.db"));
    expect(dailyBackup(db, dir, "2026-11-11")).toBeNull();
    for (let i = 1; i <= 20; i++) writeFileSync(join(dir, `oak-202610${String(i).padStart(2, "0")}.db`), "x");
    dailyBackup(db, dir, "2026-11-12");
    const files = readdirSync(dir).filter((f) => /^oak-\d{8}\.db$/.test(f));
    expect(files).toHaveLength(KEEP_DAILY);
    expect(files.sort().at(-1)).toBe("oak-20261112.db");
    expect(lastAutomatic(dir)).toBe("2026-11-12");
  });

  test("a server start makes today's automatic backup", () => {
    expect(
      readdirSync(a.server.deps.config.backupsDir).filter((f) => /^oak-\d{8}\.db$/.test(f)),
    ).toHaveLength(1);
    void BROWSER;
  });

  test("restartCourse strips pausedWeeks while keeping user preferences", async () => {
    await seed(a);
    const settings = a.server.deps.repos.settings;
    const now = a.clock.now().toISOString();
    settings.put("theme", "bark", now);
    settings.put("pausedWeeks", ["2026-11-09"], now);
    expect(settings.get("pausedWeeks")).toEqual(["2026-11-09"]);

    const restart = await a.destructive("POST", "/api/data/restart", "data.restart", "*");
    expect(restart.status).toBe(200);
    expect(settings.get("pausedWeeks")).toEqual([]);
    expect(settings.get("theme")).toBe("bark");
  });

  test("backup.import reports the actual referenced audio file count, excluding unreferenced archive extras", async () => {
    const { audioId } = await seed(a);
    const exported = a.server.deps.services.backup.export(true).bytes;
    const entries = readZip(exported);
    const manifest = JSON.parse(new TextDecoder().decode(entries.get("backup.json"))) as {
      files: { path: string; bytes: number; sha256: string }[];
    };
    // Add an extra valid audio file to the archive that no imported DB row references.
    const extraBytes = wav.slice();
    extraBytes[44] = 99;
    const { sha256 } = await import("./audio-store.ts");
    const extraHash = sha256(extraBytes);
    const extraPath = `audio/${extraHash}.wav`;
    manifest.files.push({ path: extraPath, bytes: extraBytes.length, sha256: extraHash });
    entries.set("backup.json", new TextEncoder().encode(JSON.stringify(manifest)));
    entries.set(extraPath, extraBytes);
    const withExtra = writeZip([...entries].map(([name, data]) => ({ name, data })));

    const res = await b.destructive("POST", "/api/backup/import", "backup.import", "*", withExtra);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { audioFiles: number };
    // Only the 3 referenced files (own audio + peaks + album track), NOT the unreferenced extra file.
    expect(body.audioFiles).toBe(3);
    expect(readdirSync(b.server.deps.config.audioDir).sort()).toEqual([`${audioId}.peaks`, `${audioId}.wav`]);
  });

  test("adaptive learning tables round-trip via backup and restartCourse clears srs_leeches while preserving routines", async () => {
    const now = a.clock.now().toISOString();
    a.server.deps.repos.srs.saveCard(
      {
        id: "fam.chd.quality-7th",
        kind: "family",
        status: "active",
        model: "fsrs-7",
        state: 1,
        stability: 0.2,
        stabilityFast: 0.2,
        difficulty: 6,
        scheduleStatus: "",
        dueAt: now,
        lastReviewAt: now,
        reps: 6,
        lapses: 0,
        scheduledDays: 0,
        learningStep: 0,
        lastRatings: [1, 1, 1, 1, 1, 1],
        consecutiveAgain: 6,
        leechCount: 1,
      },
      { desiredRetention: 0.9 },
      now,
    );
    a.server.deps.repos.adaptive.upsert({
      cardId: "fam.chd.quality-7th",
      status: "open",
      triggeredAt: now,
      consecutiveAgain: 6,
      leechCount: 1,
      cooldownUntil: "2026-11-12",
      confusion: ["dim7", "m7b5"],
      resolvedAt: null,
      updatedAt: now,
    });
    a.server.deps.services.routines.create(
      { name: "My Routine", active: true, blocks: [{ kind: "due-srs", minutes: 5 }] },
      a.clock.now(),
    );

    const exported = a.server.deps.services.backup.export(false).bytes;
    const imp = await b.destructive("POST", "/api/backup/import", "backup.import", "*", exported);
    expect(imp.status).toBe(200);
    expect(b.server.deps.repos.adaptive.get("fam.chd.quality-7th")?.confusion).toEqual(["dim7", "m7b5"]);
    expect(b.server.deps.repos.adaptive.listRoutines()).toHaveLength(1);

    const restart = await b.destructive("POST", "/api/data/restart", "data.restart", "*");
    expect(restart.status).toBe(200);
    expect(b.server.deps.repos.adaptive.list()).toHaveLength(0);
    expect(b.server.deps.repos.adaptive.listRoutines()).toHaveLength(1);
  });

  test("markForReview forces reviewBeforeRun even when imported flags_json is non-object JSON", async () => {
    await seed(a);
    // Corrupt flags_json on a sketch version to a JSON array, number, or null literal.
    const raw = a.server.deps.repos.db
      .query<{ sketch_id: string; version: number }, []>(
        "SELECT sketch_id, version FROM sketch_versions LIMIT 1",
      )
      .get();
    expect(raw).not.toBeNull();
    if (!raw) return;
    a.server.deps.repos.db.run(
      "UPDATE sketch_versions SET flags_json = '[]' WHERE sketch_id = ? AND version = ?",
      [raw.sketch_id, raw.version],
    );
    const exported = a.server.deps.services.backup.export(false).bytes;
    const imp = await b.destructive("POST", "/api/backup/import", "backup.import", "*", exported);
    expect(imp.status).toBe(200);
    const v = b.server.deps.repos.sketches.version(raw.sketch_id, raw.version);
    expect(v?.flags.reviewBeforeRun).toBe(true);
  });
});
