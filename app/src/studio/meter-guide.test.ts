// An eighth under the click and a click on each eighth are different promises.
// Check the onsets of the actual Strudel example, the visual bar, and the lead-in.
import { expect, test } from "bun:test";
import { METER_GROUPINGS, METER_IDS } from "@oak/content-kit";
import { evalHeadless } from "@oak/grader/testing";
import { METERS, tempoLine } from "@oak/theory";
import { countedMeter, pulseWeight } from "../lib/meter.ts";
import { countInUnit, counts } from "../listen/count-in.ts";
import { beatsUntil } from "../workbench/metronome.ts";
import { barGrid } from "../workbench/roll-layout.ts";
import { oddMeterGrid } from "../workbench/track-lens.ts";
import { barBeat } from "../workbench/transport-math.ts";
import { performanceLabel, previewCount, rhythmCue } from "./b-side.ts";
import { meterLabel } from "./model.ts";
import { meterWritingCue } from "./tempo-try.ts";

for (const id of METER_IDS) {
  const compound = ["6/8", "9/8", "12/8"].includes(id);
  const hitsPerClick = compound ? 3 : 1;
  for (const grouping of counts(id)) {
    const label = grouping.join("+");
    test(`${id}, count ${label} · the hi-hat example, click, cursor and count-in agree`, async () => {
      const m = countedMeter(id, grouping);
      const cue = meterWritingCue(m);
      const code = /\bs\("hh\*\d+"\)/.exec(cue)?.[0];
      expect(code).toBe(`s("hh*${m.num}")`);
      const { events, cps } = await evalHeadless(`${tempoLine(120, id)}\ndrums: ${code}`);
      expect(events).toHaveLength(m.num);
      expect(1 / cps).toBeCloseTo(m.unitsPerBar / 2);
      const clicks = beatsUntil(0, 1, m.unitsPerBar).beats;
      const lead = previewCount(id, label, cps);
      expect(lead?.events).toHaveLength(m.num);
      expect(lead?.durationSec).toBeCloseTo(1 / cps);
      for (const [i, hit] of events.entries()) {
        const at = i / m.num;
        const pulse = Math.floor(i / hitsPerClick);
        expect(hit.onset).toBeCloseTo(at);
        expect(lead?.events[i]?.at).toBeCloseTo(at / cps);
        expect(countInUnit(at, id)).toBe(i);
        expect(barBeat(hit.onset, m, 1).beat).toBe(pulse + 1);
        if (i % hitsPerClick === 0) expect(clicks[pulse]?.cycle).toBeCloseTo(hit.onset);
      }
      expect(countInUnit(1, id)).toBeNull();
      if (m.num === m.grouping.length) {
        expect(label).toBe(String(m.num));
        expect(lead?.events.map((e) => e.value.gain)).toEqual(events.map((_, i) => (i ? 0.5 : 0.82)));
      }
      if (compound) expect(cue).toContain(`${m.unitsPerBar} dotted quarters`);
      if (METER_GROUPINGS[id]) {
        expect(cue).toContain(`Count ${label}`);
        expect(rhythmCue(id)).toBeTruthy();
        expect(meterLabel(id, grouping)).toContain(label);
        expect(performanceLabel(id, 4, 120, grouping)).toContain(label);
        const accents = grouping.map((_, i) => grouping.slice(0, i).reduce((a, b) => a + b, 0));
        expect(clicks.filter((c) => pulseWeight(m, c.index) !== "plain").map((c) => c.index)).toEqual(
          accents,
        );
        expect(lead?.events.flatMap((e, i) => (Number(e.value.gain) > 0.5 ? [i] : []))).toEqual(accents);
        const startingPoints = accents.map((i) => i / m.num);
        expect(
          oddMeterGrid(m)
            ?.lines.filter((l) => l.level === "group")
            .map((l) => l.at),
        ).toEqual(startingPoints);
        expect(
          barGrid(m)
            .filter((l) => l.kind === "group")
            .map((l) => l.at),
        ).toEqual(startingPoints.slice(1));
      }
    });
  }
}

test("a lead-in hemiola and a grouping from a different sketch cannot redefine the performance pulse", () => {
  expect(countedMeter("6/8", [2, 2, 2])).toBe(METERS["6/8"]);
  expect(countedMeter("9/8", [3, 2, 2, 2])).toBe(METERS["9/8"]);
  expect(countedMeter("7/8", [3, 2])).toBe(METERS["7/8"]);
  expect(countedMeter("7/8", [2, 3, 2]).grouping).toEqual([2, 3, 2]);
  expect(METERS["7/8"].grouping).toEqual([2, 2, 3]);
});
