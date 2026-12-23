import { afterEach, beforeEach, expect, test } from "bun:test";
import type { TranscriptionDetail } from "@oak/api";
import { clearPatternDraft, draftBase, keepDraft, restoredCopy, restoredDraft } from "./pattern-draft.ts";
import { variationOf } from "./variation.ts";

const time = "2026-03-19T13:00:00Z";
const saved = { transcriptionId: "song", version: 2, code: 'bass: note("f2")', createdAt: time };
const project = {
  id: "song",
  createdAt: time,
  player: "pattern",
  currentVersion: 2,
  versions: [saved],
  status: "done",
  title: "A tune",
  meter: "3/4",
  key: null,
  bpm: 97,
  ladderLevel: 4,
  stimulus: { bars: 4, events: [], preload: ["private-stimulus"], cps: 1 },
  audioId: "private-recording",
} as TranscriptionDetail;
const old = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
beforeEach(() => {
  const values: Record<string, string> = {};
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: Object.assign(values, {
      setItem: (key: string, val: string) => {
        values[key] = val;
      },
      getItem: (key: string) => values[key] ?? null,
      removeItem: (key: string) => {
        delete values[key];
      },
    }),
  });
});
afterEach(() => {
  if (old) Object.defineProperty(globalThis, "sessionStorage", old);
  else Reflect.deleteProperty(globalThis, "sessionStorage");
});
test("edits belong to the same project and checked version, even an empty or unfinished line", () => {
  const base = draftBase(project, "");
  for (const code of ["", 'bass: n("0 1']) {
    expect(keepDraft(base, code)).toBe("saved");
    expect(restoredDraft(base)).toBe(code);
    expect(restoredDraft(draftBase({ ...project, id: "other" }, ""))).toBeNull();
    expect(restoredDraft(draftBase({ ...project, currentVersion: 3 }, ""))).toBeNull();
    expect(
      restoredDraft(draftBase({ ...project, versions: [{ ...saved, code: "different" }] }, "")),
    ).toBeNull();
    expect(
      restoredDraft(draftBase({ ...project, versions: [{ ...saved, reviewBeforeRun: true }] }, "")),
    ).toBeNull();
    expect(restoredDraft(draftBase({ ...project, player: "audio" }, ""))).toBeNull();
  }
  expect(keepDraft(base, saved.code)).toBe("unchanged");
  expect(restoredDraft(base)).toBeNull();
});
test("a fresh starter, corrupt copy or cleared profile opens without stale edits", () => {
  const fresh = { ...project, versions: [], currentVersion: 0 };
  const base = draftBase(fresh, "initial");
  const second = draftBase({ ...fresh, id: "song2" }, "second");
  keepDraft(base, "draft");
  expect(restoredDraft(draftBase(fresh, "updated"))).toBeNull();
  sessionStorage.setItem("oak.transcribe.draft.song", "null");
  expect(restoredDraft(base)).toBeNull();
  keepDraft(base, "one");
  keepDraft(second, "two");
  clearPatternDraft("song");
  expect(restoredDraft(base)).toBeNull();
  expect(restoredDraft(second)).toBe("two");
  sessionStorage.setItem("unrelated", "keep");
  clearPatternDraft();
  expect(restoredDraft(second)).toBeNull();
  expect(sessionStorage.getItem("unrelated")).toBe("keep");
});
test("recording drafts follow a changing grid without crossing versions, import review or projects", () => {
  const fresh = { ...project, player: "audio" as const, versions: [], currentVersion: 0 };
  const base = draftBase(fresh, "setcpm(90/3)");
  const code = 'mel: note("a4 g4 c5")';
  expect(keepDraft(base, code, true)).toBe("saved");
  const after = draftBase(fresh, "setcpm(60/2)");
  expect(restoredCopy(after)).toEqual({ code, machine: true });
  expect(sessionStorage.getItem("oak.transcribe.draft.song")).not.toContain("private-recording");
  expect(restoredDraft(draftBase({ ...fresh, id: "song2" }, ""))).toBeNull();
  expect(restoredDraft(draftBase({ ...fresh, versions: [saved], currentVersion: 2 }, ""))).toBeNull();
  expect(draftBase({ ...fresh, versions: [{ ...saved, reviewBeforeRun: true }] }, "")).toBeNull();
  expect(keepDraft(after, "setcpm(60/2)")).toBe("unchanged");
  expect(restoredDraft(base)).toBeNull();
});
test("a recording draft can follow only the exact pending save, never an unrelated or imported version", () => {
  const recording = { ...project, player: "audio" as const };
  const base = draftBase(recording, "");
  const sent = { ...saved, version: 3, code: 'bass: note("a2")' };
  const after = { ...recording, currentVersion: 3, versions: [saved, sent] };
  const successor = draftBase(after, "");
  const next = 'mel: note("c4")';
  expect(keepDraft(base, next, true, [sent.code])).toBe("saved");
  expect(restoredCopy(base)).toEqual({ code: next, machine: true, submitted: [sent.code] });
  expect(restoredCopy(successor)).toEqual({ code: next, machine: true });
  for (const versions of [
    [saved, { ...sent, code: "other tab" }],
    [{ ...saved, code: "different history" }, sent],
    [saved, { ...sent, reviewBeforeRun: true as const }],
    [{ ...saved, reviewBeforeRun: true as const }, sent],
    [sent],
    [saved, sent, { ...sent, version: 4 }],
  ]) {
    const changed = { ...after, versions, currentVersion: versions.at(-1)?.version ?? 0 };
    expect(restoredCopy(draftBase(changed, ""))).toBeNull();
  }
  // Undo back to v2 during the v3 save is a new choice, even though it matches v2.
  expect(keepDraft(base, saved.code, false, [sent.code])).toBe("saved");
  expect(restoredDraft(successor)).toBe(saved.code);
  expect(keepDraft(base, sent.code, true, [sent.code])).toBe("saved");
  expect(restoredCopy(successor)).toBeNull();
});
test("repeated interrupted recording saves require the original parent and each committed line in order", () => {
  const recording = { ...project, player: "audio" as const };
  const base = draftBase(recording, "");
  const first = { ...saved, version: 3, code: 'bass: note("a2")' };
  const second = { ...saved, version: 4, code: 'bass: note("g2")' };
  const next = 'mel: note("c4")';
  const submitted = [first.code, second.code];
  const read = (versions: TranscriptionDetail["versions"]) =>
    restoredCopy(draftBase({ ...recording, currentVersion: versions.at(-1)?.version ?? 0, versions }, ""));
  expect(keepDraft(base, next, false, submitted)).toBe("saved");
  expect(restoredCopy(base)).toEqual({ code: next, machine: false, submitted });
  expect(read([saved, first, second])).toEqual({ code: next, machine: false });
  expect(read([saved, first])).toEqual({ code: next, machine: false, submitted: [second.code] });
  // The earlier request failed before reaching disk.
  expect(read([saved, { ...second, version: 3 }])).toEqual({ code: next, machine: false });
  for (const versions of [
    [{ ...saved, createdAt: "different" }, first, second],
    [saved, { ...first, code: "other tab" }, second],
    [saved, { ...first, code: second.code }, { ...second, code: first.code }],
    [saved, { ...first, reviewBeforeRun: true as const }, second],
    [saved, { ...first, version: 2 }, second],
    [saved, second],
    [saved, first, { ...second, code: first.code }],
  ]) {
    expect(read(versions)).toBeNull();
  }
  // An older tab stored only one submitted string.
  sessionStorage.setItem(
    "oak.transcribe.draft.song",
    JSON.stringify({ token: base?.token, code: next, submitted: first.code }),
  );
  expect(read([saved, first])).toEqual({ code: next, machine: false });
  expect(read([saved, first, second])).toBeNull();
});
test("the first recording save can return after editing a new line, including an empty one", () => {
  const recording = { ...project, player: "audio" as const, currentVersion: 0, versions: [] };
  const base = draftBase(recording, "starter");
  const sent = { ...saved, version: 1 };
  const after = { ...recording, currentVersion: 1, versions: [sent] };
  expect(keepDraft(base, "", false, [sent.code])).toBe("saved");
  expect(restoredDraft(draftBase(after, "changed tempo"))).toBe("");
  expect(restoredDraft(draftBase({ ...after, createdAt: "different lifetime" }, ""))).toBeNull();
});
test("storage errors cannot strand a stale draft", () => {
  const base = draftBase(project, "");
  keepDraft(base, "old");
  sessionStorage.setItem = () => {
    throw new Error("quota");
  };
  expect(keepDraft(base, "new")).toBe("unsaved");
  expect(restoredDraft(base)).toBeNull();
});
test("a study offers a reply for its actual second phrase after every part clears", () => {
  const song = {
    ...project,
    ladderLevel: 5,
    study: {
      style: "Walking song",
      listenFor: "...",
      passed: ["p1"],
      shown: ["p2"],
      phrases: [
        [1, 4],
        [5, 8],
      ] as [number, number][],
    },
  };
  expect(variationOf(song, null)).toBeNull();
  const copy = variationOf({ ...song, study: { ...song.study, source: "private-score" } }, null);
  expect(copy?.body.code).toBe(saved.code);
  expect(copy?.body.flags.previewTools).toEqual(["tb.meter.3-4"]);
  const blues = variationOf(
    { ...song, ladderLevel: 6, meter: "6/8", study: { ...song.study, source: "private-score" } },
    null,
  );
  expect(blues?.body.flags.previewTools).toEqual(["tb.meter.compound"]);
  expect(copy?.body.note).toContain("bars 5–8");
  expect(copy?.body.note).toContain("guided");
  expect(JSON.stringify(copy)).not.toContain("private-");
});
test("a Studio variation carries the named saved code, never the stimulus, audio or an unreviewed backup", () => {
  const copy = variationOf(project, null);
  expect(copy?.body).toMatchObject({
    code: saved.code,
    bpm: 97,
    meter: "3/4",
    originId: project.id,
    originKind: "transcription",
  });
  expect(copy?.bars).toBe(4);
  expect(copy?.body.note).toContain("v2");
  expect(JSON.stringify(copy)).not.toContain("private-");
  expect(variationOf({ ...project, status: "in_progress" }, null)).toBeNull();
  expect(variationOf({ ...project, versions: [{ ...saved, reviewBeforeRun: true }] }, null)).toBeNull();
  const personal = variationOf(
    { ...project, player: "audio", ladderLevel: null, status: "in_progress", stimulus: null },
    null,
  );
  expect(personal?.body.code).toBe(saved.code);
  expect(personal?.body.flags.previewTools).toEqual([]);
  expect(JSON.stringify(personal)).not.toContain("private-");
});
