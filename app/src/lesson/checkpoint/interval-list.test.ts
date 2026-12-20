import { expect, test } from "bun:test";
import { checkpoint } from "../../../../content/core/U04/CP/checkpoint.ts";
import { readsAs } from "../../answers/normalize.ts";
import { splitTypedParts } from "../grading.ts";
import { authoredTitle } from "./model.ts";

const item = checkpoint.authored.find((ex) => ex.id === "name-the-quality");
if (!item) throw new Error("Missing written interval item");
test("a written interval sequence is identified as staff reading", () => {
  expect(authoredTitle(item, "Intervals")).toBe("Intervals on the staff");
});
test("typed interval sequences keep quality and distance together", () => {
  for (const text of ["P4 m6 TT", "perfect fourth, minor sixth, tritone", "P4 minor 6th TT"]) {
    expect(readsAs("interval", text, 3)).toMatchObject({ state: "ok", display: "P4 m6 TT" });
    expect(splitTypedParts(item, { text: [text] }).text.map((part) => readsAs("interval", part))).toEqual(
      ["P4", "m6", "TT"].map((part) => readsAs("interval", part)),
    );
  }
  expect(readsAs("interval", "P4 m6 TT").state).toBe("unknown");
  expect(readsAs("interval", "P4 m6", 3).state).toBe("unknown");
  expect(readsAs("interval", "P4 m6 P3", 3).state).toBe("unknown");
  expect(splitTypedParts(item, { text: ["M3 P5 TT P8"] }).text).toHaveLength(4);
});
