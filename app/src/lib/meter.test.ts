import { expect, test } from "bun:test";
import { METER_IDS, type MeterId } from "@oak/content-kit";
import { barSeconds, bpmToCps, METERS, meterWith, tempoOfCode } from "@oak/theory";
import { groupingHits } from "../answers/rhythm7.ts";
import { padGrid } from "../answers/tap.ts";
import { countPlan, homeCuePlan } from "../lesson/cue-plan.ts";
import { exportText, meterLabel, versionBody } from "../studio/model.ts";
import { drumsAndBassCode, plainStartCode } from "../studio/starts.ts";
import { beatOf, beatsUntil, clickValue } from "../workbench/metronome.ts";
import { barBeat, bpmText } from "../workbench/transport-math.ts";
import { meterWithCount, practiceTempo, pulseAt, pulseName, pulseWeight } from "./meter.ts";
import { albumTakeSeconds } from "./recording-time.ts";

// D is the downbeat, G an internal accent. Pulse counts are deliberate
// expectations, independent from the meter table used by the players.
const accents: Record<MeterId, string> = {
  "2/4": "D.",
  "3/4": "D..",
  "4/4": "D...",
  "5/4": "D..G.",
  "5/8": "D.G..",
  "7/8": "D.G.G..",
  "9/8i": "D.G.G.G..",
  "6/8": "D.",
  "9/8": "D..",
  "12/8": "D...",
};

for (const id of METER_IDS) {
  const meter = METERS[id];
  const shape = accents[id];
  const beats = shape.length;
  const bpm = 120;
  const cps = bpmToCps(bpm, meter);
  test(`${id} · the count, pad, lesson cue, cursor and metronome use the same pulse`, () => {
    expect(barSeconds(bpm, id)).toBe(beats / 2);
    expect(albumTakeSeconds(8, bpm, id)).toBeCloseTo((8 * beats) / 2 + 1.5);
    expect(bpmText(cps, meter)).toBe("120");
    expect(homeCuePlan({ tonic: "D", mode: "minor" }, "cadence", cps, id)?.durationSec).toBeCloseTo(
      (beats + 1) / 2,
    );
    const plan = countPlan(2, cps, id, true);
    const blind = countPlan(2, cps, id);
    expect(plan.durationSec).toBeCloseTo(beats);
    expect(plan.events).toHaveLength(2 * beats);
    const grid = padGrid({ meter });
    expect(grid.beatsPerBar).toBe(beats);
    if (grid.compound) {
      expect(grid.counts.slice(0, 6)).toEqual(["1", "la", "li", "2", "la", "li"]);
      expect(grid.counts).toHaveLength(meter.num);
    }
    const { beats: scheduled } = beatsUntil(0, 2, beats);
    expect(scheduled).toHaveLength(2 * beats);
    for (const { cycle, index } of scheduled) {
      const inBar = index % beats;
      const weight = pulseWeight(meter, index);
      expect({ down: "D", plain: ".", group: "G" }[weight]).toBe(shape[inBar]);
      expect(plan.events[index]?.at).toBeCloseTo(index / 2);
      expect(plan.events[index]?.value.gain).toBe(weight === "down" ? 0.9 : weight === "group" ? 0.75 : 0.5);
      expect(blind.events[index]?.value.gain).toBe(inBar === 0 ? 0.9 : 0.5);
      if (grid.groupStarts) expect(grid.groupStarts[inBar * grid.stepsPerBeat]).toBe(weight !== "plain");
      expect(pulseAt(cycle, id)).toBe(index);
      expect(beatOf(cycle, beats)).toBe(inBar);
      expect(barBeat(cycle, meter, 2).beat).toBe(inBar + 1);
    }
    expect(barBeat(4 - 1e-12, meter, 4).text).toBe("1.1 / 4");
    expect(barBeat(4 - 0.01, meter, 4).text).toBe(`4.${beats} / 4`);
  });

  test(`${id} · Studio starts, save and export follow the code’s audible tempo`, () => {
    for (const code of [drumsAndBassCode(bpm, id), plainStartCode(bpm, id)]) {
      expect(tempoOfCode(code, id)).toBe(bpm);
      const v = versionBody({
        code,
        bpm: 90,
        meter: id,
        key: null,
        band: null,
        lockedTools: [],
        note: null,
        ranOk: false,
        sessionId: null,
      });
      expect(v.bpm).toBe(120);
      const file = exportText(
        { title: "Dance" },
        { code, bpm: 90, meter: id, key: null, version: 1, createdAt: "2026-12-01T12:00:00Z" },
        [],
      );
      expect(file).toContain("120 BPM");
      expect(file).toContain(meterLabel(id));
      expect(file).not.toContain("9/8i");
      if (meter.tempoUnit !== "quarter") expect(file).toContain(`(${pulseName(meter)})`);
      expect(file.endsWith(`${code.trimEnd()}\n`)).toBe(true);
    }
  });
}

test("the 9/8 meters name both group and unit, and a learner’s regrouping moves the accents", () => {
  expect(meterLabel("9/8")).toBe("9/8 (3+3+3)");
  expect(meterLabel("9/8i")).toBe("9/8 (2+2+2+3)");
  expect(practiceTempo(72, "9/8")).toBe("9/8 · 72 dotted quarters/min");
  expect(practiceTempo(168, "9/8i")).toBe("9/8 · 168 eighths/min");
  const m = meterWith("7/8", [2, 3, 2]);
  expect(meterWithCount(m)).toBe("7/8 (2+3+2)");
  const hits = groupingHits(m.grouping, 7, 120, 1);
  expect(hits.filter((h) => h.accent).map((h) => h.at)).toEqual([0, 1, 2.5]);
  expect(hits.map((_, i) => pulseWeight(m, i) !== "plain")).toEqual(hits.map((h) => h.accent));
  expect(Number(clickValue(true).gain)).toBeGreaterThan(Number(clickValue(false, true).gain));
  expect(Number(clickValue(false, true).gain)).toBeGreaterThan(Number(clickValue(false).gain));
});
