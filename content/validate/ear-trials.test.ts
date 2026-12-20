import { expect, test } from "bun:test";
import { defineLesson } from "@oak/content-kit";
import { loadLessons } from "../lib/load.bun.ts";
import { parseMdx } from "../lib/mdx.ts";
import { checkSchema } from "./checks.ts";

const { lessons } = await loadLessons();

test("the player receives each authored mini-set length, including the quiz and the skippable set", () => {
  const counts = new Map<string, number>();
  const drift: string[] = [];
  for (const { def, mdxSource, sample } of lessons) {
    if (sample) continue;
    for (const s of def.steps) if (s.earTrials !== undefined) counts.set(`${def.id}.${s.id}`, s.earTrials);
    if (!mdxSource?.includes("<EarDrill")) continue;
    for (const el of parseMdx(mdxSource).elements) {
      if (el.name !== "EarDrill" || el.props.trials === undefined) continue;
      const id = `${def.id}.${el.step}`;
      if (counts.get(id) !== el.props.trials) drift.push(id);
    }
  }
  expect(drift).toEqual([]);
  expect(Object.fromEntries(counts)).toMatchObject({
    "U03.L04.S5": 6,
    "U03.L10.S2": 4,
    "U06.L07.S6": 6,
    "U12.L04.S6": 3,
    // The following lengths come from the unit specs, without an EarDrill tag.
    "U13.L02.S6": 5,
    "U13.L04.S7": 5,
    "U13.L05.S7": 6,
    "U14.L05.S6": 5,
    "U16.L05.S5": 5,
  });
  // This lesson already models each question as a separate exercise part.
  expect(counts.has("U12.L02.S5")).toBe(false);
});

test("lesson checks flag drift between EarDrill and the typed generator", () => {
  const l = lessons.find((x) => x.def.id === "U03.L04");
  if (!l?.mdxSource) throw new Error("Missing ear lesson");
  expect(checkSchema(l).issues).toEqual([]);
  for (const [from, to] of [
    ['family="fam.deg.fet-major"', 'family="fam.deg.tonic"'],
    ["level={3}", "level={1}"],
    ["trials={6}", "trials={1}"],
  ] as const) {
    const mdxSource = l.mdxSource.replace(from, to);
    expect(checkSchema({ ...l, mdxSource }).issues.join("\n")).toContain("mdx.ear-drill");
  }
});

test("a mini-set cannot replay a fixed seed on every draw", () => {
  const l = lessons.find((x) => x.def.id === "U03.L04");
  if (!l) throw new Error("Missing ear lesson");
  const def = structuredClone(l.def);
  const ex = def.steps.find((s) => s.id === "S5")?.exercise;
  if (ex?.kind !== "identify" || ex.stimulus.src !== "generator") throw new Error("Missing generator");
  ex.stimulus.seed = 7;
  expect(() => defineLesson(def)).toThrow(/earTrials/);
});
