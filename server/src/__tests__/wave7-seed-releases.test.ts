// The Wave 7 dev seeds are honest about the track capstones (wave7.md §6): every track capstone the "whole course
// complete" point releases — JC1–JC4, RC1, RC2, AC1 (both versions), AC2 — is graded here against its own brief
// with the real grader, in capstone mode, the way the capstone workspace grades it (the song's melody as
// `GradeContext.songMelody`, AC1's other version as `otherVersion`), and passes every required line.
// A seed that released a piece failing its brief would show a
// learner a "released" track the course itself refuses — the corrections pass found three (JC3's iii–VI in the A,
// JC4 with one device, AC1 with no sound shaped).
import { beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import type { CapstoneDef, GradeResult, KeySpec, SessionId } from "@oak/content-kit";
import * as grader from "@oak/grader";
import { toolbox } from "../../../content/toolbox.ts";
import { unlockedFor } from "../../../content/validate/harness.ts";
import { loadContent } from "../content/loader.ts";
import type { ContentSource } from "../content/types.ts";
import { CONTENT_DIR } from "../testing/course.ts";
import { harness } from "../testing/harness.ts";
import { songMelodyOf, songOfCapstone } from "../tutor-adapters/review-facts-w7.ts";

setDefaultTimeout(600_000);

let real: ContentSource;
beforeAll(async () => {
  await grader.initRealm({ toolbox: [...toolbox], lockdown: false });
  real = await loadContent({ contentDir: CONTENT_DIR });
});

const TRACK_CAPSTONES = ["JC1", "JC2", "JC3", "JC4", "RC1", "RC2", "AC1", "AC2"] as const;

test("the tutor keeps older untagged JC4 drafts on Georgia and honours newer song tags", () => {
  const def = real.capstones.find((c) => c.id === "JC4") as CapstoneDef;
  expect(songOfCapstone(def, ["flavour.pop"], real.songs)?.id).toBe("song.georgia-on-my-mind");
  expect(songOfCapstone(def, ["song.body-and-soul"], real.songs)?.id).toBe("song.body-and-soul");
  const withoutBody = real.songs.filter((s) => s.id !== "song.body-and-soul");
  expect(songOfCapstone(def, ["song.body-and-soul"], withoutBody)).toBeNull();
});

test("seeded release notes use the saved key for pitched pieces and no key for drums", async () => {
  const h = await harness({ dev: true, content: real, now: "2026-11-15T12:00:00.000Z" });
  try {
    // Use the real first pass of each piece instead of the harness's fallback liner.
    h.learner.analyze = (code, opts) =>
      grader.evaluateForGrading(code, opts as Parameters<typeof grader.evaluateForGrading>[1]);
    const seeded = await h.req("POST", "/api/dev/seed", { point: "JC3 open", practice: false });
    expect(seeded.status).toBe(200);
    const { album, sketches } = h.server.deps.repos;
    for (const [id, tonic, mode] of [
      ["JC1", "C", "major"],
      ["JC2", "F", "blues"],
      ["C5", "C", "blues"],
      ["C6", "G", "mixolydian"],
      ["C0", null, null],
    ] as const) {
      const track = album.tracks().find((t) => t.capstoneId === id);
      const release = track && album.version(track.id, track.currentVersion);
      if (!release) throw Error(`Missing release for ${id}`);
      const line = release.linerNotesMd.split("\n")[0];
      if (tonic === null) {
        expect(line).toMatch(/bars at \d+ BPM \(/);
        continue;
      }
      const sketch = sketches.version(release.sketchId, release.sketchVersion);
      expect(sketch?.key).toEqual({ tonic, mode });
      expect(line).toContain(`BPM in ${tonic} ${mode} (`);
    }
  } finally {
    await h.close();
  }
});

test("every track capstone released by “whole course complete” passes its brief's required lines", async () => {
  const h = await harness({ dev: true, content: real, now: "2026-11-15T12:00:00.000Z" });
  try {
    const seeded = await h.req("POST", "/api/dev/seed", { point: "whole course complete", practice: false });
    expect(seeded.status).toBe(200);
    const repos = h.server.deps.repos;
    const failing: Record<string, string[]> = {};
    for (const id of TRACK_CAPSTONES) {
      const def = real.capstones.find((c) => c.id === id) as CapstoneDef;
      const track = repos.album.tracks().find((t) => t.capstoneId === id);
      expect({ id, side: track?.side }).toEqual({ id, side: "B" });
      const versions = [1, 2]
        .map((n) => repos.album.version(track?.id as string, n))
        .filter((v) => v !== null && v !== undefined)
        .map((v) => repos.sketches.version(v.sketchId, v.sketchVersion))
        .filter((v) => v !== null);
      // AC1 releases its two versions as album versions 1 and 2; every other capstone one.
      expect({ id, versions: versions.length }).toEqual({ id, versions: id === "AC1" ? 2 : 1 });
      const sketch = repos.sketches.get(repos.album.version(track?.id as string, 1)?.sketchId as string);
      const song = songOfCapstone(def, sketch?.tags ?? [], real.songs);
      if (id === "JC3") expect(song?.id).toBe("song.i-got-rhythm");
      const songMelody = song
        ? await songMelodyOf(song, (c, o) => grader.evaluateForGrading(c, o))
        : undefined;
      if (id === "JC3" || id === "JC4" || id === "AC1") expect(songMelody?.length ?? 0).toBeGreaterThan(0);
      const last = def.sessionDefs.at(-1)?.id as SessionId;
      for (const [i, v] of versions.entries()) {
        const other = versions[1 - i];
        const r: GradeResult = await grader.gradeExercise({
          exercise: def.brief as never,
          response: { code: v.code },
          ctx: {
            exerciseGlobalId: `${id}/brief`,
            mode: "capstone",
            key: (v.key ?? def.key ?? { tonic: "C", mode: "major" }) as KeySpec,
            meter: "4/4",
            bpm: v.bpm,
            params: {},
            attemptNo: 1,
            firstAttempt: true,
            rung: 0,
            tutorHints: 0,
            extraReplays: 0,
            ...(songMelody ? { songMelody } : {}),
            ...(id === "AC1" && other ? { otherVersion: { id: i === 0 ? "b" : "a", code: other.code } } : {}),
            lint: {
              profile: "graded",
              unlocked: unlockedFor(last),
              allowPreview: false,
              meter: "4/4",
              key: null,
            },
          } as never,
        });
        const bad = (r.rubric ?? []).filter((x) => x.required && !x.ok).map((x) => x.ruleId);
        if (id === "JC3")
          expect(r.rubric?.find((x) => x.ruleId === "original")).toMatchObject({ required: true, ok: true });
        if (bad.length > 0) failing[`${id} v${i + 1}`] = bad;
      }
    }
    expect(failing).toEqual({});
  } finally {
    await h.close();
  }
});
