import { describe, expect, test } from "bun:test";
import { parseRat, R } from "@oak/content-kit";
import { sectionsFromAst } from "@oak/grader";
import { evalHeadless } from "@oak/grader/testing";
import { sectionsOf } from "../../transcribe/form-map.ts";
import { sectionChart, sectionPattern } from "./section-chart.ts";

const sections = sectionsOf({ bars: 32, cuts: [1, 9, 17, 25], labels: ["A", "A", "B", "A"] });
const draft = [
  "setcpm(192/4)",
  "// The bass already has a separate turnaround.",
  'const bassA1 = note("g2 c2")',
  'const bassA = note("c2 g2")',
  'const bassB = note("e2 b2")',
  'const chordsA = note("<~ ~ ~ ~ ~ ~ ~ ~>") // first idea',
  'const chordsB = note("<~ ~ ~ ~ ~ ~ ~ ~>")',
  "bass: arrange([8, bassA1], [8, bassA], [8, bassB], [8, bassA])",
  "chords: arrange([8, chordsA], [8, chordsA], [8, chordsB], [8, chordsA])",
].join("\n");
const changes = "C E7 A7 A7 D7 G7 C C".split(" ");
describe("the standard's chord chart follows each actual arrange slot", () => {
  test("works on a bare student chart with a separate bass A and an inline note", async () => {
    const first = sectionChart(draft, sections, 0, false);
    expect(first?.linked).toEqual([1, 3]);
    if (!first) throw Error("chart");
    const written = first.write(changes);
    expect(written).toContain(".gain(.6) // first idea");
    expect(sectionChart(written, sections, 3, false)?.chart).toEqual(changes);
    const second = sectionChart(written, sections, 2, false);
    expect(second?.chart).toEqual(Array(8).fill(""));
    expect(second?.separate).toBeNull();
    const copy = sectionChart(written, sections, 0, false)?.separate?.();
    if (!copy) throw Error("separate");
    const own = sectionChart(copy, sections, 0, false);
    expect(own?.linked).toEqual([]);
    const answer = [...changes.slice(0, 7), "Dm7 G7"];
    const other = own?.write(answer);
    if (!other) throw Error("edit");
    expect(sectionChart(other, sections, 0, false)?.chart).toEqual(answer);
    expect(sectionChart(other, sections, 1, false)?.chart).toEqual(changes);
    expect(sectionsFromAst(other)).toMatchObject({ totalBars: 32 });
    const original = await evalHeadless(written, 32);
    const revised = await evalHeadless(other, 32);
    const events = (take: typeof original, changed: boolean) =>
      take.events
        .filter((e) => (e.track === "chords" && R.floor(parseRat(e.begin)) === 7) === changed)
        .map((e) => [e.track, e.begin, e.midi]);
    expect(events(original, true).length).toBeGreaterThan(0);
    expect(events(revised, true)).not.toEqual(events(original, true));
    expect(events(revised, false)).toEqual(events(original, false));
  });
  test("give just one A its own melody after the bass has already been separated", async () => {
    const music =
      draft +
      '\nconst melA = note("g4 a4")\nconst melB = note("d4 e4")\nmel: arrange([8, melA], [8, melA], [8, melB], [8, melA])';
    const part = sectionPattern(music, sections, 1, false, "mel");
    expect(part?.linked).toEqual([0, 3]);
    const split = part?.separate?.();
    if (!split) throw Error("melody");
    expect(split).toContain("mel: arrange([8, melA], [8, melA2], [8, melB], [8, melA])");
    expect(split).toContain(draft);
    expect(sectionsFromAst(split)).toMatchObject({ totalBars: 32 });
    const events = async (code: string) =>
      (await evalHeadless(code, 32)).events.map((e) => [e.track, e.begin, e.midi]);
    expect(await events(split)).toEqual(await events(music));
  });
  test("edits one section of a flat chart after a pickup and preserves other effects", () => {
    const line = `chords: chord("<~ ${[...changes, ...changes, ...changes, ...changes].join(" ")}>").voicing().s("piano").room(.2)`;
    const sheet = sectionChart(line, sections, 2, true);
    const revised = sheet?.write(["Em", ...changes.slice(1)]);
    if (!revised) throw Error("edit");
    expect(revised).toContain(".room(.2)");
    expect(sectionChart(revised, sections, 1, true)?.chart[0]).toBe("C");
    expect(sectionChart(revised, sections, 2, true)?.chart[0]).toBe("Em");
    expect(sectionChart(revised, sections, 3, true)?.chart[0]).toBe("C");
  });
  test("leaves unsupported expressions, malformed or conflicting lengths alone", () => {
    for (const code of [
      draft.replace("8, chordsA", "7, chordsA"),
      draft.replace('note("<~', 'note("<g4'),
      `${draft}\nchords: silence`,
      draft.replace("8, chordsA", "8, chordsA.fast(2)"),
      `${draft})`,
    ])
      expect(sectionChart(code, sections, 0, false)).toBeNull();
  });
});
