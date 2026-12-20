import type { NEvent } from "@oak/content-kit";
import { displayToneName } from "../display-tone.ts";
import { advancedAnswer } from "./advanced-answer.ts";
import {
  classes,
  inBar,
  length,
  pc,
  pitch,
  places,
  sameBeat,
  sameLine,
  sameTimes,
  starts,
  time,
} from "./answer-notes.ts";
import { type Difference, sameNote, soundingEvents, where } from "./compare.ts";
import { meterAnswer } from "./meter-answer.ts";
import type { WritingBand } from "./phrase.ts";

// The suggested experiment is optional. Describe only what the learner's
// two sounding parts establish. There is no model reply or success flag.
export function listenToAnswer(
  band: WritingBand,
  unit: string,
  line: readonly NEvent[],
  reply: readonly NEvent[],
  bars: number,
  diff: Difference,
): string | undefined {
  const a = soundingEvents(line),
    b = soundingEvents(reply);
  if (!a.length || !b.length || bars !== band.bars) return;
  const one = inBar(a, 0),
    first = inBar(b, 0),
    two = inBar(a, 1),
    second = inBar(b, 1);
  const name = (n: NEvent) => displayToneName(Math.round(pitch(n)), band.key);
  const at = (n: NEvent) => where(time(n), band.meter);
  const sameStart = sameLine(one, first);
  const rhythm = starts(a, b);
  const precise = (n: NEvent | undefined, want: number) => Math.abs(pitch(n) - want) < 0.25;
  switch (unit) {
    case "U01": {
      const shifts = [0, 1].map((bar) => {
        const old = inBar(a, bar),
          next = inBar(b, bar);
        const left = old.filter((n) => !next.some((m) => sameBeat(n, m)));
        const right = next.filter((n) => !old.some((m) => sameBeat(n, m)));
        return (
          left.length === 1 &&
          right.length === 1 &&
          next.length === old.length &&
          next.every((n) => old[0] && sameNote(n, old[0]))
        );
      });
      if (shifts.every(Boolean) && sameTimes(places(first), places(second)))
        return "One tick moved in each repeat. Can you keep tapping the old beat through the new gap?";
      if (shifts.some(Boolean))
        return "One tick moved in part of your answer. How does the second bar answer the first?";
      return b.length !== a.length
        ? `The call has ${a.length} hits and the reply has ${b.length}. Try moving a hit while keeping the count.`
        : undefined;
    }
    case "U02": {
      if (!rhythm)
        return "The attacks moved too. What happens if you keep the original beats and change just one pitch?";
      const top = a.reduce((best, n) => (pitch(n) > pitch(best) ? n : best));
      const i = a.indexOf(top),
        mate = b[i];
      if (!mate || !Number.isFinite(pitch(mate))) return;
      const moved = b.filter((n, i) => a[i] && !sameNote(n, a[i])).length;
      if (precise(mate, pitch(top) - 12) && moved === 1)
        return `The rhythm stayed in place. ${name(top)} fell an octave to ${name(mate)}. Can you still pick it out over the bass?`;
      if (sameNote(top, mate))
        return `The highest note of the call stayed on ${name(top)}. Try changing just its octave number.`;
      return `At the call’s high point, ${name(top)} became ${name(mate)}. Compare it with the same letter an octave lower than the original.`;
    }
    case "U03": {
      const steps: Record<number, number> = { 0: 2, 2: 2, 4: 2, 6: 1, 7: 2, 9: 2, 11: 1 };
      const rise = two.filter((n, i) => precise(second[i], pitch(n) + Number(steps[pc(n)]))).length;
      if (starts(two, second) && rise === two.length)
        return "Every note in bar two rose one step in G major. Listen for the short step from B to C.";
      if (!starts(two, second))
        return "The second bar has a new rhythm. Try keeping the starts in place to hear just the change in pitch.";
      return `In bar two, ${rise} of ${two.length} notes rose one step in G major. Try the next note of the scale for each strike.`;
    }
    case "U04":
      if (!starts(two, second))
        return "The starts in bar two changed. Try moving the notes while keeping their places on the beat.";
      if (
        two.every((n, i) => {
          const echo = second.at(-1 - i);
          return echo && sameNote(n, echo);
        })
      )
        return "You played the second bar’s three pitches backwards on the same beats. Trace the jump back into bar one.";
      return "The beats of bar two stayed in place. Can you trade its first and last pitches while keeping the middle one?";
    case "U05": {
      const triad = (bar: NEvent[], third: number) => [2, third, 9].every((n) => classes(bar).has(n));
      if (triad(first, 5) && triad(second, 6))
        return "You have D, F and A in bar one and D, F♯ and A in bar two. Which voice is easiest to follow?";
      return "Listen for D and A in both bars. Can you keep them steady as F rises to F♯?";
    }
    case "U06": {
      const original = classes(inBar(a, 3)),
        last = classes(inBar(b, 3));
      if (!last.has(7))
        return "The band holds G in bar four. Try adding G to your chord and listen for it in both parts.";
      if (last.size === original.size && [...last].every((n) => original.has(n)))
        return "Bar four still uses the same note names. Try a new chord around G.";
      return "You kept G and changed the notes around it in bar four. Does that G feel settled against the new chord?";
    }
    case "U07": {
      if (!sameStart)
        return "The question in bar one changed too. What happens if that first bar stays exactly as you heard it?";
      const last = second.at(-1);
      if (!last || !Number.isFinite(pitch(last))) return;
      const back = (notes: NEvent[]) => places(notes).filter((x) => x >= 0.5);
      if (pc(last) !== 2)
        return `Bar one stayed in place. Your answer lands on ${name(last)}. Try D against the G in the bass.`;
      if (sameTimes(back(two), back(second)))
        return "Your answer lands on D. Try moving one strike during beats three and four.";
      return `You kept the question. Your new ending lands on ${name(last)} at ${at(last).split(" · ")[1]}. How much space does that leave?`;
    }
    case "U08": {
      const leads = Array.from({ length: bars }, (_, i) => {
        const approach = inBar(b, i).at(-1),
          next = inBar(b, (i + 1) % bars)[0];
        return (
          approach &&
          next &&
          Math.abs(time(approach) - i - 0.75) <= 1 / 96 &&
          Math.abs(time(next) % 1) <= 1 / 96 &&
          precise(approach, pitch(next) - 1)
        );
      }).filter(Boolean).length;
      return leads === bars
        ? "Every fourth beat leads up a half step, even into bar one. Listen for that pull when the loop returns."
        : `In ${leads} of ${bars} bars, beat four leads up a half step to the next downbeat. Check the turn back into bar one.`;
    }
    case "U09": {
      const indices = [0, 1, 2, 3];
      const gap = indices.find((i) => !inBar(a, i).length);
      if (gap === undefined) return;
      const count = inBar(b, gap).length;
      const empty = indices.filter((i) => !inBar(b, i).length);
      if (count === 3 && empty.length === 1)
        return `Your three sounds fill bar ${gap + 1}. Bar ${Number(empty[0]) + 1} now has no new guitar attacks. Which part comes forward there?`;
      return `The gap in bar ${gap + 1} now has ${count} ${count === 1 ? "attack" : "attacks"}. Try three, then clear another bar to make space.`;
    }
    case "U10": {
      const bothHave = (n: number) => [first, second].every((ns) => ns.some((e) => precise(e, n)));
      if (bothHave(72) && !b.some((e) => pc(e) === 1))
        return "Both bars now have C5. Keep this reply and try C♯5 in both bars of the other one. Which version points to D?";
      if (bothHave(73) && !b.some((e) => pc(e) === 0))
        return "Both bars now have C♯5. Can you hear the half step to D? Try C5 in both bars of the other reply.";
      return "Listen to the note before the return to D. Can you make the C sound the same in both bars, then compare it with C♯?";
    }
    case "U11": {
      const landing = b.at(-1);
      if (!landing || !Number.isFinite(pitch(landing))) return;
      if (pc(landing) !== 9)
        return `Your reply ends on ${name(landing)}. Try A and listen for the bass when your line comes round again.`;
      const blue = b.find((n) => pc(n) === 3);
      if (!blue) return "Your reply lands on A. Try brushing past E♭ on your way there.";
      return length(blue) < 0.25
        ? "You touched E♭ for less than a beat and landed on A. Try approaching A from the other direction."
        : "You land on A. What happens if you shorten E♭ so it slips by on a single swing subdivision?";
    }
    case "U12": {
      const e = two.find((n) => pc(n) === 4);
      if (!e) return;
      const raised = second.find((n) => sameBeat(n, e) && precise(n, pitch(e) + 1));
      if (raised)
        return `${name(e)} moved up a half step to ${name(raised)} over F. Does the new note blend into the chord or stand out?`;
      return second.some((n) => sameBeat(n, e) && sameNote(e, n))
        ? "The E over F is still there. Try F on that beat and listen for the change in tension."
        : undefined;
    }
    case "U13": {
      const onBeat = (n: NEvent) => Math.abs(time(n) * 4 - Math.round(time(n) * 4)) <= 1 / 24;
      const left = a.filter((n) => !onBeat(n) && !b.some((m) => sameBeat(n, m)));
      const right = b.filter((n) => onBeat(n) && !a.some((m) => sameBeat(n, m)));
      const moved = right.find((n) => left.some((m) => sameNote(n, m)));
      if (moved)
        return `${name(moved)} now lands on the beat. Tap the original offbeat while your reply plays.`;
      return "Try moving a note from the swung “and” to an empty numbered beat. Which part does it meet there?";
    }
    case "U14": {
      const sharps = a.filter((n) => pc(n) === 1);
      const lowered = sharps.filter((n) => b.some((m) => sameBeat(n, m) && precise(m, pitch(n) - 1)));
      return lowered.length && lowered.length === sharps.length
        ? "You moved C♯ down to C on the same beat. Which version gives the stronger pull to D?"
        : "Listen to the marimba in bar two. Try C natural where the original played C♯.";
    }
    case "U15": {
      const firstF = first.find((n) => pc(n) === 5);
      if (!firstF) return;
      const continues = time(firstF) + length(firstF) > 1 + 1 / 96;
      if (!classes(second).has(6) && (continues || second.some((n) => sameNote(n, firstF))))
        return "F stays at the same pitch into bar two. Trace that voice into G and compare it with the original half steps.";
      if (classes(second).has(6))
        return "F♯ still sounds in bar two. Try keeping F natural while the other voice moves.";
      return;
    }
    case "U16": {
      if (!rhythm)
        return "The start of a note moved. Can you trade time between a held note and a rest without shifting the next entrance?";
      const index = a.findIndex(
        (e, i) => b[i] && Math.abs(length(e) - length(b[i])) > 1 / 96 && sameNote(e, b[i]),
      );
      const before = a[index],
        after = b[index];
      if (!before || !after) return;
      const next = b[index + 1];
      const available = next ? time(next) - time(after) : bars - time(after);
      const gap = (n: NEvent) => Math.max(0, available - length(n));
      if (Math.abs(length(after) - gap(before)) < 1 / 96 && Math.abs(length(before) - gap(after)) < 1 / 96)
        return "The note and the following silence traded lengths. Your entrances stayed in place. Which version gives you room to breathe?";
      return `You kept the starts and made ${name(after)} ${length(after) > length(before) ? "longer" : "shorter"}. Tap through the silence up to the next attack.`;
    }
    case "U17": {
      const traded = (old: NEvent[], fresh: NEvent[]) =>
        sameTimes(places(old), places(fresh)) && old.every((n, i) => fresh[i] && sameNote(n, fresh[i]));
      if (traded(one, second) && traded(two, first))
        return "The first two bass bars traded places. Follow the repeated guitar line. Which bass makes it sound more settled?";
      return "Try the entire second bass bar in place of the first, including its rests. Does the guitar sound different over it?";
    }
  }
  const observation = advancedAnswer(unit, a, b, name) ?? meterAnswer(unit, a, b);
  if (observation) return observation;
  if (diff.issue !== "pitch") return;
  const voices = (ns: NEvent[]) =>
    ns.filter((n) => Math.abs(time(n) - diff.at) < 1e-6 && Number.isFinite(pitch(n)));
  const before = voices(a),
    after = voices(b);
  if (before.length === 1 && after.length === 1 && before[0] && after[0] && !sameNote(before[0], after[0]))
    return `${name(before[0])} became ${name(after[0])}. Can you pick out the new note when the other parts come in?`;
}
