// A project can be an older performance of a tune currently being learnt again. Its
// staff, source and marks belong to these checks only, never the pool's active run.
import type { LadderSong, TranscriptionDetail } from "@oak/api";
import { tempoLine } from "@oak/theory";
import type { SongGiven, StageMarks } from "./song.ts";
import { EMPTY_STANDARD_MARKS, formMapOfPhrases, markSection, type StandardMarks } from "./standard.ts";

export type Study = NonNullable<TranscriptionDetail["study"]>;

/** Optional silent bars, with no supplied notes or rhythm. A named line
 * and a cell per bar make A/B and the next phrase work immediately. */
export function studyFrame(level: 5 | 6, given: SongGiven) {
  const cells = Array.from({ length: given.bars }, () => "~").join(" ");
  const line = (name: string, sound: string) => `${name}: note("<${cells}>").s("${sound}")`;
  return [
    tempoLine(Math.round(given.bpm), given.meter),
    "",
    ...(level === 6 ? [line("bass", "ebass"), line("chords", "piano")] : []),
    line("melody", "piano"),
  ].join("\n");
}

/** A learner who wrote the bass alone from blank can still choose the chart.
 * Always append to the existing code. Never reconstruct their bass or overwrite a part. */
export function addStudyChart(code: string, bars: number) {
  if (!code.trim() || /\b(?:chords?|comp)\s*[:(]/i.test(code)) return null;
  const cells = Array.from({ length: bars }, () => "~").join(" ");
  return `${code}\nchords: note("<${cells}>").s("piano")`;
}

/** After a guided run the server may offer the same song again. Let the
 * learner hear the other study first, naming repeats and resumes honestly. */
export function companionStudy(
  pool: readonly LadderSong[] | undefined,
  project: Pick<TranscriptionDetail, "study" | "songId" | "ladderLevel" | "gymId">,
) {
  if (!project.study || project.gymId) return undefined;
  const choices = pool?.filter(
    (row) =>
      row.study &&
      row.level === project.ladderLevel &&
      row.songId !== project.songId &&
      row.status !== "locked",
  );
  const other =
    choices?.find((row) => row.status === "open" && !row.started) ??
    choices?.find((row) => row.status === "open") ??
    choices?.[0];
  if (!other) return undefined;
  const action = other.status === "done" ? "Practise" : other.started ? "Continue" : "Try";
  return { songId: other.songId, label: `${action} ${other.title}` };
}

function mark(study: Study, key: string) {
  return study.passed.includes(key) ? "passed" : study.shown.includes(key) ? "revealed" : undefined;
}

export interface SongMarks {
  passed: number[];
  revealed: number[];
  stages: StageMarks;
  lines: number[];
  linesRevealed: number[];
}

export function songStudyMarks(study: Study): SongMarks {
  const part = (keys: string[], prefix: string) =>
    study.phrases.map((_, i) => i + 1).filter((n) => keys.includes(prefix + n));
  const stages: StageMarks = {};
  for (const name of ["bass", "changes"] as const) {
    const how = mark(study, name);
    if (how) stages[name] = how;
  }
  const lines = part(study.passed, "melody.");
  const linesRevealed = part(study.shown, "melody.");
  if (study.phrases.length && lines.length + linesRevealed.length === study.phrases.length)
    stages.melody = linesRevealed.length ? "revealed" : "passed";
  return { passed: part(study.passed, "p"), revealed: part(study.shown, "p"), lines, linesRevealed, stages };
}

export function standardStudyMarks(study: Study, bars: number, letters: string | null): StandardMarks {
  const form = mark(study, "form");
  if (!form) return EMPTY_STANDARD_MARKS;
  let marks: StandardMarks = {
    ...EMPTY_STANDARD_MARKS,
    stages: { form },
    form: formMapOfPhrases(study.phrases, bars, letters),
  };
  for (const stage of ["bass", "changes", "melody"] as const) {
    for (let n = 1; n <= study.phrases.length; n++) {
      const how = mark(study, `${stage}.${n}`);
      if (how) marks = markSection(marks, stage, n, how, study.phrases.length);
    }
  }
  return marks;
}

export type ScoreLayer = "melody" | "bass" | "chords";
interface Comparison {
  key: string;
  label: string;
  layer: ScoreLayer;
  span: [number, number];
  shown: boolean;
}

/** Selectable music, strictly restricted to the layers and bars already checked.
 * A cleared form map gives the section labels, never permission to see notes. */
export function studyComparisons(study: Study): Comparison[] {
  const out: Comparison[] = [];
  const last = study.phrases.at(-1)?.[1];
  if (!last) return out;
  function add(key: string, layer: ScoreLayer, span: [number, number]) {
    const earned = mark(study, key);
    if (!earned) return;
    const name = layer === "melody" ? "Melody" : layer === "bass" ? "Bass" : "Chords";
    out.push({
      key,
      layer,
      span,
      shown: earned === "revealed",
      label: `${name} · bars ${span[0]}–${span[1]} · ${earned === "passed" ? "passed" : "shown"}`,
    });
  }
  add("bass", "bass", [1, last]);
  add("changes", "chords", [1, last]);
  for (const stage of ["bass", "changes", "melody"] as const) {
    study.phrases.forEach((span, i) => {
      if (stage === "melody") add(`p${i + 1}`, "melody", span);
      add(`${stage}.${i + 1}`, stage === "changes" ? "chords" : stage, span);
    });
  }
  return out;
}
