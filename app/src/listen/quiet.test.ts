import { expect, test } from "bun:test";
import { contrasts, topics } from "../tutor/ear-examples.ts";
import { transferOf } from "../tutor/ear-transfer.ts";
import { quietContrast, quietRebuild, quietStudy, quietWriting } from "./quiet.ts";
import { puzzles } from "./rebuild/puzzles.ts";
import { studies } from "./studies.ts";
import { writingStudies } from "./write/pieces.ts";

function check(unit: string, ...directions: string[]) {
  for (const text of directions) {
    expect(text.trim(), unit).toBeTruthy();
    expect(text, unit).not.toMatch(
      /\b(sing|hum|singing|humming|speak|say|aloud|out loud|your voice|clapping)\b|(?:^|\. )Clap /i,
    );
  }
}

test("Quiet mode keeps the same challenges, answers and music through comparison, rebuilding and writing", () => {
  for (const source of studies) {
    const { unit } = source;
    const original = puzzles.get(unit);
    const line = writingStudies.get(unit);
    if (!original || !line) throw Error(unit);
    const comparison = quietStudy(source);
    const p = quietRebuild(original);
    const w = quietWriting(line);
    check(
      unit,
      comparison.cue,
      comparison.question,
      comparison.why,
      comparison.tryIt,
      p.recall,
      p.read,
      p.cue,
      p.why,
      p.tryIt,
      ...p.slots.map((s) => s.hint),
      w.cue,
      w.hint,
      w.reply,
    );
    expect(comparison.lines).toBe(source.lines);
    expect(p.slots.map((s) => s.answer)).toEqual(original.slots.map((s) => s.answer));
    expect(w.lines).toBe(line.lines);
  }
  expect(writingStudies.get("U02")?.cue).toContain("Hum the four strikes");
});

test("Quiet mode covers both Ear practice and the unseen transfers", () => {
  for (const topic of topics) {
    const c = quietContrast(contrasts[topic]);
    expect(c.patterns).toBe(contrasts[topic].patterns);
    check(topic, c.question, c.cue, c.predict, c.explain, c.transfer);
    for (const i of [0, 1]) {
      const { study } = transferOf(topic, i);
      check(topic, study.cue, study.hint, study.reply);
    }
  }
});
