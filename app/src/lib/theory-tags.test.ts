import { expect, test } from "bun:test";
import { releaseTags } from "../album/model.ts";
import { theoryTags } from "../capstone/piece.ts";
import { usedOnRelease } from "../session/coda-model.ts";
import { distinctTheoryTags } from "./theory-tags.ts";

const bass = "Bass–kick lock, syncopated bass";

test("C3 on Album and Coda keeps one B04 label without rewriting existing releases", () => {
  const saved = Object.freeze([
    "Verse–chorus",
    "Energy curve & contrast",
    "Arranging sections in code",
    bass,
    "Lead sheets",
    "ii–V–I (bars 30–32)",
    "syncopated bass",
  ]);
  expect(releaseTags(saved)).toEqual(saved.slice(0, -1));
  expect(usedOnRelease(saved, [], 12).theory).toEqual(saved.slice(0, -1));
  expect(saved.at(-1)).toBe("syncopated bass");
});

test("C3's new release folds the analyser's device into the earned skill before the 12-tag limit", () => {
  const tags = theoryTags(
    [{ id: "lock", skills: ["B04"] }] as never,
    { rubric: [{ ruleId: "lock", ok: true }] } as never,
    {
      schemas: [],
      devices: ["syncopated bass (16 notes)", ...Array.from({ length: 11 }, (_, i) => `device ${i}`)],
    } as never,
    () => bass,
  );
  expect(tags).toHaveLength(12);
  expect(tags[0]).toBe(bass);
  expect(tags.at(-1)).toBe("device 10");
  expect(
    theoryTags(
      [],
      { rubric: [] } as never,
      { schemas: [], devices: ["syncopated bass (16 notes)"] } as never,
      () => null,
    ),
  ).toEqual(["syncopated bass"]);
});

test("order, casing and whitespace cannot resurrect duplicates or erase distinct musical details", () => {
  const labels = [
    bass,
    "syncopated bass (16 notes)",
    "bass",
    "ii–V–I (bars 3–4)",
    "ii–V–I (bars 11–12)",
    "Modal harmony (♭VII, I–♭VII–IV, i–IV)",
    "I–♭VII–IV",
  ];
  expect(distinctTheoryTags([" Syncopated Bass ", ...labels, "Bass", ""])).toEqual(labels);
});
