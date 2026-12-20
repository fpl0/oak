import { expect, test } from "bun:test";
import { R } from "@oak/content-kit";
import { evalHeadless } from "@oak/grader/testing";
import { METERS } from "@oak/theory";
import { pickupChoices, pickupLoop, recordingPickup } from "./pickup.ts";

test("the pickup ends at beat one in every offered meter and subdivision", async () => {
  for (const spec of Object.values(METERS)) {
    const choices = pickupChoices(spec.id);
    expect(choices.length).toBeGreaterThan(0);
    for (const entry of choices) {
      expect(entry.beats).toBeLessThan(spec.unitsPerBar);
      expect(R.toNum(entry.spec.units)).toBeCloseTo(entry.beats);
      const { events } = await evalHeadless(entry.example, 2);
      expect(events[0]?.onset).toBeCloseTo(1 - entry.fraction, 6);
      expect(events.at(-1)?.onset).toBe(1);
      expect(events.at(-1)?.midi).toBe(72);
    }
  }
});
test("the pickup respects the chosen meter, recorded time and source boundaries", () => {
  const full = { downbeatS: 1, barSec: 2 };
  expect(recordingPickup(null, "4/4", 1)).toBeNull();
  expect(recordingPickup({ ...full, downbeatS: 0 }, "4/4", 1)).toBeNull();
  expect(recordingPickup(full, "3/4", 3)).toBeNull();
  expect(recordingPickup(full, "6/8", 1 / 3)?.fraction).toBeCloseTo(1 / 6);
  expect(pickupLoop(full, 10)).toBeNull();
  expect(pickupLoop({ ...full, pickupFraction: 0.25 }, 10)).toEqual({ startS: 0.5, endS: 3 });
  expect(pickupLoop({ ...full, pickupFraction: 0.75 }, 2.4)).toEqual({ startS: 0, endS: 2.4 });
});
