import { beforeAll, expect, test } from "bun:test";
import { evaluateForGrading, initRealm, normalize } from "@oak/grader";
import { lint } from "../../../content/validate/harness.ts";
import { puzzles } from "../listen/rebuild/puzzles.ts";
import type { TutorSubject } from "./context.ts";
import {
  type Contrast,
  contrasts,
  earCode,
  earTempo,
  type Topic,
  topics,
  type Version,
} from "./ear-examples.ts";
import { forSketch, practiceTarget, startingTopic } from "./ear-practice.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

const base: TutorSubject = {
  thread: { subjectKind: "lesson", subjectId: "U01.L01" },
  tutorOpen: true,
  title: "A beat",
};
test("each course unit opens the corresponding listening material", () => {
  expect([...topics].sort()).toEqual([...puzzles.keys()].sort());
  for (const t of topics)
    expect(startingTopic({ ...base, lessonId: t.includes(".") ? t : `${t}.L11` })).toBe(t);
  const own: TutorSubject = {
    ...base,
    thread: { subjectKind: "transcription", subjectId: "tr_1" },
    answer: {
      kind: "transcription",
      code: "",
      diff: [
        { bar: 0, status: "missing" },
        { bar: 1, status: "match" },
      ],
    },
  };
  expect(startingTopic(own)).toBe("U09");
  expect(startingTopic({ ...own, ladderLevel: 2 })).toBe("U08");
  expect(practiceTarget(own)).toContain("the pickup");
  expect(practiceTarget({ ...own, passed: true })).toContain("finished the project");
  for (const [meter, topic] of [
    ["2/4", "U01.L08"],
    ["5/8", "R2.58"],
    ["9/8", "R2.98"],
    ["9/8i", "R2.98i"],
    ["12/8", "U13.L06"],
    ["3/4", "U07.L09"],
    ["6/8", "U13.L04"],
    ["5/4", "R2.L01"],
    ["7/8", "R2.L02"],
  ] as const) {
    const editor = { slug: "project", meter };
    expect(startingTopic({ ...own, editor })).toBe(topic);
    expect(startingTopic({ ...own, editor, ladderLevel: 8 })).toBe(topic);
    expect(startingTopic({ ...own, editor, ladderLevel: 1 })).toBe("U01");
    expect(startingTopic({ ...own, editor, thread: { subjectKind: "sketch", subjectId: "s1" } })).toBe(topic);
  }
  expect(practiceTarget(base)).toBeNull();
});

test("in Studio both the comparison and the independent reply follow a suitable sketch pulse", async () => {
  const { transferOf } = await import("./ear-transfer.ts");
  const piece = contrasts["U07.L09"];
  const sketch = { meter: "3/4" as const, bpm: 90, firstNotes: false };
  const match = forSketch(piece, sketch);
  expect(earCode(match, 0)).toContain("setcpm(90/3)");
  expect(transferOf("U07.L09", 0, earTempo(match)).band.bpm).toBe(90);
  expect(forSketch(piece, { ...sketch, meter: "6/8" })).toBe(piece);
  expect(forSketch(piece, { ...sketch, bpm: 220 })).toBe(piece);
  expect(forSketch(piece, { ...sketch, bpm: 15 })).toBe(piece);
  expect(piece.bpm).toBe(94);
});

async function play(topic: Topic, version: Version, slow = false) {
  const piece: Contrast = contrasts[topic];
  const code = earCode(piece, version, slow);
  const bars = piece.bars ?? 1;
  const meter = piece.meter ?? "4/4";
  const check = lint(code, {
    session: "U00.L01",
    meter,
    key: { tonic: "C", mode: "major" },
    profile: "content",
    allowPreview: true,
  });
  expect(check.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
  const result = await evaluateForGrading(code, { mode: "lesson", bars, meter, lint: null });
  if (!result.ok) throw Error(`${topic}: ${code}: ${result.error.message}`);
  expect(result.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
  expect(result.truncated).toBe(false);
  const events = normalize(result, { meter }).all;
  expect(events.length).toBeGreaterThan(0);
  expect(events.every((x) => x.gain > 0)).toBe(true);
  return events.map(({ midi, drum, s, onset, gain, controls }) => ({
    midi,
    drum,
    s,
    at: onset[0] / onset[1],
    gain,
    cutoff: controls?.cutoff,
  }));
}

for (const topic of topics)
  test(`${topic} has three audibly distinct scores at both speeds with the same musical events`, async () => {
    const keys = new Set<string>();
    for (const n of [0, 1, 2] as const) {
      const normal = await play(topic, n);
      expect(earTempo(contrasts[topic], true)).toBeLessThan(earTempo(contrasts[topic]));
      expect(await play(topic, n, true)).toEqual(normal);
      keys.add(JSON.stringify(normal));
    }
    expect(keys.size).toBe(3);
  });

test("contrasts in pitch, chord quality and form do not give away the answer with rhythm or density", async () => {
  for (const t of topics.filter((t) => /^U(0[2-9]|1[0124567])$|^J/.test(t))) {
    const a = await play(t, 0);
    const b = await play(t, 1);
    expect(a.map((e) => e.at)).toEqual(b.map((e) => e.at));
    expect(a.map((e) => e.midi)).not.toEqual(b.map((e) => e.midi));
  }
  for (const t of ["U12", "U14", "U15", "U16", "J2", "J5"] as const) {
    const a = await play(t, 0);
    const b = await play(t, 1);
    expect(a.filter((e, i) => e.midi !== b[i]?.midi)).toHaveLength(1);
  }
  const returning = await play("U09", 1);
  expect(returning.slice(-3).map((x) => x.midi)).toEqual(returning.slice(0, 3).map((x) => x.midi));
});
