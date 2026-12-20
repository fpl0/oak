import { expect, test } from "bun:test";
import { stripMarkers } from "@oak/content-kit";
import { checkpoint } from "../core/U01/CP/checkpoint.ts";

test("the three-line checkpoint lets a learner add a whole snare line while protecting the kick", () => {
  const task = checkpoint.authored.find((item) => item.id === "backbeat-three-lines");
  if (task?.kind !== "code-modify") throw new Error("Missing backbeat item");
  const { code, editable } = stripMarkers(task.code.starter);
  const hats = code.indexOf("hats:");
  expect(hats).toBeGreaterThan(code.indexOf("kick:"));
  expect(editable).toEqual([{ from: hats, to: code.length }]);
  expect(task.constraints?.some((c) => c.c === "edit-only-regions")).toBe(true);
});
