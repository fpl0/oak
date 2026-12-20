// L8 checks a complete arrangement against CF-T's marks. Each section of the form
// map is a phrase for the bass, changes and melody checks. Historical standards must
// have a verified score. Original studies are played directly from their authored score.
import { CF_T_SONG_IDS } from "@oak/api";
import type { Diagnostic, GradeResult, HintRung } from "@oak/content-kit";
import {
  type FormMapAnswer,
  gradeFormMap,
  renderFeedback,
  STANDARD_LADDER_PASS,
  STANDARD_LADDER_STAGES,
  type StandardCodeStage,
  type StandardLadderStage,
} from "@oak/grader";
import type { RepertoireMeta } from "../content/types.ts";
import { coverBars, songVerified } from "./song-ladder.ts";
import { isOakStudy, type LadderScore, OAK_STUDIES } from "./studies.ts";

export const STANDARD_STAGES: readonly StandardLadderStage[] = STANDARD_LADDER_STAGES;
export const CODE_STAGES: readonly StandardCodeStage[] = ["bass", "changes", "melody"];

/** The ids of the standards the pool may hold: CF-T's three, and any repertoire entry listed for L8. */
export function standardIds(repertoire: readonly RepertoireMeta[]): string[] {
  const out: string[] = [...CF_T_SONG_IDS];
  for (const m of repertoire) if (m.ladder === 8 && !out.includes(m.id)) out.push(m.id);
  for (const study of OAK_STUDIES) if (study.ladder === 8) out.push(study.id);
  return out;
}

/** Why a song cannot be cut into an L8 item yet (empty when it can). */
export function standardGaps(song: LadderScore | undefined): string[] {
  if (song === undefined) return ["no answer key yet"];
  const gaps: string[] = [];
  for (const l of ["bass", "chords", "melody"] as const)
    if (!song.answerKey.layers[l]) gaps.push(`no ${l} layer`);
  const { phrases = [], sections = [], bars } = song.answerKey;
  if (phrases.length === 0) gaps.push("no phrases");
  else if (!coverBars(phrases, bars)) gaps.push("the phrases do not cover the tune");
  if (sections.length === 0) gaps.push("no sections (the form map)");
  else if (
    sections.length !== phrases.length ||
    sections.some((s, i) => s.bars[0] !== phrases[i]?.[0] || s.bars[1] !== phrases[i]?.[1])
  )
    gaps.push("the form map and the checks use different sections");
  return gaps;
}

/** Why the learner cannot pick a standard now (`ladder.songs` `lockedReason`), or `null`. */
export function standardLock(song: LadderScore | undefined, allowUnverified: boolean): string | null {
  if (song === undefined || standardGaps(song).length > 0) return "Being checked";
  if (!allowUnverified && !isOakStudy(song) && !songVerified(song)) return "Being checked";
  return null;
}

/** How many sections the code stages are checked by. */
export function sectionCount(song: LadderScore): number {
  return Math.max(1, (song.answerKey.phrases ?? []).length);
}

/** A check's key: `form`, `bass.2`, `changes.1`, `melody.4`. */
export function standardKey(stage: StandardLadderStage, section: number | null): string {
  return stage === "form" || section === null ? stage : `${stage}.${section}`;
}

/** Every check of an item, in the order the stages open. */
export function standardKeys(song: LadderScore): string[] {
  const n = sectionCount(song);
  return [
    "form",
    ...CODE_STAGES.flatMap((st) => Array.from({ length: n }, (_, i) => standardKey(st, i + 1))),
  ];
}

/** The keys a stored version answers: its stage, and its section or (with no section named) every section. */
export function versionKeys(
  song: LadderScore,
  v: { stage?: string | null | undefined; phrase?: number | null | undefined },
): string[] {
  if (v.stage === "form") return ["form"];
  if (v.stage !== "bass" && v.stage !== "changes" && v.stage !== "melody") return [];
  if (v.phrase != null) return [standardKey(v.stage, v.phrase)];
  return Array.from({ length: sectionCount(song) }, (_, i) =>
    standardKey(v.stage as StandardCodeStage, i + 1),
  );
}

/**
 * The form map as a `GradeResult` (the form stage has no code to run): the score is the share of sections right, one
 * diagnostic per wrong section with the bar it is about (`where.bar`), messages from the feedback catalog.
 */
export function formMapResult(
  song: LadderScore,
  answer: FormMapAnswer,
  ctx: { exerciseId: string; attemptNo: number; rung: HintRung },
): GradeResult {
  const r = gradeFormMap(answer, song, STANDARD_LADDER_PASS.form);
  const revealed = ctx.rung >= 4;
  const diagnostics: Diagnostic[] = [];
  const words = (labels: readonly string[]) => labels.join(" ");
  const barsWord = (b: readonly [number, number]) => (b[0] === b[1] ? `bar ${b[0]}` : `bars ${b[0]}–${b[1]}`);
  const firstBars = r.sections[0]?.expected.bars ?? [1, 1];
  const firstHead: [number, number] = [firstBars[0], Math.min(firstBars[1], firstBars[0] + 1)];
  for (const row of r.sections) {
    if (!row.startOk)
      diagnostics.push({
        id: "form.map-start" as Diagnostic["id"],
        severity: "error",
        dim: "order",
        where: { bar: row.expected.bar, slot: row.index + 1 },
        params: { bar: row.expected.bar },
      });
    else if (!row.labelOk)
      diagnostics.push({
        id: "form.section" as Diagnostic["id"],
        severity: "error",
        dim: "order",
        where: { bar: row.expected.bar, slot: row.index + 1 },
        params: revealed
          ? { exp: words(r.expected.split("")), got: words(r.got.split("")) }
          : { got: words(r.got.split("")) },
      });
  }
  for (const bar of r.extra)
    diagnostics.push({
      id: "form.map-extra" as Diagnostic["id"],
      severity: "error",
      dim: "order",
      where: { bar },
      params: { bar },
    });
  const messages = diagnostics.slice(0, 3).map((d) => {
    let text: string;
    if (revealed) {
      try {
        text = renderFeedback(d);
      } catch {
        text =
          d.id === "form.map-extra"
            ? `No section starts at bar ${d.params.bar}.`
            : d.id === "form.map-start"
              ? `A section starts at bar ${d.params.bar}.`
              : "A section here has another label.";
      }
    } else if (d.id === "form.map-extra") {
      text = `No new section starts at bar ${d.params.bar}.`;
    } else if (d.id === "form.map-start") {
      const bar = Number(d.params.bar);
      text = `A new section starts around ${barsWord([Math.max(1, bar - 2), bar + 1])}: listen for where the tune turns and cut there.`;
    } else {
      const slot = d.where?.slot ?? 1;
      const row = r.sections[slot - 1];
      const here = row?.expected.bars ?? [d.where?.bar ?? 1, d.where?.bar ?? 1];
      const head: [number, number] = [here[0], Math.min(here[1], here[0] + 1)];
      text =
        slot === 1
          ? "Section 1 starts in the right place. Every later section is named against it."
          : `Section ${slot} starts in the right place. Compare ${barsWord(head)} with earlier sections (starting at ${barsWord(firstHead)}) to check whether its label repeats or changes.`;
    }
    return { id: d.id, text, ...(d.where === undefined ? {} : { where: d.where }) };
  });
  return {
    exerciseId: ctx.exerciseId,
    exerciseVersion: 1,
    attemptNo: ctx.attemptNo,
    firstAttempt: ctx.attemptNo === 1,
    mode: "capstone",
    status: r.passed ? "pass" : "fail",
    score: r.score,
    adjustedScore: revealed ? 0 : r.score,
    dims: { order: { score: r.score, weight: 1, n: r.sections.length } },
    constraints: [],
    diagnostics,
    messages,
    assist: { rung: ctx.rung, tutorHints: 0, extraReplays: 0, revealed },
  };
}
