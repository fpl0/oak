import type { MeterId, NEvent } from "@oak/content-kit";
import { R } from "@oak/content-kit";
import { METERS } from "@oak/theory";
import { eventPitch, sameNote, soundingEvents } from "../../listen/write/compare.ts";
import type { Voice } from "./catalog.ts";

interface Attack {
  time: number;
  notes: NEvent[];
}
function groups(events: readonly NEvent[]) {
  const groups: Attack[] = [];
  for (const note of soundingEvents(events)) {
    const time = R.toNum(note.onset);
    const last = groups.at(-1);
    if (last && time === last.time) last.notes.push(note);
    else groups.push({ time, notes: [note] });
  }
  return groups;
}

/** One-to-one matches. A single pitch may not get credit for all the voices
 * of a chord, even when two of those voices double the same note name. */
function pairs(
  source: NEvent[],
  draft: NEvent[],
  matches: (a: NEvent, b: NEvent) => boolean,
  onMatch?: (i: number) => void,
) {
  const left = draft.slice();
  let count = 0;
  for (const [j, a] of source.entries()) {
    const i = left.findIndex((b) => matches(a, b));
    if (i !== -1) {
      count++;
      onMatch?.(j);
      left.splice(i, 1);
    }
  }
  return count;
}

function pitchClass(a: NEvent, b: NEvent) {
  const x = eventPitch(a),
    y = eventPitch(b);
  if (x === null || y === null) return false;
  const gap = x - y;
  return Math.abs(gap - 12 * Math.round(gap / 12)) < 0.25;
}

function single(group: Attack | undefined) {
  const first = group?.notes[0];
  return first && group?.notes.length === 1 ? eventPitch(first) : null;
}

function direction(a: number, b: number) {
  return Math.abs(b - a) < 0.25 ? 0 : Math.sign(b - a);
}

/** For self-reflection, never a mark. Timing is in written bars and uses
 * the same tolerance as the first-difference check. A missing attack breaks
 * both adjacent intervals. Don't connect notes across a hole in the draft. */
export function partProgress(
  source: readonly NEvent[],
  mine: readonly NEvent[],
  meter: MeterId,
  voice: Voice,
) {
  const tolerance = 1 / (24 * METERS[meter].unitsPerBar);
  const target = groups(source),
    draft = groups(mine);
  const used = new Set<number>();
  const slots = target.map((group) => {
    const i = draft.findIndex((guess, j) => !used.has(j) && Math.abs(guess.time - group.time) <= tolerance);
    if (i >= 0) used.add(i);
    return i;
  });
  const rhythm = voice === "drums";
  const line = !rhythm && voice !== "chords";
  let names = 0,
    exact = 0,
    holds = 0,
    count = 0,
    surplus = 0,
    directions = 0,
    moves = 0;
  const shifts: number[] = [];
  const differentBars = new Set<number>();
  // The key belongs to the recording, never to the learner's event IDs.
  // Duplicated pitches in the same chord still have distinct slots.
  const found = new Map<number, number>();
  const startsFound = new Map<number, number>();
  const lengthsFound = new Map<number, number>();
  for (const [i, group] of target.entries()) {
    const pos = slots[i] ?? -1,
      answer = draft[pos];
    const notes = answer?.notes ?? [];
    const barNumber = Math.floor(group.time) + 1;
    if (answer) startsFound.set(i, barNumber);
    count += group.notes.length;
    surplus += Math.max(0, notes.length - group.notes.length);
    const matched = pairs(group.notes, notes, sameNote, (j) =>
      found.set(count - group.notes.length + j, Math.floor(group.time) + 1),
    );
    exact += matched;
    if (answer && matched < group.notes.length) differentBars.add(Math.floor(group.time));
    if (rhythm) continue;
    names += pairs(group.notes, notes, pitchClass);
    holds += pairs(
      group.notes,
      notes,
      (a, b) => Math.abs(R.toNum(a.clipDur ?? a.dur) - R.toNum(b.clipDur ?? b.dur)) <= tolerance,
      (j) => lengthsFound.set(count - group.notes.length + j, barNumber),
    );
    if (!line) continue;
    const a = single(group),
      b = single(answer);
    if (a === null) continue;
    if (b !== null) shifts.push(b - a);
    const prevA = single(target[i - 1]);
    if (prevA === null) continue;
    moves++;
    const prevB = single(draft[pos - 1]);
    if (
      b !== null &&
      prevB !== null &&
      slots[i - 1] === pos - 1 &&
      direction(prevA, a) === direction(prevB, b)
    )
      directions++;
  }
  const attacks = used.size,
    extra = draft.length - attacks;
  const shift = shifts[0];
  const displaced =
    shift !== undefined &&
    shifts.length >= 3 &&
    Math.abs(shift) >= 0.25 &&
    shifts.every((d) => Math.abs(d - shift) < 0.25);
  return {
    attacks,
    total: target.length,
    extra,
    count,
    names,
    exact,
    holds,
    surplus,
    directions,
    differentBars: differentBars.size,
    found,
    startsFound,
    lengthsFound,
    moves,
    displaced,
  };
}

export type PartProgress = ReturnType<typeof partProgress>;

/** Compare the actual matched events on two readings of the same score.
 * Equal totals can hide one repaired note and another that slipped. */
export function changedMatches(
  before: PartProgress,
  now: PartProgress,
  field: "found" | "startsFound" | "lengthsFound" = "found",
) {
  function difference(a: PartProgress, b: PartProgress) {
    return [...a[field]].filter(([i]) => !b[field].has(i)).map(([, bar]) => bar);
  }
  return { recovered: difference(now, before), lost: difference(before, now) };
}

/** A long, isolated listen helps when the learner has found the rhythm but
 * lost the voice across the phrase. Keep local fixes short. */
export function suggestWholeLine(p: PartProgress) {
  return p.differentBars >= 3 && p.attacks >= p.total * 0.75 && p.extra <= p.total / 4;
}

export function nextListen(p: PartProgress, voice: Voice) {
  if (p.attacks < p.total || p.extra)
    return "Tap the entrances on one sound. Use Starts only to listen for a gap or an extra tap.";
  if (p.surplus) return "The attacks line up. Listen for extra voices sounding at the same time.";
  if (voice === "drums")
    return p.exact === p.count
      ? "Keep the timing. Which hits would you play more softly?"
      : "The pulse fits. Try each kind of hit on its own and compare their sounds.";
  if (p.names === p.count && p.exact < p.count)
    return "The note names line up. Try hearing the same note an octave apart. Which fits the recording?";
  if (p.displaced)
    return "You kept the intervals. In Match the recording’s key, move the draft as a whole and listen to both.";
  if (p.exact < p.count)
    return voice === "chords"
      ? "Try the lowest voice alone, then bring back the notes above it one at a time."
      : p.directions === p.moves && p.moves > 0
        ? "The direction is right. Try Jumps to compare how far each note moves."
        : "Try Jumps. Hum or imagine each rise, fall or repeated note before naming it.";
  if (p.holds < p.count)
    return "Follow the tail of each note. Tap where it ends, even if the next sound starts later.";
  if (voice === "melody" || voice === "bass")
    return `Try an unfamiliar recording. From the full mix, write the first two ${voice} notes in Strudel. Save before checking.`;
  return "Now listen in the mix. Can you follow this part when another instrument comes in?";
}
