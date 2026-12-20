import type { MeterId } from "@oak/content-kit";
import { firstBarToPractice } from "../lib/practice-bar.ts";
import type { TutorSubject } from "./context.ts";
import { type Contrast, type Topic, topics } from "./ear-examples.ts";

export function meterTopic(meter?: MeterId): Topic | null {
  switch (meter) {
    case "2/4":
      return "U01.L08";
    case "5/8":
      return "R2.58";
    case "9/8":
      return "R2.98";
    case "9/8i":
      return "R2.98i";
    case "12/8":
      return "U13.L06";
    case "3/4":
      return "U07.L09";
    case "6/8":
      return "U13.L04";
    case "5/4":
      return "R2.L01";
    case "7/8":
      return "R2.L02";
  }
  return null;
}

export type PracticeSketch = { meter: MeterId; bpm: number; firstNotes: boolean };

// Keep the exercise playable if a very fast or very slow sketch is open.
// The tempo line and the player's clock must always agree.
export function forSketch(entry: Contrast, sketch?: PracticeSketch): Contrast {
  if (!sketch || sketch.meter !== (entry.meter ?? "4/4")) return entry;
  const bpm = Math.round(sketch.bpm);
  const original = entry.bpm ?? 92;
  return bpm >= 0.7 * original && bpm <= 1.3 * original ? { ...entry, bpm } : entry;
}

// This is a practice detour, never a drill or a grade. Start near the musical problem at hand.
// No submitted code, grading key or stored audio is needed.
export function startingTopic(s: TutorSubject): Topic {
  const exact = topics.find((t) => t === s.lessonId);
  if (exact) return exact;
  const unit = s.lessonId?.split(".")[0];
  const topic = topics.find((t) => t === unit);
  if (s.stepKind === "tap" && (unit === "U01" || !topic)) return "U01";
  if (topic) return topic;
  // Drum, bass and chord studies benefit from isolating that instrument first.
  // In an open score or a longer transcription, keep the same beat grouping.
  if (
    (s.thread.subjectKind === "transcription" && (s.ladderLevel ?? 4) >= 4) ||
    s.thread.subjectKind === "sketch" ||
    s.thread.subjectKind === "track" ||
    s.thread.subjectKind === "capstone"
  ) {
    const matched = meterTopic(s.editor?.meter);
    if (matched) return matched;
  }
  if (s.thread.subjectKind === "transcription")
    switch (s.ladderLevel) {
      case 1:
        return "U01";
      case 2:
        return "U08";
      case 3:
        return "U06";
      case 4:
        return "U04";
      case 5:
        return "U07";
      case 6:
        return "U11";
      case 8:
        return "J1";
      default:
        return "U09";
    }
  if (s.answer) {
    switch (s.answer.kind) {
      case "staff":
      case "sung":
        return "U02";
      case "chords":
      case "voicing":
        return "U05";
      case "numerals":
      case "stages":
        return "U06";
    }
  }
  if (s.sections?.length) return "U09";
  if (s.stepKind === "sing") return "U02";
  if (s.stepKind === "dictate" || s.thread.subjectKind === "sketch" || s.thread.subjectKind === "track")
    return "U07";
  return "U01";
}

export function practiceTarget(s: TutorSubject): string | null {
  const first = firstBarToPractice(s.lastResult ?? null);
  const bar =
    first ??
    (s.answer?.kind === "transcription"
      ? s.answer.diff.find((x) => x.status !== "match" && x.status !== "unchecked")?.bar
      : null);
  if (bar == null) return null;
  const place = bar === 0 ? "the pickup" : `bar ${bar}`;
  if (s.thread.subjectKind === "transcription") {
    if (s.passed) return `You finished the project. For an extra challenge, revisit ${place}.`;
    if (s.lastResult?.status === "pass")
      return `This part passed. Listen again to ${place} before moving on.`;
  } else if (s.lastResult?.status === "pass" || s.passed)
    return `You passed. For an extra challenge, revisit ${place}.`;
  return `Back in your music, start with ${place}.`;
}
