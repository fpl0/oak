import { expect, test } from "bun:test";
import type { LessonDef } from "@oak/api";
import filters from "../../../content/advanced/A1/L02/lesson.ts";
import envelopes from "../../../content/advanced/A1/L03/lesson.ts";
import space from "../../../content/advanced/A1/L04/lesson.ts";
import { NEUTRAL_PROFILE, openCategories, stimulusTrial } from "./grading.ts";

for (const lesson of [filters, envelopes, space] as LessonDef[]) {
  test(`${lesson.id} only asks about its own pair of sound changes, including on later review`, () => {
    const family = "fam.snd.params";
    const ex = lesson.steps
      .map((s) => s.exercise)
      .find((e) => e && "stimulus" in e && e.stimulus?.src === "generator" && e.stimulus.family === family);
    if (!ex || !("answer" in ex) || ex.answer?.ui !== "choice") throw new Error("Missing sound choices");
    const choices = ex.answer.options.map((o) => o.id);
    expect(choices).toHaveLength(2);
    for (const complete of [false, true]) {
      const categories = openCategories(family, lesson.id, () => complete);
      const heard = new Set<string>();
      for (let series = 0; series < 32; series++) {
        const trial = stimulusTrial(ex, lesson.id, series, NEUTRAL_PROFILE, categories);
        if (!trial) throw new Error("Missing sound trial");
        expect(trial.params.options).toEqual(choices);
        const answer = (trial.expected as { choice: string[] }).choice;
        expect(answer).toHaveLength(1);
        for (const id of answer) heard.add(id);
      }
      expect(heard).toEqual(new Set(choices));
    }
  });
}
