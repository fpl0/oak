import { expect, test } from "bun:test";
import { ContentIndex } from "../content/index.ts";
import { loadContent } from "../content/loader.ts";
import { CONTENT_DIR } from "../testing/course.ts";
import { harness } from "../testing/harness.ts";
import { prepareTurn } from "../tutor/prepare.ts";
import { makePorts } from "../tutor/testing/fakes.ts";
import { LessonContextAdapter } from "./lessons.ts";
import { releasePairAt } from "./release-pair.ts";

test("revisions belong to their side even when the next pair starts on an even album number", () => {
  const versions = ["a", "b", "b", "newA", "newB", "newA", "newB"].map((sketchId, i) => ({
    version: i + 1,
    sketchId,
    sketchVersion: i + 1,
  }));
  const pair = (v: number) => releasePairAt(versions, v)?.map((x) => x.version);
  expect(pair(1)).toEqual([1, 2]);
  expect(pair(2)).toEqual([1, 2]);
  expect(pair(3)).toEqual([1, 3]);
  expect(pair(4)).toEqual([4, 5]);
  expect(pair(5)).toEqual([4, 5]);
  expect(pair(6)).toEqual([6, 5]);
  expect(pair(7)).toEqual([6, 7]);
  expect(pair(8)).toBeUndefined();
  expect(releasePairAt(versions.slice(0, 4), 4)).toBeNull();
  const shared = versions.slice(0, 3).map((v) => ({ ...v, sketchId: "shared" }));
  expect(releasePairAt(shared, 2)?.map((v) => v.sketchVersion)).toEqual([1, 2]);
  expect(releasePairAt(shared, 3)).toBeNull();
});

test("AC1 reviews compare the requested pair, each in its own key, pulse and meter", async () => {
  const content = await loadContent({ contentDir: CONTENT_DIR });
  const h = await harness({ dev: true, content });
  try {
    const {
      repos,
      services: { library },
    } = h.server.deps;
    const readings: { code: string; bpm: number | null; meter: string | null }[] = [];
    const lessons = new LessonContextAdapter(new ContentIndex(content), repos, async (code, opts) => {
      readings.push({ code, bpm: opts.defaultBpm ?? null, meter: opts.meter });
      return null;
    });
    const input = {
      bpm: 90,
      code: 'mel: note("c4 e4")',
      meter: "4/4",
      key: { tonic: "C", mode: "major" },
      note: null,
      analysis: null,
      band: null,
      tutorAssisted: false,
      flags: { lockedTools: [] as string[], previewTools: [] as string[] },
      sessionId: null,
      ranOk: false,
    } as const;
    const sketch = (changes: Partial<Parameters<typeof library.createSketch>[0]>) =>
      library.createSketch({
        ...input,
        title: "Two genres",
        originKind: "capstone",
        originId: "AC1",
        ...changes,
      }).sketch.id;
    const originalA = sketch({});
    const originalB = sketch({ code: 'mel: note("d4 f4")' });
    const codeA = 'mel: note("e4 g4")';
    const codeB = 'setcpm(75/2)\nmel: note("a4 c5")';
    const revision = 'mel: note("f4 a4")';
    const a = sketch({ meter: "3/4", key: { tonic: "E", mode: "minor" }, bpm: 96, code: codeA });
    const b = sketch({ meter: "6/8", key: { tonic: "A", mode: "dorian" }, bpm: 84, code: codeB });
    const at = "2026-03-20T09:00:00.000Z";
    repos.capstones.save({
      capstoneId: "AC1",
      status: "released",
      sessions: ["AC1.S1", "AC1.S2", "AC1.S3"],
      sketchId: a,
      trackId: null,
      flavour: null,
      lastResult: null,
      checked: null,
      startedAt: at,
      updatedAt: at,
      releasedAt: at,
    });
    const release = { linerNotesMd: "One tune", attribution: null, theoryTags: [], sketchVersion: 1 };
    const trackId = library.createTrack({
      ...release,
      sketchId: originalA,
      title: "New settings",
      side: "B",
      capstoneId: "AC1",
      flavour: null,
    }).id;
    for (const sketchId of [originalB, a, b]) library.addTrackVersion(trackId, { ...release, sketchId });
    library.addSketchVersion(a, { ...input, code: revision, bpm: 112 });
    library.addTrackVersion(trackId, { ...release, sketchId: a, sketchVersion: 2 });
    const thread = { subjectKind: "capstone", subjectId: "AC1" } as const;
    const review = (version: number) => lessons.review(thread, { kind: "album", trackId, version });
    for (const version of [3, 4]) {
      readings.length = 0;
      const r = await review(version);
      expect(r?.versions).toMatchObject([
        { id: "a", code: codeA, music: { key: "E minor", meter: "3/4", bpm: 96 } },
        { id: "b", code: codeB, music: { key: "A dorian", meter: "6/8", bpm: 75 } },
      ]);
      expect(readings.slice(-2)).toEqual([
        { code: codeA, bpm: 96, meter: "3/4" },
        { code: codeB, bpm: 75, meter: "6/8" },
      ]);
    }
    expect((await review(5))?.versions?.map((v) => v.code)).toEqual([revision, codeB]);
    const prep = await prepareTurn(
      {
        kind: "review-capstone",
        thread,
        userText: "How do the pulses compare?",
        albumTrackId: trackId,
        albumVersion: 3,
      },
      { ...makePorts(), lessons },
    );
    expect(prep.user.oakContext).toContain("96 BPM in 3/4");
    expect(prep.user.oakContext).toContain("75 BPM in 6/8");
    expect(prep.user.oakContext).not.toContain("112 BPM");

    // An older draft can hold both pieces in different saves of one sketch.
    for (const [versionId, sketchVersion] of [
      ["a", 1],
      ["b", 2],
    ] as const) {
      repos.capstoneVersions.save({ capstoneId: "AC1", versionId, sketchId: a, sketchVersion, savedAt: at });
    }
    const draft = await lessons.review(thread, { kind: "draft", sketchId: a, version: 1 });
    expect(draft?.versions?.map((v) => v.code)).toEqual([codeA, revision]);
  } finally {
    await h.close();
  }
}, 30000);
