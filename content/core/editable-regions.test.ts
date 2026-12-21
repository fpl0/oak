// These checks compare the edit locations to the actions named in learner prompts.
// No answer keys or scoring are involved.
import { describe, expect, test } from "bun:test";
import { type LessonDef, stripMarkers } from "@oak/content-kit";
import rooms from "../advanced/A1/L04/lesson.ts";
import bass from "../advanced/A1/L05/lesson.ts";
import mix from "../advanced/A2/L05/lesson.ts";
import accents from "../advanced/R1/L06/lesson.ts";
import chart from "./U06/L09/lesson.ts";
import hook from "./U07/L10/lesson.ts";
import verse from "./U09/L07/lesson.ts";
import groove from "./U13/L06/lesson.ts";

function edit(lesson: LessonDef, id: string) {
  const exercise = lesson.steps.find((s) => s.exercise?.id === id)?.exercise;
  if (!exercise) throw new Error("Missing step");
  const source = "code" in exercise ? exercise.code : "answer" in exercise ? exercise.answer : null;
  if (!source || typeof source !== "object" || !("starter" in source) || typeof source.starter !== "string")
    throw new Error("Missing starter");
  const { code, editable } = stripMarkers(source.starter);
  if (!editable) throw new Error("Missing boxes");
  const boxes = editable.map(({ from, to }) => ({
    before: code.slice(0, from).split("\n").at(-1),
    text: code.slice(from, to),
    after: code.slice(to).split("\n")[0],
  }));
  return { boxes, prompt: exercise.prompt };
}

describe("lesson editing access", () => {
  test("a new declaration has its own line outside the existing arrangement", () => {
    const { boxes } = edit(verse, "once-only");
    expect(boxes).toHaveLength(2);
    expect(boxes[0]).toEqual({ before: "", text: "", after: "" });
    expect(boxes[1]?.before).toContain("drums: arrange(");
  });
  test("both requested calls can go after the sound patterns, outside the quotes", () => {
    const { boxes } = edit(groove, "take-the-shuffle-down");
    expect(boxes).toHaveLength(3);
    for (const [index, part] of [
      [1, "kick"],
      [2, "hats"],
    ] as const) {
      expect(boxes[index]?.text).toBe("");
      expect(boxes[index]?.before).toStartWith(`${part}: `);
      expect(boxes[index]?.before).toEndWith('")');
    }
  });
  test("both promised ways of entering chords and the choice of key are editable", () => {
    const chords = edit(chart, "by-ear-bass-first").boxes[1];
    expect(chords?.before).toBe("chords: ");
    expect(chords?.text).toContain(".add(");
    expect(chords?.after).toStartWith(".s(");
    const home = edit(hook, "catch-the-hook").boxes[1];
    expect(home?.before).toEndWith('.scale("');
    expect(home?.after).toStartWith(":major");
  });
  test("an optional level or accent can be added without editing a locked line", () => {
    for (const [lesson, id, label] of [
      [bass, "warm-the-bass", "bass:"],
      [accents, "three-three-two", "hats:"],
    ] as const) {
      const slot = edit(lesson, id).boxes.at(-1);
      expect(slot?.before).toStartWith(label);
      expect(slot?.text).toBe("");
      expect(slot?.after).toBe("");
    }
  });
  test("the sound and mix instructions point to editable controls", () => {
    expect(edit(rooms, "two-rooms").prompt).toContain(".roomsize()");
    expect(edit(mix, "put-the-tune-on-top").prompt).toContain("chords line");
    const frontMiddleBack = mix.steps.find((s) => s.exercise?.id === "front-middle-back")?.exercise;
    if (!frontMiddleBack || !("code" in frontMiddleBack)) throw new Error("Missing step");
    // The prompt invites making either the chords or the bass louder or busier, so neither line is locked.
    const starter =
      typeof frontMiddleBack.code === "string" ? frontMiddleBack.code : frontMiddleBack.code.starter;
    expect(stripMarkers(starter).editable).toBeNull();
  });
});
