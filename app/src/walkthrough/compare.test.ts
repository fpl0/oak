import { afterAll, expect, mock, setDefaultTimeout, test } from "bun:test";
import { isDescriptive } from "@oak/content-kit";
import { createBunGraderHost } from "@oak/grader/host/bun";
import { SAMPLE_WALKTHROUGH } from "../../../content/walkthroughs/_sample/def.ts";

setDefaultTimeout(60_000);
const host = createBunGraderHost({ backend: "bun-worker", toolbox: [], spare: false });
mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  graderHost: async () => host,
}));
const { readPiece } = await import("../studio/piece-read.ts");
const { describeCompare, WORDS, fileWords, fetchWords, videoWords, creditWords } = await import(
  "./compare.ts"
);
afterAll(() => host.dispose());
const options = { meter: "4/4", key: null, bars: 4 } as const;
const code = 'drums: s("bd*4")';

test("real pieces describe alike, differing dimensions, and an unread version", async () => {
  const oak = await readPiece(code, options);
  const same = await readPiece(code, options);
  const other = await readPiece('drums: s("hh*8")', options);
  const unread = await readPiece("drums: s(", options);
  expect(unread).toBeNull();
  expect(oak).not.toBeNull();
  expect(same).not.toBeNull();
  expect(other).not.toBeNull();
  if (!oak || !same || !other) throw new Error("fixture did not evaluate");
  const strings = [
    describeCompare(same.view, oak.view),
    describeCompare(other.view, oak.view),
    describeCompare(unread?.view ?? null, oak.view),
  ];
  expect(strings).toEqual([
    "Your version and Oak's sound alike in sound, rhythm, notes, harmony and form.",
    "Yours differs from Oak's in sound and rhythm.",
    "Oak can't read your version yet: run it first.",
  ]);
  for (const text of strings) expect(isDescriptive(text)).toBe(true);
});

test("all walkthrough copy, including file states and authored notes, is descriptive", () => {
  const texts = [
    ...Object.values(WORDS),
    fileWords("steps/03.strudel", false),
    fileWords("deps/helper.strudel", true),
    fetchWords("wt.sample"),
    videoWords("video.mp4"),
    creditWords("Oak"),
    SAMPLE_WALKTHROUGH.title,
    ...SAMPLE_WALKTHROUGH.chapters.map((c) => c.title),
    ...SAMPLE_WALKTHROUGH.steps.flatMap((s) => [s.title, s.note, s.changedByOak ?? ""]),
  ];
  for (const text of texts) expect(isDescriptive(text)).toBe(true);
});
