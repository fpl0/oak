import { expect, test } from "bun:test";
import { METER_GROUPINGS, METER_IDS } from "@oak/content-kit";
import { METERS } from "@oak/theory";
import { gridOf } from "./grid.ts";
import { chordWindow, pitchWindow } from "./pitch-window.ts";
import {
  countBpm,
  countedSpan,
  countLabel,
  countPattern,
  countPlan,
  divisionPair,
  tapCue,
} from "./recording-count.ts";
import { beatPair } from "./recording-focus.ts";
import { tapPlan } from "./tapped-line.ts";

test("one lead-in matches every recording grid, including the two different nines", () => {
  for (const meter of METER_IDS) {
    const first = countPattern(meter, "straight");
    expect(first[0]?.accent).toBe("down");
    expect(first.at(-1)?.at).toBeLessThan(1);
    expect(first.filter((t) => t.accent !== "division").length).toBe(
      METERS[meter].grouping.length === METERS[meter].num
        ? METERS[meter].num
        : METERS[meter].tempoUnit === "eighth"
          ? METERS[meter].grouping.length
          : METERS[meter].unitsPerBar,
    );
    expect(countLabel(meter)).not.toContain("9/8i");
    expect(tapCue(meter)).toContain("Tap");
  }
  expect(countLabel("9/8")).toContain("3+3+3");
  expect(countLabel("9/8i")).toContain("2+2+2+3");
  expect(
    countPattern("5/4", "straight")
      .filter((t) => t.accent === "group")
      .map((t) => t.at),
  ).toEqual([0.6]);
  expect(
    countPattern("7/8", "straight")
      .filter((t) => t.accent === "group")
      .map((t) => t.at),
  ).toEqual([2 / 7, 4 / 7]);
  expect(countPattern("4/4", "swing")[1]?.at).toBeCloseTo(1 / 6);
});
test("the alternative pulse has the same physical bar boundaries regardless of grouping", () => {
  const grid = gridOf(84, "3/4", 0.409);
  if (!grid) throw Error();
  expect(countBpm(grid, "6/8")).toBe(56);
  const a = gridOf(84.1, "3/4", 0.409);
  if (!a) throw Error();
  const b = gridOf(countBpm(a, "6/8"), "6/8", 0.409);
  if (!b) throw Error();
  expect(b.barSec).toBeCloseTo(a.barSec, 9);
  expect(countBpm(b, "3/4")).toBe(84.1);
  expect(countBpm(grid, "3/4")).toBe(84);
  expect(countBpm({ barSec: 0.5, downbeatS: 0 }, "9/8i")).toBeNull();
  expect(countBpm({ barSec: 10, downbeatS: 0 }, "2/4")).toBeNull();
  expect(gridOf(56, "6/8", 0.409)).toEqual(grid);
  expect(countPattern("3/4", "straight").map((t) => t.at)).toEqual(
    countPattern("6/8", "straight").map((t) => t.at),
  );
  expect(countPattern("3/4", "straight").map((t) => t.accent)).not.toEqual(
    countPattern("6/8", "straight").map((t) => t.accent),
  );
});
test("count only complete bars starting near the current loop, ignoring pickup and tail", () => {
  const g = { barSec: 2, downbeatS: 0.4 };
  expect(countedSpan(g, 2, 0)).toBeNull();
  expect(countedSpan(g, 8.5, 0)).toEqual({ start: 0.4, bar: 0, bars: 2, sec: 2 });
  expect(countedSpan(g, 8.5, 4.3999)).toEqual({ start: 4.4, bar: 2, bars: 2, sec: 2 });
  expect(countedSpan(g, 8.5, 8.49)).toEqual({ start: 6.4, bar: 3, bars: 1, sec: 2 });
});

test("the two passes keep every tap and change just the even divisions, from either starting count", () => {
  const span = { bar: 2, bars: 2, sec: 2.5, start: 5.4 };
  for (const [simple, compound, pulse] of [
    ["2/4", "6/8", 2],
    ["3/4", "9/8", 3],
    ["4/4", "12/8", 4],
  ] as const) {
    for (const meter of [simple, compound]) {
      expect(divisionPair(meter)).toEqual([simple, compound]);
      for (const rate of [1, 0.75]) {
        const plan = countPlan(span, meter, "swing", rate, true);
        expect(plan).toMatchObject({ repeat: true, lead: 0, rate, start: 5.4 });
        expect(plan.sec).toBeCloseTo(2.5 / rate);
        expect(plan.frames.map((f) => f.label)).toEqual([
          `Bar 3 · ${simple} · 2 per beat`,
          `Bar 3 · ${compound} · 3 per beat`,
        ]);
        for (const [pass, { ticks }] of plan.frames.entries()) {
          const divisions = pass + 2;
          expect(ticks).toHaveLength(pulse * divisions);
          for (const [index, tick] of ticks.entries()) {
            expect(tick.accent).toBe(index === 0 ? "down" : index % divisions ? "division" : "beat");
            expect(tick.at * plan.sec).toBeCloseTo((index * 2.5) / (rate * pulse * divisions), 8);
          }
        }
      }
    }
  }
  for (const odd of ["5/4", "5/8", "7/8", "9/8i"] as const) {
    expect(divisionPair(odd)).toBeNull();
    expect(countPlan(span, odd, "straight", 1, true).repeat).toBe(false);
  }
});

test("a final complete bar can play twice, while a normal replay restores its count-in and grid feel", () => {
  const span = { bar: 7, bars: 1, sec: 2.5, start: 17.5 };
  const pair = countPlan(span, "4/4", "triplet", 0.75, true);
  expect(pair.frames.map((f) => f.ticks.length)).toEqual([8, 12]);
  expect(pair.frames.every((f) => f.label.startsWith("Bar 8"))).toBe(true);
  const replay = countPlan(span, "4/4", "triplet", 0.75, false);
  expect(replay).toMatchObject({ repeat: false, start: span.start, lead: 1 });
  expect(replay.frames.map((f) => f.label)).toEqual(["Count in", "Bar 8"]);
  expect(replay.frames.map((f) => f.ticks.length)).toEqual([12, 12]);
  expect(replay.sec * replay.rate).toBeCloseTo(span.sec);
  expect(
    countPlan({ ...span, bar: 0, bars: 2 }, "3/4", "straight", 1, false).frames.map((f) => f.label),
  ).toEqual(["Count in", "Bar 1", "Bar 2"]);
});

test("the other bar comes from the same two-bar region at either speed", () => {
  const span = { bar: 2, bars: 2, sec: 2.5, start: 5.4 };
  for (const rate of [1, 0.75]) {
    const other = countPlan(span, "4/4", "straight", rate, true, 1);
    expect(other.start).toBeCloseTo(7.9);
    expect(other.frames.every((f) => f.label.startsWith("Bar 4"))).toBe(true);
    expect(countPlan({ ...span, bars: 1 }, "4/4", "straight", rate, true, 1).start).toBe(span.start);
    expect(countPlan(span, "4/4", "straight", rate, false, 1).start).toBe(span.start);
  }
});

test("every supported grouping moves the accents without shifting attacks or bar lines", () => {
  const span = { bar: 1, start: 3.75, bars: 2, sec: 3.5 };
  for (const id of METER_IDS) {
    for (const choice of METER_GROUPINGS[id] ?? []) {
      const expected = choice
        .slice(0, -1)
        .map((_, i) => choice.slice(0, i + 1).reduce((a, b) => a + b, 0) / METERS[id].unitsPerBar);
      const plan = countPlan(span, id, "straight", 0.75, false, 0, choice);
      const marks = countPattern(id, "straight").map((tick) => tick.at);
      expect(plan.start).toBe(span.start);
      expect(plan.sec).toBeCloseTo(span.sec / 0.75);
      expect(countLabel(id, choice)).toContain(choice.join("+"));
      expect(tapCue(id, choice)).toContain(choice.join("+"));
      for (const { ticks } of [...plan.frames, ...tapPlan(span, id, "straight", 0.75, true, choice).frames]) {
        expect(ticks.map(({ at }) => at)).toEqual(marks);
        expect(ticks.filter(({ accent }) => accent === "group").map(({ at }) => at)).toEqual(expected);
      }
    }
  }
  expect(tapCue("5/4", [2, 3])).toContain("Lean on 1 and 3");
  expect(tapCue("7/8", [3, 2, 2])).toContain("1 2 3 | 1 2 | 1 2");
  expect(countPattern("7/8", "straight", [3, 3])).toEqual(countPattern("7/8", "straight"));
});

test("in 3+2+2 the second beat starts one eighth later in the loop, pitch finder and chord window", () => {
  const grid = { downbeatS: 0.5, barSec: 7 };
  const grouping = [3, 2, 2];
  expect(beatPair(grid, "7/8", 30, 0)?.loop.endS).toBe(4.5);
  expect(beatPair(grid, "7/8", 30, 0, 0, grouping)?.loop.endS).toBe(5.5);
  const source = { grid, meter: "7/8", duration: 30, feel: "straight", grouping } as const;
  expect(pitchWindow(source, 2.5)?.label).toBe("Bar 1 · beat 1 · 3");
  const second = pitchWindow(source, 3.5);
  if (!second) throw new Error("Missing pitch window");
  expect(second.label).toBe("Bar 1 · beat 2");
  expect(chordWindow(source, second, 1).endS).toBeCloseTo(5.5);
});
