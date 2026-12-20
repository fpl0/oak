import { describe, expect, test } from "bun:test";
import { METER_IDS, SCALE_MODES } from "@oak/content-kit";
import { evalHeadless } from "@oak/grader/testing";
import { METERS } from "@oak/theory";
import { deferredSave } from "./deferred-save.ts";
import { formatTime, gridOf, timeOfBar } from "./grid.ts";
import {
  driftCheck,
  openingPhrase,
  ownAudioStarter,
  recordingSpan,
  tappedGrid,
  tempoAtMark,
} from "./recording.ts";

describe("mark, tap, check and repeat a personal recording", () => {
  const grid = { downbeatS: 0.5, barSec: 2 };

  test("the roll follows the marked grid unless the learner has chosen a length", () => {
    expect(recordingSpan(0)).toBe(4);
    expect(recordingSpan(1)).toBe(1);
    expect(recordingSpan(8)).toBe(8);
    expect(recordingSpan(140)).toBe(64);
    expect(recordingSpan(140, 12)).toBe(12);
    expect(recordingSpan(8, 3.5)).toBe(8);
    expect(recordingSpan(8, null)).toBe(8);
  });
  test("a short or complete run anywhere in the take preserves a mark, including zero", () => {
    const taps = Array.from({ length: 8 }, (_, i) => 5 + i * 0.5);
    expect(tappedGrid(taps.slice(0, 2), 0.5)).toBeNull();
    expect(tappedGrid(taps.slice(0, 3), 0)).toEqual({ bpm: 120, downbeatS: 0 });
    expect(tappedGrid(taps, 0.5)).toEqual({ bpm: 120, downbeatS: 0.5 });
    expect(tappedGrid(taps, null)).toEqual({ bpm: 120, downbeatS: 5 });
  });

  test("an opening loop skips the pickup and never asks for bars beyond the end", () => {
    expect(openingPhrase(grid, 20)).toEqual({ startS: 0.5, endS: 4.5 });
    expect(openingPhrase(grid, 4.5)).toEqual({ startS: 0.5, endS: 4.5 });
    expect(openingPhrase(grid, 4.4)).toEqual({ startS: 0.5, endS: 2.5 });
    expect(openingPhrase(grid, 2.4)).toBeNull();
    expect(openingPhrase(grid, 0.3)).toBeNull();
    expect(driftCheck(grid, 4.4)).toBeNull();
    expect(driftCheck(grid, 4.5)?.bar).toBe(2);
    expect(formatTime(59.99)).toBe("1:00.0");
  });

  test("a late downbeat slows the grid, an early one speeds it up, a neighbouring bar is refused", () => {
    const check = driftCheck(grid, 200);
    if (!check) throw new Error("expected a check");
    expect(check).toEqual({ bar: 8, expectedS: 14.5, loop: { startS: 12.5, endS: 16.5 } });
    expect(tempoAtMark(grid, null, check, 14.5)).toEqual({ bpm: 120, offsetMs: 0 });
    expect(tempoAtMark(grid, "4/4", check, 14.75)).toEqual({ bpm: 117.9, offsetMs: 250 });
    expect(tempoAtMark(grid, "4/4", check, 14.25)).toEqual({ bpm: 122.2, offsetMs: -250 });
    expect(tempoAtMark(grid, "4/4", check, 15.5)).toBeNull();
    expect(tempoAtMark(grid, "4/4", check, 12.5)).toBeNull();
    expect(tempoAtMark(grid, "4/4", check, Number.NaN)).toBeNull();
  });

  test("the corrected tempo uses the tapped unit for every meter, including both ways of counting 9/8", () => {
    for (const meter of METER_IDS) {
      const guessed = gridOf(118, meter, 0.4);
      const actual = gridOf(119.5, meter, 0.4);
      if (!guessed || !actual) throw new Error("expected grids");
      const check = driftCheck(guessed, timeOfBar(actual, 7));
      if (!check) throw new Error("expected a check");
      expect(check.bar).toBe(6);
      const heard = timeOfBar(actual, check.bar - 1);
      expect(tempoAtMark(guessed, meter, check, heard)?.bpm).toBe(119.5);
    }
  });

  test("a reference pitch leaves the key open and every offered mode has a playable tonic", async () => {
    const p = { title: "Take 1\nlarge room", bpm: 118.4, meter: "3/4", key: null } as const;
    const unkeyed = ownAudioStarter(p, 16);
    expect(unkeyed).not.toContain("major");
    expect(unkeyed).toContain(".swingBy(1/3, 6)");
    const ref = await evalHeadless(unkeyed);
    expect(ref.cps).toBeCloseTo(118.4 / 180, 8);
    expect(ref.events[0]?.midi).toBe(60);
    for (const mode of SCALE_MODES) {
      const code = ownAudioStarter({ ...p, key: { tonic: "Eb", mode } }, 8);
      const out = await evalHeadless(code);
      expect(out.events[0]?.midi).toBe(63);
      expect(out.events[0]?.track).toBe("melody");
    }
    for (const meter of METER_IDS) {
      const code = ownAudioStarter({ ...p, meter }, 8);
      expect(code.includes(".swingBy")).toBe(METERS[meter].tempoUnit === "quarter");
      expect(code).toContain(`setcpm(118.4/${METERS[meter].unitsPerBar})`);
    }
  });
});

describe("notes and loop changes", () => {
  test("blur then navigation flush only the latest edit once, undo cancels an outstanding save", () => {
    const edits = deferredSave(700);
    const saved: string[] = [];
    edits.schedule(() => saved.push("earlier"));
    edits.schedule(() => saved.push("latest"));
    expect(edits.pending).toBe(true);
    edits.flush();
    edits.flush();
    expect(edits.pending).toBe(false);
    edits.schedule(() => saved.push("undone"));
    edits.cancel();
    edits.flush();
    expect(saved).toEqual(["latest"]);
  });

  test("a normal pause still saves without a blur", async () => {
    const edits = deferredSave(1);
    await new Promise<void>((resolve) => edits.schedule(resolve));
    expect(edits.pending).toBe(false);
  });
});
