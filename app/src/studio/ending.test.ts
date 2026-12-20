import { expect, test } from "bun:test";
import { METER_IDS } from "@oak/content-kit";
import { evalHeadless } from "@oak/grader/testing";
import { noteToMidi } from "@oak/theory";
import { hearEnding, newEnding } from "./ending.ts";
import { starterPlan } from "./studio-tools.ts";

test("a fresh ending changes only the last pitch and keeps comments and previous edits", async () => {
  for (const meter of METER_IDS) {
    const start = `// g4 is a note\n${starterPlan(meter).melody.replace("g4", "c4")}`;
    const reference = await evalHeadless(start, 1);
    const picks = new Set<string>();
    for (const n of [0, 0.25, 0.5, 0.75]) {
      const trial = newEnding(start, meter, () => n);
      if (!trial) throw Error(meter);
      picks.add(trial.wanted);
      expect(trial.earlier).toBe(start);
      const played = await evalHeadless(trial.reference, 1);
      expect(played.events.map((e) => e.midi)).toEqual([
        ...reference.events.slice(0, -1).map((e) => e.midi),
        noteToMidi(trial.wanted),
      ]);
      expect(hearEnding(trial, trial.reference)).toMatchObject({ match: true, restore: start });
      expect(hearEnding(trial, start)?.hint).toContain("lower");
      expect(hearEnding(trial, trial.reference.replace('4")', '5")'))?.hint).toContain("octave lower");
      expect(hearEnding(trial, `// keep this\n${trial.reference}`)?.restore).toBe(`// keep this\n${start}`);
      expect(hearEnding(trial, trial.reference.replace("piano", "vibes"))).toBeNull();
      expect(hearEnding(trial, trial.reference.replace('("c4', '("d4'))).toBeNull();
    }
    expect(picks).toEqual(new Set(["d4", "e4", "f4", "a4"]));
  }
});

test("a fresh target avoids recent guesses and unfinished examples when possible", () => {
  const draft = starterPlan("4/4").melody.replace("g4", "c4");
  const pick = (recent: string[], n = 0) => newEnding(draft, "4/4", () => n, recent)?.wanted;
  expect(pick(["d4", "e4", "f4"])).toBe("a4");
  expect(pick(["d4", "e4", "e4", "f4", "a4", "d4"])).toBe("a4");
  expect(pick(["a4", "d4", "e4", "f4"])).toBe("f4");
  expect(pick(["a4", "c4", "~", "g4"], 0.999)).toBe("f4");
  expect(pick(["d4", "d4", "d4"])).toBe("e4");
});
