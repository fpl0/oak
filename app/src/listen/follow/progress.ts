import { type Part, tune } from "./music.ts";
import type { Book, Round } from "./takes.ts";

// A transposed line can have all the right intervals without sharing a
// single pitch with the original. A repeated note has a direction of zero.
export function compareMelody(source: readonly number[], answer: readonly number[]) {
  const jump = (notes: readonly number[], i: number) => Number(notes[i + 1]) - Number(notes[i]);
  let directions = 0,
    intervals = 0;
  for (const i of [0, 1]) {
    const wanted = jump(source, i),
      heard = jump(answer, i);
    if (Math.sign(wanted) === Math.sign(heard)) directions++;
    if (wanted === heard) intervals++;
  }
  return {
    directions,
    intervals,
    names: source.filter((n, i) => (n - Number(answer[i])) % 12 === 0).length,
    exact: source.filter((n, i) => n === answer[i]).length,
  };
}

export function jumpSummary(source: readonly number[], guess: readonly number[]) {
  const r = compareMelody(source, guess);
  if (r.intervals === 2) return "Both jumps have the right direction and size.";
  if (r.directions === 2 && !r.intervals) return "Both moves go the right way. Listen for how far they go.";
  if (r.directions === 2) return "Both moves go the right way. One jump has the right size.";
  if (!r.directions) return "Trace each move. Which way does the line go?";
  return r.intervals
    ? "One jump matches. Compare which way the other one goes."
    : "One move goes the right way. Trace both before checking the size.";
}

function takeEvidence(r: Round, part: Part) {
  const take = r[part];
  if (!take.first) return [];
  const target = tune(r.index, r.score ?? 1)[part];
  return [
    {
      index: r.index,
      part,
      started: r.first === part,
      tuned: take.reference !== null,
      first: compareMelody(target, take.first.pitches),
      revised: take.revision ? compareMelody(target, take.revision.pitches) : null,
      timed: !!take.revision?.atCheck,
      listening: take.revision?.atCheck?.listening ?? !!take.aids?.length,
      revealed: take.revision?.atCheck?.shown ?? take.help,
    },
  ];
}

type Attempt = ReturnType<typeof takeEvidence>[number];
function total(attempts: Attempt[]) {
  const sum = (count: (a: Attempt) => number) => attempts.reduce((n, a) => n + count(a), 0);
  const pairs = attempts.length * 2;
  const notes = attempts.length * 3;
  return {
    attempts: attempts.length,
    pairs,
    notes,
    tuned: sum((a) => Number(a.tuned)),
    directions: sum((a) => a.first.directions),
    intervals: sum((a) => a.first.intervals),
    names: sum((a) => a.first.names),
    exact: sum((a) => a.first.exact),
    shape: sum((a) => Number(a.first.intervals === 2)),
    placed: sum((a) => Number(a.first.exact === 3)),
  };
}

export function nextPractice(first: ReturnType<typeof total>) {
  if (first.directions < first.pairs)
    return "Trace each move with a finger. Does it rise, fall or stay on the same note?";
  if (first.intervals < first.pairs)
    return "You heard the direction. Play the first two notes on the piano. Try a narrower jump, then a wider one.";
  if (first.names === first.notes && first.exact < first.names)
    return "You heard the note names. Try the melody an octave higher or lower and compare it with the original.";
  if (first.exact < first.notes)
    return "You kept the jumps. Tune the first note against a reference, then move the whole shape.";
  return "Try a fresh melody. Can you write the band line first, then answer it with a different ending?";
}

/** Restrict feedback to complete pairs, as in the exercise. Neither
 * selecting the other tab nor revising a guess changes the baseline. */
export function melodyProgress(book: Book) {
  const rounds = book.rounds.filter((r) => r.solo.first && r.mix.first);
  const latest = rounds[0];
  if (!latest) return null;
  const solo = rounds.flatMap((r) => takeEvidence(r, "solo"));
  const mix = rounds.flatMap((r) => takeEvidence(r, "mix"));
  const all = [...solo, ...mix];
  const changed = all.filter((a) => a.revised);
  return {
    round: latest.index + 1,
    last: nextPractice(total([...takeEvidence(latest, "solo"), ...takeEvidence(latest, "mix")])),
    solo: total(solo),
    mix: total(mix),
    bandFirst: mix.filter((a) => a.started).length,
    tuned: total(all.filter((a) => a.tuned)),
    untuned: total(all.filter((a) => !a.tuned)),
    revisions: changed.length
      ? {
          before: total(changed),
          after: changed.reduce((count, row) => count + (row.revised?.exact ?? 0), 0),
          untimed: changed.filter((a) => !a.timed).length,
          listening: changed.filter((a) => a.listening).length,
          shown: changed.filter((a) => a.revealed).length,
        }
      : null,
  };
}
