// The tempo an editor run starts at (run-tempo.ts): a walkthrough scope's tempo when one is active, else exactly what
// the editor used before walkthroughs (a unit song's own, else the lesson's or sketch's default BPM, else none).
import { describe, expect, test } from "bun:test";
import { bpmToCps } from "@oak/theory";
import { runCps } from "./run-tempo.ts";

const HER = 140 / 4 / 60;

describe("runCps", () => {
  test("no scope: the sketch's or lesson's default BPM in its meter, as before", () => {
    expect(runCps({ scopeCps: null, song: null, defaultBpm: 90, meter: "4/4" })).toBe(bpmToCps(90, "4/4"));
    expect(runCps({ scopeCps: null, song: null, defaultBpm: 90, meter: "3/4" })).toBe(bpmToCps(90, "3/4"));
  });

  test("no scope: a unit song keeps its own tempo and meter; no BPM leaves the scheduler alone", () => {
    expect(runCps({ scopeCps: null, song: { bpm: 100, meter: "6/8" }, defaultBpm: 90, meter: "4/4" })).toBe(
      bpmToCps(100, "6/8"),
    );
    expect(runCps({ scopeCps: null, song: null, defaultBpm: 0, meter: "4/4" })).toBeNull();
  });

  test("inside a walkthrough: the scope's tempo, over the sketch's default", () => {
    expect(runCps({ scopeCps: HER, song: null, defaultBpm: 90, meter: "4/4" })).toBe(HER);
    expect(runCps({ scopeCps: HER, song: null, defaultBpm: 0, meter: "4/4" })).toBe(HER);
  });
});
