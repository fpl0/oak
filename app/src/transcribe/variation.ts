import type { SketchCreate, TranscriptionDetail } from "@oak/api";
import { nearest, type PickupSpec } from "@oak/content-kit";
import { meterTool } from "@oak/grader";
import { tempoOfCode } from "@oak/theory";
import { type FormMap, sectionsOf } from "./form-map.ts";
import type { SongGiven } from "./song.ts";
import { sectionConst, splitSection } from "./standard.ts";

export function songLead(given: SongGiven | null, pickup?: PickupSpec | null): PickupSpec | null {
  if (!given?.pickupBeats) return null;
  return pickup ?? { units: nearest(given.pickupBeats, 96) };
}

function task(level: number | null): [string, string] {
  switch (level) {
    case 1:
      return [
        "Tap the kick and snare along with your copy. Keep the snare steady.",
        "Move one kick or add a rest before the loop comes back. Tap the new groove without the track.",
      ];
    case 2:
      return [
        "Sing the bass line on one syllable. Find the note that leads back to the start.",
        "Keep the rhythm and approach the first note from the other direction.",
      ];
    case 3:
      return [
        "Sing each root over your chords. Pick the change that pulls you home.",
        "Keep those changes and write a short tune. Land on a chord tone at each change.",
      ];
    case 4:
      return [
        "Sing the rhythm of the opening notes, then sing a different ending.",
        "Keep the opening. Write the new ending in Strudel and listen for a stronger or weaker sense of home.",
      ];
    case 5:
      return [
        "Sing the opening phrase. Before you hear the answer, sing a different reply.",
        "Keep the opening phrase and rewrite the reply. Try its rhythm on new notes, then change the last note to land on home.",
      ];
    case 6:
      return [
        "Tap the bass pulse and sing the first line over it. Listen for space before the next line.",
        "Leave the chords and bass in place. Turn the first line into a call and write a shorter answer.",
      ];
    case 8:
      return [
        "Hum the first section and listen for its return. Choose a part to vary when it comes back.",
        "Keep the first statement. Change the texture of the return with a different rhythm or a rest in one part.",
      ];
    default:
      return [
        "Pick two bars you wrote down. Play them, then sing or tap the part that makes them recognisable.",
        "Hold on to one detail and change another. Try a new rhythm on the same notes, or a new sound on the same beat.",
      ];
  }
}

/** Optional independent returns for a finished arrangement. The checked
 * transcription and its form stay together. Only Studio gets the new parts. */
export function variationReturns(code: string, map: FormMap | null) {
  if (!map) return [];
  const first = new Set<string>();
  return sectionsOf(map).flatMap((section) => {
    if (!first.has(section.label)) {
      first.add(section.label);
      return [];
    }
    const split = splitSection(code, map, section.index);
    if (split.map === map) return [];
    const label = split.map.labels[section.index] ?? "";
    const name = sectionConst("melody", label, section.index);
    const span = `bars ${section.from}–${section.to}`;
    return [
      {
        index: section.index,
        label: `${section.label} · ${span}`,
        code: split.code,
        hint: `In ${name} (${span}), replace one note with a rest. Sing an answer into the space. The first ${section.label} stays as you wrote it.`,
      },
    ];
  });
}

export function varyReturn(
  variation: NonNullable<ReturnType<typeof variationOf>>,
  choice: ReturnType<typeof variationReturns>[number],
) {
  const title = variation.body.note?.split("\n")[0] ?? variation.body.title;
  return {
    ...variation,
    hint: choice.hint,
    body: { ...variation.body, code: choice.code, note: `${title}\n${choice.hint}` },
  };
}

/** Carry only the learner's saved code into Studio. The stimulus, original
 * score, listening rate and any private recording stay in Transcribe. */
export function variationOf(project: TranscriptionDetail, given: SongGiven | null) {
  const saved = project.versions.at(-1);
  if (!saved || saved.reviewBeforeRun || !saved.code.trim()) return null;
  if (project.player === "pattern" && project.status !== "done") return null;
  if (project.study && !project.study.source) return null;
  const [cue, suggestion] = task(project.ladderLevel);
  const reply = project.study?.phrases[1];
  const hint =
    reply && (project.ladderLevel === 5 || project.ladderLevel === 6)
      ? `For bars ${reply[0]}–${reply[1]}, sing your own reply first. ${suggestion}`
      : suggestion;
  const title = given?.title ?? project.title;
  const meter = given?.meter ?? project.meter ?? "4/4";
  const pickup = songLead(given, project.given?.pickup);
  const bars = project.stimulus?.bars ?? (given ? given.bars + Number(!!pickup) : null);
  const source = `${title} · transcription v${saved.version}${project.study?.shown.length ? " · guided" : ""}`;
  const body: SketchCreate = {
    title: `${title.slice(0, 81).trim()} · Variation`,
    code: saved.code,
    originKind: "transcription",
    originId: project.id,
    sessionId: null,
    bpm: tempoOfCode(saved.code, meter) ?? given?.bpm ?? project.bpm,
    meter,
    key: given?.key ?? project.key,
    note: `${source}\n${hint}`,
    analysis: null,
    band: null,
    // The given meter travels with this sketch, never as a profile unlock.
    flags: { lockedTools: [], previewTools: project.player === "pattern" && meter ? [meterTool(meter)] : [] },
    tutorAssisted: false,
    ranOk: false,
  };
  return { body, bars, pickup, cue, hint, about: `Write a variation on ${source}.`, version: saved.version };
}
