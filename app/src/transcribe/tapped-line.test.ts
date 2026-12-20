import { expect, test } from "bun:test";
import { METER_IDS, R } from "@oak/content-kit";
import { normalizedCode } from "../../../content/validate/harness.ts";
import { GRID_FEELS, gridTicks } from "./grid.ts";
import { ownAudioStarter } from "./recording.ts";
import { retimeBar } from "./retime-taps.ts";
import { nearestTap, tapPlan, tappedBar, tappedLine, withTaps } from "./tapped-line.ts";

test("the bar heard and the bar played back from memory share one clock at every speed", () => {
  for (const speed of [0.5, 0.75, 1]) {
    const plan = tapPlan({ start: 3.5, sec: 1.5, bars: 2, bar: 2 }, "3/4", "straight", speed, false);
    expect(plan).toMatchObject({ start: 3.5, sec: 1.5 / speed, lead: 1, repeat: true });
    expect(plan.frames.map((f) => f.label)).toEqual(["Count in", "Listen · bar 3", "Tap it back"]);
    const ticks = plan.frames[1]?.ticks ?? [];
    expect(nearestTap(ticks, -0.05)).toBe(0);
    expect(nearestTap(ticks, -0.13)).toBeNull();
    expect(nearestTap(ticks, 0.18)).toBe(1);
    expect(nearestTap(ticks, 0.96)).toBeNull();
    expect(nearestTap(ticks, NaN)).toBeNull();
  }
});

for (const meter of METER_IDS) {
  test(`${meter} · Strudel preserves every tapped entrance across feel, pickup and silent bars`, async () => {
    for (const feel of GRID_FEELS) {
      const ticks = gridTicks(meter, feel);
      const full = ticks.map((t, i) => {
        expect(nearestTap(ticks, t.at + 0.005)).toBe(i);
        return i;
      });
      const pickup = feel === "straight" || feel === "swing16";
      const part = feel === "straight" ? "bass" : feel === "triplet" ? "drums" : "melody";
      const notes = new Map([
        [2, full],
        [4, [0]],
      ]);
      const code = tappedLine(notes, 7, pickup, meter, feel, part);
      if (!code) throw Error("No tapped line");
      const played = await normalizedCode(code, { meter, bars: 7 + Number(pickup) });
      if (!played.ok) throw Error(played.error);
      const actual = played.n.all.map((e) => R.toNum(e.onset) - Number(pickup));
      const expected = [...ticks.map((t) => t.at + 2), 4];
      expect(actual.length).toBe(expected.length);
      for (const [i, v] of expected.entries()) expect(actual[i]).toBeCloseTo(v, 5);
    }
  });
}

test("write a new part or update only a completely unchanged tap line", () => {
  const opening = 'melody: note("f4 e4 d4 c4")';
  const low = 'bass: note("c3 ~ ~ ~")';
  const more = 'bass: note("c3 ~ c3 ~")';
  expect(tappedLine(new Map([[1, [0, 5]]]), 8, false, "4/4", "straight", "bass")).toContain(
    "<~ [c3 ~ ~ ~ ~ c3 ~ ~] ~@6>",
  );
  const starter = ownAudioStarter({ title: "Quay", key: null, meter: "6/8", bpm: 60 }, null);
  const first = withTaps(starter, low, undefined, starter);
  expect(first).toContain("// Quay");
  expect(first).toContain("setcpm(");
  expect(first).not.toContain("melody:");
  expect(first).toContain(low);
  expect(withTaps(starter, opening, undefined, starter)).toContain(opening);
  expect(withTaps(starter.replace("c4", "d4"), opening, undefined, starter)).toBeNull();
  expect(withTaps(opening, low)).toBe(`${opening}\n${low}`);
  expect(withTaps(low, more)).toBeNull();
  expect(withTaps(low, more, low)).toBe(more);
  expect(withTaps(low.replace("c3", "d3"), more, low)).toBeNull();
  expect(tappedLine(new Map([[2, [0]]]), 2, false, "4/4", "straight", "melody")).toBeNull();
  expect(tappedLine(new Map(), 4, false, "4/4", "straight", "melody")).toBeNull();
});

test("name a note, tap another bar and keep both without touching edits or undoing an intentional rest", () => {
  const write = (...bars: number[]) =>
    tappedLine(new Map(bars.map((bar) => [bar, [0, 3]])), 8, true, "6/8", "straight", "melody") ?? "";
  const first = write(2, 5);
  const named = first.replace("c4", "eb4").replace("c4", "f#4");
  const second = write(0, 2, 4, 5, 6);
  const edited = withTaps(named, second, first);
  expect(edited).toBe(
    second.replace("~ [c4 ~ ~ c4 ~ ~] ~ [c4 ~ ~ c4 ~ ~]", "~ [c4 ~ ~ c4 ~ ~] ~ [eb4 ~ ~ f#4 ~ ~]"),
  );
  expect(edited).toContain("[eb4 ~ ~ f#4 ~ ~]");
  expect(withTaps(edited ?? "", write(0, 2, 4, 5, 6, 7), second)).toContain("eb4 ~ ~ f#4");
  expect(withTaps(named, write(1, 5), first)).toBeNull();
  expect(withTaps(named.replace("eb4", "~"), second, first)).toBeNull();
  expect(withTaps(named.replace("piano", "ebass"), second, first)).toBeNull();
  expect(withTaps(named.replace("f#4", "f#4@2"), second, first)).toBeNull();
  expect(withTaps(named.replace("~@3", "~@4"), second, first)).toBeNull();
  expect(withTaps(named, second)).toBeNull();
  expect(withTaps(named, first, first)).toBeNull();
});

test("Low Tide · use the taps to retime one named bass bar and leave its neighbour alone", async () => {
  const bass = 'bass: note("<[c2@6 c2@3 g2@3] [ab2@4 eb3@4 ab2@4]>").s("sine").gain(.55)';
  const beats = tappedBar("12/8", "straight", [0, 3, 6], "bass", true);
  expect(beats).toBe("c3@3 c3@3 c3@6");
  const change = retimeBar(bass, "bass", 1, 2, beats);
  expect(change?.next).toBe(bass.replace("ab2@4 eb3@4 ab2@4", "ab2@3 eb3@3 ab2@6"));
  const edited = await normalizedCode(change?.next ?? "", { meter: "12/8", bars: 2 });
  if (!edited.ok) throw Error(edited.error);
  expect(edited.n.all.map((n) => [n.midi, R.toNum(n.onset), R.toNum(n.dur)])).toEqual([
    [36, 0, 0.5],
    [36, 0.5, 0.25],
    [43, 0.75, 0.25],
    [44, 1, 0.25],
    [51, 1.25, 0.25],
    [44, 1.5, 0.5],
  ]);
  expect(retimeBar(bass, "bass", 1, 4, beats)).toBeNull();
  expect(retimeBar(bass, "bass", 0, 2, "c3 c3")).toBeNull();
  for (const s of [
    `${bass}.slow(2)`,
    `${bass}\n.fast(2)`,
    `${bass}\n${bass}`,
    bass.replace("c2@6", "[c2,d2]"),
    bass.replace("c2@6", "c2*2"),
    `/*${bass}*/`,
    `bass: s("bd") // old ${bass}`,
    `bass: note("c3").slow(2) // ${bass}`,
  ]) {
    expect(retimeBar(s, "bass", 1, 2, beats)).toBeNull();
  }
});
test("holding a tap keeps its attack across all counts, including the first gap and swung pairs", async () => {
  for (const meter of METER_IDS)
    for (const feel of GRID_FEELS) {
      const steps = gridTicks(meter, feel);
      const times = [1, steps.length - 1];
      const code = tappedLine(new Map([[0, times]]), 1, false, meter, feel, "melody", true);
      if (!code) throw Error(meter);
      const played = await normalizedCode(code, { meter, bars: 1 });
      if (!played.ok) throw Error(played.error);
      expect(played.n.all).toHaveLength(2);
      for (const [i, n] of played.n.all.entries()) {
        expect(R.toNum(n.onset)).toBeCloseTo(steps[times[i] ?? 0]?.at ?? -1);
        expect(R.toNum(R.add(n.onset, n.dur))).toBeCloseTo(i === 0 ? (steps.at(-1)?.at ?? -1) : 1);
      }
      expect(tappedBar(meter, feel, times, "drums", true)).toBe(tappedBar(meter, feel, times, "drums"));
    }
});
