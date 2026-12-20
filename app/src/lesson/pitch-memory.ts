import { notesPlan } from "../drills/plans.ts";
export const moves = ["Lower", "Same", "Higher"] as const;
export type Move = (typeof moves)[number];
// A replay is always identical. "Another comparison" keeps the same
// reference from the lesson and changes the second note.
export function nextComparison(previous: Move | null, random = Math.random()): Move {
  const available = moves.filter((m) => m !== previous);
  return available[Math.floor(random * available.length)] ?? available[0] ?? "Same";
}

export function memoryPair(midi: number, move: Move) {
  const plan = notesPlan([midi, midi + (moves.indexOf(move) - 1) * 2], 0.85);
  // A full second of silence in which to hold the pitch before hearing the comparison.
  const second = plan.events[1];
  if (second) second.at += 1;
  plan.durationSec += 1;
  return plan;
}
