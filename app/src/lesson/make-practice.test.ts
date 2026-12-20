import { expect, test } from "bun:test";
import { stripMarkers } from "@oak/content-kit";
import { evalHeadless } from "@oak/grader/testing";
import { loadLessons } from "../../../content/lib/load.bun.ts";
import { practiceRange } from "../lib/practice-starts.ts";
import { keepPair, practiceStarts, readPair, startPair, updatePair } from "./make-practice.ts";

test("the ear draft leaves tempo, other parts, key and sound intact", () => {
  const code = 'setcpm(101/4)\n\nkick: s("bd*4")\nmel: n("0 1 4").scale("D4:minor").s("piano")';
  const choices = practiceStarts(code, 96, "4/4");
  expect(choices.map((p) => p.label)).toEqual(["kick", "mel", null]);
  expect(choices[1]?.code).toBe(code.replace("0 1 4", "~"));
  expect(choices.at(-1)?.code).toBe("setcpm(101/4)\n\n");
  expect(practiceStarts('const a = note("a3")\nmel: arrange([2, a])', 72, "6/8").at(-1)).toEqual({
    label: null,
    code: "setcpm(72/2)\n\n",
    range: { from: 14, to: 14 },
  });
});

test("after editing other parts a learner can select the right named pattern again", () => {
  const select = (code: string, label: string, section = false) => {
    const spot = practiceRange(code, label, section);
    return spot ? code.slice(spot.from, spot.to) : null;
  };
  const draft = 'bass: note("c3 f2 g2")\nmel: note("d4 a4")';
  expect(select(draft, "mel")).toBe("d4 a4");
  expect(select(`${draft}\nmel: s('hh')`, "mel")).toBeNull();
  expect(select(`${draft}\n_mel: s('hh')`, "mel")).toBe("d4 a4");
  const score = 'const mel2Chorus = n( "~" ).scale("D4:major")\nmel: arrange([4,mel2Chorus])';
  expect(select(score, "mel2Chorus", true)).toBe("~");
  expect(select(score, "melChorus", true)).toBeNull();
  expect(select(score, "mel")).toBeNull();
});

test("named parts preserve clips that use the same music elsewhere", () => {
  const pattern = 'const melA = note("d4 e4")';
  const joint = 'mel: arrange([2,melA],[2,melA]).s("piano")';
  const starts = (s: string) => practiceStarts(`${pattern}\n${s}`, 88, "4/4");
  const shared = starts(`${joint}\n// melA has two appearances`)[0];
  expect(shared?.section).toEqual({
    track: "mel",
    period: 4,
    passages: [
      { fromBar: 0, bars: 2 },
      { fromBar: 2, bars: 2 },
    ],
  });
  expect(shared?.copies).toHaveLength(2);
  expect(shared?.copies?.[1]?.code).toContain("mel: arrange([2,melA],[2,mel2A])");
  expect(shared?.copies?.[1]?.code).toContain('const mel2A = note("~")');
  expect(starts(`const mel2A = silence\n${joint}`)[0]?.copies?.[0]?.label).toBe("mel3A");
  for (const other of [
    `${joint}\nbass: melA`,
    `${joint}\nconst again = melA`,
    `${joint}.slow(2)`,
    "mel: stack(melA, melA)",
    "mel: arrange([1,melA + 1])",
    "_mel: melA",
  ]) {
    expect(starts(other).map((s) => s.label)).toEqual([null]);
  }
});
test("copies survive a reload independently and remember which one used a tutor card", () => {
  const code = 'mel: note("c4 d4")';
  const first = { code, assisted: true };
  const seed = practiceStarts(code, 90, "4/4").at(-1);
  if (!seed) throw new Error("Missing tempo draft");
  const pair = startPair("sketch", first, seed);
  const updated = updatePair(pair, { code: 'mel: note("e4")', assisted: false });
  expect(updated.range).toBeNull();
  expect(updated.first).toEqual(first);
  expect(updated.second.code).not.toBe(code);
  const data = new Map<string, string>();
  const store = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
    removeItem: (k: string) => data.delete(k),
  };
  keepPair("U01.L01", 1, updated, store);
  expect(readPair("U01.L01", 1, store)).toEqual(updated);
  expect(readPair("U01.L01", 2, store)).toBeNull();
  expect(readPair("U01.L02", 1, store)).toBeNull();
  keepPair("U01.L01", 1, null, store);
  expect(readPair("U01.L01", 1, store)).toBeNull();
  expect(readPair("U01.L01", 1, { ...store, getItem: () => "{broken" })).toBeNull();
});

test("every lesson offers a tempo-only draft, and an emptied part actually goes silent in Strudel", async () => {
  const { lessons, errors } = await loadLessons();
  expect(errors).toEqual([]);
  const problems: string[] = [];
  let layers = 0,
    sections = 0,
    copies = 0;
  const coverage = new Set<string>();
  for (const { def, sample } of lessons) {
    if (sample) continue;
    const ex = def.steps.find((s) => s.kind === "make")?.exercise;
    if (ex?.kind !== "code-make") throw new Error(def.id);
    const code = stripMarkers(ex.code.starter).code;
    const options = practiceStarts(code, def.bpm, ex.meter ?? def.meter);
    expect(options.at(-1)?.label).toBeNull();
    if (options.length > 1) coverage.add(def.id);
    const original = options.some((s) => s.section) ? (await evalHeadless(code, ex.bars[1])).events : [];
    for (const start of options.flatMap((s) => [s, ...(s.copies ?? [])])) {
      if (!start.label) continue;
      layers++;
      expect(start.code.slice(start.range.from, start.range.to)).toBe("~");
      try {
        const rendered = await evalHeadless(start.code, ex.bars[1]);
        if (start.section) {
          sections++;
          if (options.some((s) => s.copies?.includes(start))) copies++;
          const { track, passages, period } = start.section;
          const omit = (e: (typeof original)[number]) =>
            e.track === track &&
            (!passages.length ||
              passages.some((p) => e.onset % period >= p.fromBar && e.onset % period < p.fromBar + p.bars));
          const signature = (e: (typeof original)[number]) =>
            JSON.stringify([e.track, e.onset, e.begin, e.end, e.midi, e.s]);
          const wanted = original.filter((e) => !omit(e));
          if (
            wanted.length === original.length ||
            JSON.stringify(wanted.map(signature).sort()) !==
              JSON.stringify(rendered.events.map(signature).sort())
          )
            problems.push(`${def.id}: ${start.label} changed other notes or dropped the wrong section`);
        } else if (rendered.events.some((event) => event.track === start.label))
          problems.push(`${def.id}: ${start.label} still plays`);
      } catch (e) {
        problems.push(`${def.id}: ${start.label} ${String(e)}`);
      }
    }
  }
  expect(problems).toEqual([]);
  expect(layers).toBeGreaterThan(300);
  expect(coverage.size).toBeGreaterThanOrEqual(177);
  expect(sections).toBeGreaterThanOrEqual(78);
  expect(copies).toBeGreaterThanOrEqual(4);
  for (const id of ["U09.L02", "U09.L03", "U09.L04", "U09.L05", "U09.L06", "U09.L07", "U17.L02", "U17.L03"])
    expect(coverage.has(id)).toBe(true);
}, 60_000);
