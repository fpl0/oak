import { describe, expect, test } from "bun:test";
import type { AlbumTrack, CapstoneStatus } from "@oak/api";
import {
  albumSides,
  alignLinerDuration,
  audioFileName,
  changeSummary,
  recordStatsLine,
  recordTitleLine,
  runtime,
  sideOfCapstone,
  tidyReason,
  trackDuration,
  trackMetaLine,
  versionLinerNoteState,
} from "./model.ts";

const cap = (id: string, title: string) => ({ id: id as never, title, objective: `${title}.`, sessions: 1 });
const capstones = [
  cap("C0", "C0 Intro"),
  cap("C1", "C1 First Loop"),
  cap("C2", "C2 Four-Chord Song"),
  cap("JC1", "JC1 ii–V Ballad"),
];
const status = (
  id: string,
  s: CapstoneStatus["status"],
  lockedReason: string | null = null,
): CapstoneStatus => ({
  walkthroughId: null,
  capstoneId: id as never,
  status: s,
  lockedReason,
  sessionsDone: 0,
  sessionsTotal: 1,
  sketchId: null,
  trackId: null,
});
const track = (over: Partial<AlbumTrack>): AlbumTrack => ({
  id: "trk_1",
  capstoneId: "C0" as never,
  sketchId: null,
  side: "A",
  trackNo: 1,
  title: "Intro",
  flavour: "flavour.pop",
  currentVersion: 1,
  coverSeed: "s1",
  createdAt: "2026-11-11T10:00:00.000Z",
  ...over,
});

describe("the record", () => {
  test("side A lists every core capstone in course order; released ones fill their slot", () => {
    const sides = albumSides([track({})], capstones, [
      status("C0", "released"),
      status("C1", "open"),
      status("C2", "locked", "Opens after the U07 checkpoint"),
      status("JC1", "locked"),
    ]);
    expect(sides.map((s) => s.side)).toEqual(["A"]);
    const a = sides[0]?.slots ?? [];
    expect(a.map((s) => (s.kind === "track" ? s.track.title : s.capstone.id))).toEqual(["Intro", "C1", "C2"]);
    expect(a[2]).toMatchObject({
      kind: "empty",
      no: 3,
      status: "locked",
      lockedReason: "Opens after the U07 checkpoint",
    });
  });

  test("side B appears once an advanced capstone is open; B-sides once there is one", () => {
    const sides = albumSides(
      [track({ id: "b1", capstoneId: null, sketchId: "sk1", side: "Bside", title: "Sketch 4", trackNo: 1 })],
      capstones,
      [status("JC1", "open")],
    );
    expect(sides.map((s) => s.side)).toEqual(["A", "B", "Bside"]);
    expect(sides[2]?.slots[0]).toMatchObject({ kind: "track", no: 1 });
    expect(sideOfCapstone("C7")).toBe("A");
    expect(sideOfCapstone("CF-A")).toBe("A");
    expect(sideOfCapstone("RC2")).toBe("B");
  });

  test("a removed release still counts as finished, but only a saved track belongs on the Shelf", () => {
    const done = [status("C0", "released")];
    expect(albumSides([], capstones, done)[0]?.slots[0]).toMatchObject({
      status: "released",
      shelved: false,
    });
    const shelf = [track({ shelved: true })];
    expect(albumSides([], capstones, done, new Set(), shelf)[0]?.slots[0]).toMatchObject({
      status: "released",
      shelved: true,
    });
  });

  test("locked reasons read once", () => {
    expect(tidyReason("Opens after the Melody checkpoint checkpoint.")).toBe(
      "Opens after the Melody checkpoint.",
    );
    expect(tidyReason(null)).toBeNull();
  });

  test("runtime, trackDuration, trackMetaLine and change summaries", () => {
    expect(runtime(null)).toBe("—");
    expect(runtime(125.4)).toBe("2:05");
    expect(runtime(18.6)).toBe("0:18");
    expect(trackDuration(18.6)).toBe("0:18");
    expect(trackDuration(null)).toBe("");
    expect(alignLinerDuration("8 bars at 104 BPM in C major (0:19).\nParts: drums on `drums`.", 18.6)).toBe(
      "8 bars at 104 BPM in C major (0:18).\nParts: drums on `drums`.",
    );
    expect(alignLinerDuration("8 bars at 104 BPM in C major (0:19).", 19.2)).toBe(
      "8 bars at 104 BPM in C major (0:19).",
    );
    expect(alignLinerDuration("8 bars at 104 BPM in C major (0:19).", null)).toBe(
      "8 bars at 104 BPM in C major (0:19).",
    );
    expect(alignLinerDuration("Custom note (0:19).", 18.6)).toBe("Custom note (0:19).");
    expect(trackMetaLine([null, null, "v2"])).toBe("v2");
    expect(trackMetaLine([false, "Pop", "v2"])).toBe("Pop · v2");
    expect(trackMetaLine(["No recording yet", "Pop", "v2"])).toBe("No recording yet · Pop · v2");
    expect(trackMetaLine([null, undefined, false])).toBe("");
    expect(changeSummary(null, "a")).toBe("First release");
    expect(changeSummary("a\nb", "a\nb")).toBe("Same code, new recording");
    expect(changeSummary("a\nb\nc", "a\nB\nc\nd")).toBe("1 line changed, 1 added");
    expect(changeSummary("a\nb\nc", "a")).toBe("2 removed");
    const rec = { released: 12, seconds: 642, playable: [{} as never] };
    expect(recordStatsLine(rec)).toBe("12 tracks · 10:42");
    expect(recordTitleLine("Late · Night · Sessions", rec, "A")).toBe(
      "Late · Night · Sessions · Side A · 12 tracks · 10:42",
    );
    expect(recordStatsLine({ released: 1, seconds: 0, playable: [] })).toBe("1 track");
  });
});

describe("audioFileName", () => {
  test("a slug of the title, the version and the recording's own extension", () => {
    expect(audioFileName("Four-Chord Song", 2, "audio/webm;codecs=opus")).toBe("four-chord-song-v2.webm");
    expect(audioFileName("Aura Lee (1861)", 1, "audio/ogg")).toBe("aura-lee-1861-v1.ogg");
    expect(audioFileName("!!!", 3, null)).toBe("track-v3.webm");
  });
});

describe("versionLinerNoteState", () => {
  const review = {
    strengths: [{ text: "Four steady bars.", bars: [1, 4] as [number, number] }],
    revisions: [],
    listeningQuestion: "Does bar 4 return cleanly?",
    linerNote: "A steady four-bar groove.",
  };

  test("uses includeReviewNote as sole source of truth for new versions", () => {
    expect(versionLinerNoteState("My own notes.", review, true)).toEqual({
      note: "A steady four-bar groove.",
      inNotes: false,
      own: "My own notes.",
      showNote: true,
    });
    expect(versionLinerNoteState("My own notes.", review, false)).toEqual({
      note: "A steady four-bar groove.",
      inNotes: false,
      own: "My own notes.",
      showNote: false,
    });
  });

  test("strips legacy baked review note from own notes and respects includeReviewNote", () => {
    const legacy = "My own notes.\n\nA steady four-bar groove.";
    expect(versionLinerNoteState(legacy, review, true)).toEqual({
      note: "A steady four-bar groove.",
      inNotes: true,
      own: "My own notes.",
      showNote: true,
    });
    expect(versionLinerNoteState(legacy, review, undefined)).toEqual({
      note: "A steady four-bar groove.",
      inNotes: true,
      own: "My own notes.",
      showNote: true,
    });
    expect(versionLinerNoteState(legacy, review, false)).toEqual({
      note: "A steady four-bar groove.",
      inNotes: true,
      own: "My own notes.",
      showNote: false,
    });
  });
});
