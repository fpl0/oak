import { expect, test } from "bun:test";
import { METER_IDS, R, rat } from "@oak/content-kit";
import { METERS } from "@oak/theory";
import { normalizedCode } from "../../../../content/validate/harness.ts";
import { RECORDINGS, scoreOf } from "./catalog.ts";
import { checkPart } from "./check.ts";
import { grouping, toRecordingTime } from "./grouping.ts";

function mica() {
  const song = RECORDINGS.find((r) => r.id === "ear.mica");
  if (!song) throw Error("Mica");
  return song;
}

test("correct beat, different barlines · include the end but never grade beyond the recording", async () => {
  const r = mica();
  const actual = await normalizedCode(scoreOf(r), { meter: r.meter, bars: r.bars });
  if (!actual.ok) throw Error(actual.error);
  for (const meter of METER_IDS) {
    const { bars, ratio } = grouping(r, { ...r, meter });
    const pulses = METERS[meter].unitsPerBar;
    expect(bars).toBe(Math.ceil(12 / pulses));
    const draft = await normalizedCode(`bass: note("bb2*${pulses}")`, { bars, meter });
    if (!draft.ok) throw Error(draft.error);
    const notes = toRecordingTime(draft.n.all, ratio, r.bars);
    expect(notes).toHaveLength(12);
    for (const [i, note] of notes.entries()) {
      expect(note.onset).toEqual(rat(i, 3));
      expect(note.clipDur ?? note.dur).toEqual(rat(1, 3));
    }
  }
  const bass = await normalizedCode('bass: note("<[bb2 a2] [g2 f2] [~ eb2] [d2 eb2] [f2 bb2] [~ ~]>")', {
    meter: "6/8",
    bars: 6,
  });
  if (!bass.ok) throw Error(bass.error);
  const six = toRecordingTime(bass.n.all, [2, 3], 4);
  expect(checkPart(r, actual.n.all, six, "bass", "starts").difference).toBeNull();
  expect(checkPart(r, actual.n.all, six, "bass").difference).toMatchObject({ issue: "length", at: 3 });
  const held = six.at(-1);
  if (!held) throw Error("last note missing");
  const [cut] = toRecordingTime([{ ...held, onset: rat(5, 2), dur: rat(1), clipDur: rat(1) }], [3, 2], 4);
  expect(cut).toMatchObject({ onset: rat(15, 4), dur: rat(3, 2), clipDur: rat(1, 4) });
  expect(R.toNum(held.onset)).toBe(3);
});

test("distinguish a count that drifts, a lead-in, the same bars at another tempo and an earlier take", () => {
  const r = mica();
  const six = { ...r, meter: "6/8" as const };
  expect(grouping(r, { ...six, bpm: 73 }).adjusted).toBe(true);
  expect(grouping(r, { ...six, bpm: 90 }).cue).toContain("different amounts");
  expect(grouping(r, { ...six, downbeatS: 0.4 }).cue).toContain("lead-in");
  expect(grouping(r, { ...six, bpm: 48 })).toMatchObject({ adjusted: false, bars: 4, cue: "" });
  expect(grouping(r, { ...six, bpm: null }).adjusted).toBe(false);
});
