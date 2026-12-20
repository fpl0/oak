// Oak 2.0 W3 habits mirror (PLAN §4 S6): "Not this time" adds the habit's avoidance card once, and the tab's words
// only describe (W3 Review Focus 1 and 4).
import { describe, expect, test } from "bun:test";
import { isDescriptive } from "../descriptive.ts";
import { HABIT_CATEGORIES, HABIT_WORDS, habitCardId, notThisTime, withCategory } from "./model.ts";

describe("Not this time", () => {
  const at = "2026-11-25T10:00:00.000Z";
  test("appends the habit card once", () => {
    const once = notThisTime([], "tempo.84-92", at);
    expect(once).toEqual([{ cardId: "habit.tempo.84-92", drawnAt: at }]);
    expect(notThisTime(once, "tempo.84-92", "2026-11-26T10:00:00.000Z")).toEqual(once);
  });

  test("keeps the cards already drawn, and reads undefined as none", () => {
    const drawn = [{ cardId: "card.no-hats", drawnAt: at }];
    expect(notThisTime(drawn, "sound.bass.ebass", at)).toEqual([
      ...drawn,
      { cardId: "habit.sound.bass.ebass", drawnAt: at },
    ]);
    expect(notThisTime(undefined, "form.loop", at)).toEqual([{ cardId: "habit.form.loop", drawnAt: at }]);
    expect(habitCardId("kit.oak909")).toBe("habit.kit.oak909");
  });
});

describe("words", () => {
  test("the scope and evidence threshold are explicit and a habit can be worth keeping", () => {
    expect(HABIT_WORDS.empty).toContain("at least three sketches");
    expect(HABIT_WORDS.empty).toContain("at least half");
    expect(HABIT_WORDS.intro).toContain("free sketches");
    expect(HABIT_WORDS.intro).toContain("starting parts and defaults");
    expect(HABIT_WORDS.compare).toContain("keep");
    expect(HABIT_WORDS.soundsLikeIntro).toContain("keep");
  });

  test("every HABIT_WORDS value only describes", () => {
    for (const [k, v] of Object.entries(HABIT_WORDS))
      expect({ k, ok: isDescriptive(v) }).toEqual({ k, ok: true });
  });
});

test("X24 AC18: category prompts preserve text and start a new line", () => {
  expect(withCategory("", "Sound")).toBe("Sound: ");
  expect(withCategory("a", "Form")).toBe("a\nForm: ");
  expect(withCategory("a\n", "Melody")).toBe("a\nMelody: ");
  expect(HABIT_CATEGORIES).toEqual(["Sound", "Harmony", "Melody", "Rhythm", "Form"]);
  for (const category of HABIT_CATEGORIES) expect(isDescriptive(category)).toBe(true);
});
