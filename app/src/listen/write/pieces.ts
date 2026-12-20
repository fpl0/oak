import { insideWriting } from "../inside-chords.ts";
import { moreWriting } from "../meter-pieces.ts";
import { meterWriting } from "../meter-studies.ts";
import { advanced } from "./advanced.ts";
import { early } from "./early.ts";
import { late } from "./late.ts";
import type { WritingStudy } from "./types.ts";

// A fresh take each time the learner needs the full answer. Each line plays over the unit's own band.
export const writingStudies = new Map<string, WritingStudy>(
  [...early, ...late, ...advanced, ...meterWriting, ...moreWriting, ...insideWriting].map((study) => [
    study.unit,
    study,
  ]),
);
