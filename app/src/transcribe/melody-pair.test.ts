import { expect, test } from "bun:test";
import type { NEvent } from "@oak/content-kit";
import { evalHeadless } from "@oak/grader/testing";
import { melodyPair } from "./melody-pair.ts";

function note(midi: number, sixth: number, track = "mel", opts: Partial<NEvent> = {}): NEvent {
  return {
    id: String(sixth),
    track,
    midi,
    s: "organ",
    bank: "band",
    sampleN: 2,
    onset: [sixth, 6],
    dur: [1, 6],
    gain: 0.75,
    pitchSource: "note-num",
    locs: [],
    ...opts,
  };
}

test("same-sound replay keeps a sixth-beat pickup, a late answer and the shared pitch shift while dropping other parts", async () => {
  const source = [
    note(60, 0),
    note(60, 6, "bass"),
    note(62, 11),
    note(71, 12),
    note(64, 17, "mel", { dur: [2, 1] }),
    note(55, 18),
  ];
  const draft = [
    note(64, 7, "melody", { gain: 0 }),
    note(62, 12, "melody", { s: "piano" }),
    note(71, 13, "lead"),
  ];
  const pair = melodyPair(source, draft, 1, 2, -2);
  expect(pair?.sourceSilent).toBe(false);
  expect(pair?.draftSilent).toBe(false);
  const code = pair?.code ?? "";
  expect(code).not.toMatch(/organ|piano|bank|bass/);
  const notes = await evalHeadless(code, 4);
  expect(notes.events.map((e) => [e.onset, e.midi, e.s])).toEqual([
    [5 / 6, 60, "triangle"],
    [1, 69, "triangle"],
    [11 / 6, 62, "triangle"],
    [3, 60, "triangle"],
    [19 / 6, 69, "triangle"],
  ]);
  expect(notes.events[2]?.end).toBe("2");
  expect(source[3]?.midi).toBe(71);
});
test("one silent side keeps its place and two empty bars are not played", async () => {
  const events = [note(71, 0)];
  expect(melodyPair(events, [], 0, 1, 0)?.draftSilent).toBe(true);
  const second = melodyPair([], events, 0, 1, 0);
  expect(second?.sourceSilent).toBe(true);
  expect((await evalHeadless(second?.code ?? "", 2)).events[0]?.onset).toBe(1);
  expect(melodyPair(events, events, 1, 1, 0)).toBeNull();
});

test("compare just the two low lines with no melody or chord doubling", async () => {
  const mixed = [note(40, 0, "bass"), note(65, 0), note(54, 0, "chords"), note(47, 3, "bass")];
  const answer = [note(40, 0, "bass"), note(65, 0), note(52, 0, "chords"), note(35, 3, "bass")];
  const pair = melodyPair(mixed, answer, 0, 1, 0, "bass");
  const r = await evalHeadless(pair?.code ?? "", 2);
  expect(r.events.map((e) => [e.onset, e.midi])).toEqual([
    [0, 40],
    [0.5, 47],
    [1, 40],
    [1.5, 35],
  ]);
});
