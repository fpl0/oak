// Only authoritative ladder submissions carry a check target and a grade together.
// A saved draft, a manually finished project or a different run cannot release the score.
import { STANDARD_LADDER_PASS, songLadderPassed, standardLadderPassed } from "@oak/grader";
import type { TranscriptionVersionRow } from "../db/repos/library.ts";
import { checkKeyOf, checkOf, type SongLevel, songChecks } from "./song-ladder.ts";
import { standardKeys, versionKeys } from "./standard-ladder.ts";
import { type LadderScore, type OakStudy, studyInfo, studyScore } from "./studies.ts";

export function songProgress(
  song: LadderScore,
  level: SongLevel,
  versions: readonly TranscriptionVersionRow[],
) {
  const passed = new Set<string>();
  const cleared = new Set<string>();
  const required = songChecks(song, level).length;
  let completedAt: string | null = null;
  for (const v of versions) {
    if (v.result === null) continue;
    const c = checkOf(song, level, {
      ...(v.stage == null ? {} : { stage: v.stage }),
      ...(v.phrase == null ? {} : { phrase: v.phrase }),
    });
    if (c === null) continue;
    const key = checkKeyOf(c);
    if (cleared.has(key)) continue;
    if (v.result.assist.revealed || v.result.assist.rung >= 4) cleared.add(key);
    else if (songLadderPassed(c, v.result)) {
      passed.add(key);
      cleared.add(key);
      if (passed.size === required) completedAt = v.createdAt;
    }
  }
  return { passed, cleared, completedAt };
}
export function standardChecks(song: LadderScore, versions: readonly TranscriptionVersionRow[]) {
  const passed = new Set<string>();
  const cleared = new Set<string>();
  for (const v of versions) {
    if (v.result === null) continue;
    const keys = versionKeys(song, v);
    const revealed = v.result.assist.revealed || v.result.assist.rung >= 4;
    const ok =
      v.stage === "form"
        ? v.result.status === "pass" && v.result.score >= STANDARD_LADDER_PASS.form - 1e-9 && !revealed
        : (v.stage === "bass" || v.stage === "changes" || v.stage === "melody") &&
          !revealed &&
          standardLadderPassed(v.stage, { ...v.result, score: v.result.score + 1e-9 });
    for (const k of keys) {
      if (ok && !cleared.has(k)) passed.add(k);
      if (ok || revealed) cleared.add(k);
    }
  }
  return { passed, cleared };
}

export function studyDetail(
  score: OakStudy,
  versions: readonly TranscriptionVersionRow[],
  storedCode?: string | null,
) {
  const keys = score.ladder === 8 ? standardKeys(score) : songChecks(score, score.ladder).map(checkKeyOf);
  const { passed, cleared } =
    score.ladder === 8 ? standardChecks(score, versions) : songProgress(score, score.ladder, versions);
  return {
    ...studyInfo(score),
    passed: keys.filter((k) => passed.has(k)),
    shown: keys.filter((k) => cleared.has(k) && !passed.has(k)),
    phrases: score.ladder === 8 && !cleared.has("form") ? [] : (score.answerKey.phrases ?? []),
    ...(keys.every((k) => cleared.has(k)) ? { source: studyScore(score, storedCode) } : {}),
  };
}
