import { expect, test } from "bun:test";
import { stripMarkers } from "@oak/content-kit";
import { draftRanges, sameStarter } from "./editable-draft.ts";

function moved(marked: string, draft: string) {
  const { code, editable } = stripMarkers(marked);
  return draftRanges(code, editable ?? [], draft)?.map(({ from, to }) => draft.slice(from, to)) ?? null;
}

test("reopening a changed multiline region never includes the locked prefix or suffix", () => {
  expect(moved("pre⟪old⟫post", "prelonger\nlinepost")).toEqual(["longer\nline"]);
  expect(moved("pre⟪old⟫post", "prepost")).toEqual([""]);
  expect(moved("pre⟪⟫post", "prelude post")).toEqual(["lude "]);
  expect(moved("pre⟪old⟫post", "otheroldpost")).toBeNull();
  expect(moved("head⟪old⟫middle⟪⟫end", "headoopsend")).toBeNull();
});

test("a separator between bars stays between the bars when rests move inside them", () => {
  const marked = "<⟪[~ ~ ~ ~]⟫ ~ ⟪[~ ~ ~ ~]⟫>";
  expect(moved(marked, "<[x y z ~] ~ [a ~ b c]>")).toEqual(["[x y z ~]", "[a ~ b c]"]);
  expect(moved(marked, "<[x ~ y ~] ~ [a ~ b ~]>")).toEqual(["[x ~ y ~]", "[a ~ b ~]"]);
});

test("a single space between two groups leaves each group editable as a whole", () => {
  const marked = "<⟪a b c d⟫ ⟪a b c d⟫>";
  expect(moved(marked, "<tall dots low notes x y z w>")).toEqual(["tall dots low notes", "x y z w"]);
  expect(moved(marked, "<changed a b c d>")).toEqual(["changed", "a b c d"]);
  expect(moved(marked, "<a b c d >")).toEqual(["a b c d", ""]);
});

test("only identical starter permissions preserve the live map on a controlled render", () => {
  const first = { starter: "abc", editable: [{ from: 0, to: 1 }] };
  expect(sameStarter(first, { ...first, editable: [{ from: 0, to: 1 }] })).toBe(true);
  expect(sameStarter(first, { ...first, editable: [{ from: 1, to: 2 }] })).toBe(false);
  expect(sameStarter(first, { ...first, starter: "xyz" })).toBe(false);
  expect(sameStarter(first, true)).toBe(false);
  expect(sameStarter({ editable: [] }, { editable: [] })).toBe(false);
});
