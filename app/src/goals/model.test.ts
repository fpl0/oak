import { describe, expect, test } from "bun:test";
import { type AlbumTrack, type Goal, GoalCreateSchema, type GoalStep, OakApiError } from "@oak/api";
import { isRevisionConflict } from "./GoalEditor.tsx";
import {
  canUseStarterTune,
  copyFromRecording,
  independentGoal,
  linkRecording,
  newGoal,
  projectAt,
  projectCuts,
  recordingOf,
  starterTuneSteps,
} from "./model.ts";

function project(id: string, destination: GoalStep["destination"], sketchId: string | null = "mine"): Goal {
  return {
    ...newGoal(false),
    id,
    title: id,
    source: null,
    sketchId,
    steps: [{ text: "Check the last bar", destination, done: false }],
    total: 1,
    progress: 0,
    revision: 1,
    createdAt: "2026-01-01T10:00:00Z",
    updatedAt: "2026-01-01T10:00:00Z",
  };
}

describe("the project step at a destination", () => {
  const song = project("chorus", "album");
  const drums = { ...project("drums", "album", "beat"), pinned: true };
  const practice = project("backbeat", "practice");
  const all = [song, drums, practice];

  test("following any goal lands on that goal, even beside a pinned project", () => {
    expect(projectAt(all, { page: "album" })).toBe(drums);
    expect(projectAt(all, { page: "album" }, song.id)).toBe(song);
    expect(projectAt(all, { page: "album" }, practice.id)).toBeUndefined();
    expect(projectAt(all, { page: "practice" })).toBe(practice);
    expect(projectAt(all, { page: "sketch", sketchId: "mine" }, practice.id)).toBe(practice);
  });

  test("only the linked sketch's active Album step belongs on a track", () => {
    const track = { page: "track", sketchId: "mine" } as const;
    expect(projectAt(all, track)).toBe(song);
    expect(projectAt(all, track, drums.id)).toBeUndefined();
    expect(projectAt([drums, practice], track)).toBeUndefined();
    expect(projectAt([project("unlinked", "album", null)], track)).toBeUndefined();
    expect(projectAt(all, { ...track, sketchId: "unrelated" })).toBeUndefined();
  });

  test("no switch to another project on completion or deletion, no awards for automatic goals", () => {
    const done = { ...song, progress: 1, steps: song.steps.map((s) => ({ ...s, done: true })) };
    expect(projectAt([done, drums], { page: "album" }, song.id)).toBeUndefined();
    expect(projectAt([drums], { page: "album" }, song.id)).toBeUndefined();
    expect(projectAt([done], { page: "sketch", sketchId: "mine" })).toBeUndefined();
    expect(projectAt([{ ...song, kind: "days" }], { page: "album" })).toBeUndefined();
    expect(projectAt([], { page: "album" })).toBeUndefined();
  });

  test("the Studio hub handles only steps without a linked sketch or a source score", () => {
    const blank = project("start a piece", "studio", null);
    expect(projectAt([blank], { page: "studio" })).toBe(blank);
    expect(projectAt([{ ...blank, source: "canopy" }], { page: "studio" })).toBeUndefined();
    expect(projectAt([project("write", "studio")], { page: "studio" })).toBeUndefined();
  });

  test("original work is editable and unmarked, from a blank or by ear", () => {
    for (const kind of ["compose", "transcribe"] as const) {
      const draft = independentGoal(kind, false);
      expect(GoalCreateSchema.parse(draft)).toEqual(draft);
      expect(draft.steps.every((s) => !s.done)).toBe(true);
      expect(draft.steps.at(-1)?.destination).toBe("today");
      expect(draft.steps.at(-2)?.destination).toBe("studio");
      expect(recordingOf(draft)).toBeUndefined();
      expect(draft.source).toBeUndefined();
    }
  });

  test("the exact recording follows the learner through a later listening pass and into the Studio copy", () => {
    const steps = independentGoal("transcribe", true).steps;
    const unlinked = { ...project("my tune", "transcribe", null), steps, total: steps.length };
    const place = { page: "transcription", transcriptionId: "mine" } as const;
    expect(projectAt([unlinked], place)).toBeUndefined();
    expect(projectAt([unlinked], place, unlinked.id)).toBe(unlinked);
    const linked = { ...unlinked, steps: linkRecording(steps, "mine") };
    const pinned = { ...linked, id: "preferred", pinned: true };
    expect(recordingOf(linked)).toBe("mine");
    expect(projectAt([linked, pinned], place, linked.id)).toBe(linked);
    expect(projectAt([linked], { ...place, transcriptionId: "other" }, linked.id)).toBeUndefined();
    const writing = { ...linked, progress: 2, steps: linked.steps.map((s, i) => ({ ...s, done: i < 2 })) };
    expect(copyFromRecording(writing)).toBe(true);
    expect(projectAt([writing], { page: "studio" })).toBeUndefined();
    expect(projectAt([writing], place)).toBe(writing);
    const copied = { ...writing, sketchId: "new" };
    expect(copyFromRecording(copied)).toBe(false);
    expect(projectAt([copied], { page: "sketch", sketchId: "new" })).toBe(copied);
    expect(projectAt([copied], { page: "sketch", sketchId: "old" })).toBeUndefined();
    expect(linkRecording(linked.steps)).toEqual(steps);
    expect(linkRecording(linked.steps, "other").map((s) => s.transcriptionId)).toEqual([
      "other",
      "other",
      undefined,
      undefined,
    ]);
    expect(projectAt([{ ...copied, progress: 4 }], place)).toBeUndefined();
  });

  test("multiple cuts stay distinct from archived work, unit songs and unrelated tracks", () => {
    const cut = (id: string, sketchId: string | null = "mine"): AlbumTrack => ({
      id,
      title: id,
      sketchId,
      side: "Bside",
      trackNo: 1,
      capstoneId: null,
      currentVersion: 1,
      flavour: null,
      coverSeed: "seed",
      createdAt: song.createdAt,
    });
    const album = {
      tracks: [cut("mix"), cut("dub"), cut("song"), cut("other", "x"), cut("absent", null)],
      shelf: [cut("draft"), cut("older", "x")],
    };
    expect(projectCuts(album, new Set(["song"]), "mine")).toEqual([
      { id: "mix", title: "mix", shelf: false },
      { id: "dub", title: "dub", shelf: false },
      { id: "draft", title: "draft", shelf: true },
    ]);
    expect(projectCuts(album, new Set(), "unknown")).toEqual([]);
  });
});

test("the optional Oak tune keeps custom steps, previous work and recording links untouched", () => {
  const steps = independentGoal("transcribe", true).steps;
  const g = { ...project("Transcribe", "transcribe", null), steps, total: steps.length };
  expect(canUseStarterTune(g)).toBe(true);
  const old = steps.map((s) => ({
    ...s,
    text: s.text.replace("sing or tap it before pressing play.", "sing it before pressing play."),
  }));
  expect(old).not.toEqual(steps);
  expect(canUseStarterTune({ ...g, steps: old })).toBe(true);
  expect(canUseStarterTune({ ...g, sketchId: "saved" })).toBe(false);
  expect(canUseStarterTune({ ...g, steps: linkRecording(steps, "my-recording") })).toBe(false);
  expect(canUseStarterTune({ ...g, steps: steps.map((s) => ({ ...s, done: true })) })).toBe(false);
  expect(canUseStarterTune({ ...g, steps: steps.map((s) => ({ ...s, text: "My next attempt" })) })).toBe(
    false,
  );
  const saved = GoalCreateSchema.parse({
    ...independentGoal("transcribe", false),
    steps: starterTuneSteps(),
  });
  expect(saved.steps.map((s) => s.destination)).toEqual(["studio", "studio", "studio", "today"]);
  expect(saved.steps.some((s) => s.done)).toBe(false);
});

test("isRevisionConflict detects 409 / conflict API errors only", () => {
  expect(isRevisionConflict(new OakApiError("goals.update", 409, "conflict", "Changed elsewhere"))).toBe(
    true,
  );
  expect(isRevisionConflict(new OakApiError("goals.update", 400, "bad_request", "Invalid"))).toBe(false);
  expect(isRevisionConflict(new Error("conflict"))).toBe(false);
});
