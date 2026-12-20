import type { TranscriptionDetail, TranscriptionVersion } from "@oak/api";
import { playableReading, readingVersion } from "../readings.ts";
import type { Voice } from "./catalog.ts";
import type { ReadingGrid } from "./grouping.ts";

export function changedReading(code: string, take: ReadingGrid, oldCode: string, old: ReadingGrid) {
  return (
    !!oldCode.trim() &&
    (oldCode !== code ||
      old.meter !== take.meter ||
      (old.bpm !== undefined && old.bpm !== take.bpm) ||
      (old.downbeatS !== undefined && old.downbeatS !== take.downbeatS) ||
      old.key?.tonic !== take.key?.tonic ||
      old.key?.mode !== take.key?.mode)
  );
}

export type Take = {
  id: string;
  kind: "part" | "original" | "saved";
  label: string;
  version: TranscriptionVersion;
  basis: ReadingGrid;
};

/** Keep the first evidence for each part. Later versions only store the
 * Strudel text, so play them against the active count and key and say so. */
export function comparisonTakes(project: TranscriptionDetail, voice: Voice) {
  const first = project.settings?.firstCheck;
  const part = first?.parts?.[voice];
  const checked = readingVersion(project, part?.version ?? null);
  const original = readingVersion(project, first?.afterVersion ?? null);
  const choices: Take[] = [];
  if (
    checked &&
    part &&
    (!original ||
      !first ||
      checked.version !== original.version ||
      first.countGrouping?.join("+") !== part.countGrouping?.join("+") ||
      changedReading(checked.code, first, checked.code, part))
  ) {
    choices.push({
      id: "part",
      kind: "part",
      label: `First saved ${voice} check`,
      version: checked,
      basis: part,
    });
  }
  if (original && first) {
    choices.push({
      id: "original",
      kind: "original",
      label: "Before self-check",
      version: original,
      basis: first,
    });
  }
  for (const version of [...project.versions].reverse()) {
    if (
      version === original ||
      version === checked ||
      !playableReading(project, version) ||
      !version.code.trim()
    )
      continue;
    choices.push({
      id: `saved-${version.version}`,
      kind: "saved",
      label: "Saved take",
      version,
      basis: project,
    });
  }
  return choices;
}
