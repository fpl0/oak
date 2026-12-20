import type { NEvent } from "@oak/content-kit";
import { inBar, length, pc, pitch, places, sameLine, sameTimes, time } from "./answer-notes.ts";
import { sameNote } from "./compare.ts";

const near = (a: number, b: number) => Math.abs(a - b) <= 1 / 96;
const pitched = (n: NEvent) => n.midi !== null;
const byHeight = (a: NEvent, b: NEvent) => pitch(a) - pitch(b);
const byAttack = (a: NEvent, b: NEvent) => time(a) - time(b) || byHeight(a, b);
const samePitches = (a: NEvent[], b: NEvent[]) =>
  a.length === b.length && a.every((n, i) => b[i] && sameNote(n, b[i]));
const steps = (n: number) => Array.from({ length: n }, (_, i) => i / n);

// Tied to the backing for these studies. Each test below uses sounding notes
// in the learner’s two lines, never the spelling or order of voices in a chord.
export function advancedAnswer(unit: string, a: NEvent[], b: NEvent[], name: (note: NEvent) => string) {
  if (!/^(J[1-5]|R[1-3]|A[12])$/.test(unit)) return;
  if (!["R1", "R3"].includes(unit) && ![...a, ...b].every(pitched)) return;
  const before = (bar: number) => inBar(a, bar - 1);
  const after = (bar: number) => inBar(b, bar - 1);
  const bars = [1, 2, 3, 4];
  switch (unit) {
    case "J1": {
      const pairs = after(1).sort(byAttack);
      if (!samePitches(before(1).sort(byAttack), pairs))
        return "Try keeping both notes of each guitar chord together as you move it. Which string could stay still when the chord changes?";
      if (!sameTimes(places(pairs), [5 / 12, 5 / 12, 1 / 2, 1 / 2]))
        return "Tap beats 2 and 3. Can the two strings enter together just before 3, then strike again on 3? Try [~ [bb3,f4]] on a single beat with swing.";
      const lower = pairs[0],
        upper = pairs[1],
        next = pairs[2],
        top = pairs[3];
      if (!lower || !next || !upper || !top) return;
      const moving = sameNote(lower, next) ? "higher" : sameNote(upper, top) ? "lower" : undefined;
      if (moving)
        return `The first pair lands on the swung “and” of 2. At beat 3 the ${moving} string falls a half step. Can you follow the string that stays still?`;
      return;
    }
    case "J2": {
      const approach = after(2).at(-1),
        landing = after(3)[0];
      if (!landing || !approach)
        return "Listen across the bar line. Which last sound in bar 2 could point to the first note of bar 3?";
      const gap = pitch(landing) - pitch(approach);
      if (Math.abs(Math.abs(gap) - 1) > 0.25)
        return `Your ${name(approach)} leads to ${name(landing)}. Try starting one piano key below ${name(landing)}, counting black keys too.`;
      const direction = gap > 0 ? "up" : "down";
      const part =
        length(approach) > 1 / 8 + 1 / 96
          ? "Make the lead-in half as long. What changes?"
          : "Try the half step from the other side. Which pulls harder?";
      return `From ${name(approach)} to ${name(landing)} you move ${direction} a half step. ${part}`;
    }
    case "J3": {
      const fifths = [57, 59, 61, 62]; // A3, B3, C#4 and D4: a fifth above the bass, cleanly above its highest note.
      let tops = 0,
        spread = 0,
        added = 0;
      for (const i of bars) {
        const old = before(i).sort(byHeight);
        const now = after(i).sort(byHeight);
        const top = old.at(-1),
          high = now.at(-1);
        if (!top || old.length !== 2 || !now.every((n) => near(time(n), i - 1))) return;
        if (high && sameNote(top, high)) tops++;
        if (Math.abs(pitch(old[0]) - pitch(now[0]) - 12) < 0.25) spread++;
        const fifth = fifths[i - 1];
        if (
          fifth !== undefined &&
          now.some((n) => pc(n) === fifth % 12 && pitch(n) >= fifth && pitch(n) < pitch(top))
        )
          added++;
      }
      if (tops < 4)
        return `The top piano note stayed in place in ${tops} of 4 bars. Play the highest notes alone. Where did the tune change?`;
      if (spread < 4)
        return `The same tune sits on top. The low piano voice dropped an octave in ${spread} of 4 bars. Listen for the widest gap.`;
      if (added < 4)
        return `You spread all four pairs. Listen for a fifth above the bass inside each chord. Which chord still sounds hollow?`;
      return "You kept the tune, lowered each bottom piano note an octave and added a fifth above each bass. Can you still follow the middle voice in the band?";
    }
    case "J4": {
      if (!sameLine(before(2), after(2)))
        return "The G7 bar changed too. Keep that bar for a moment and listen for a different way into C minor.";
      const from = after(2).at(-1),
        next = after(3)[0],
        old = before(3)[0];
      if (!from || !next || !old || after(3).length !== 3)
        return "Try three piano notes in bar 3. Tap their rhythm before choosing the first pitch.";
      const gap = pitch(next) - pitch(from);
      if (sameNote(next, old))
        return `The line still enters bar 3 on ${name(next)}. What other note could follow ${name(from)}?`;
      if (Math.abs(gap) < 0.75 || Math.abs(gap) > 2.25)
        return `You went from ${name(from)} to ${name(next)}. Try a half step or whole step across the change. Which entrance do you prefer?`;
      return `You kept bar 2 and stepped ${gap > 0 ? "up" : "down"} from ${name(from)} to ${name(next)}. Does the new three-note idea sound like a return or a surprise?`;
    }
    case "J5": {
      const root = after(2)[0],
        lead = after(2).at(-1),
        landing = after(3)[0];
      const changed = pc(before(2)[0]) === 2 ? 8 : 2;
      if (!root || !near(time(root), 1) || pc(root) !== changed)
        return "Put D under the keys on the first beat of bar 2, then try A♭. Can you follow the same two notes in the keys both times?";
      const change = changed === 8 ? "D to A♭" : "A♭ to D";
      if (
        !lead ||
        !landing ||
        !near(time(lead), 1.75) ||
        !near(time(landing), 2) ||
        pc(landing) !== 7 ||
        Math.abs(pitch(landing) - pitch(lead) - 1) > 0.25
      )
        return `You changed the bass from ${change}. Try a half step into G, starting on beat 4 of bar 2. Which route feels shorter?`;
      return `You switched from ${change} and used F♯ on beat 4 to lead into G. What did that change do to the two held notes above the bass?`;
    }
    case "R1": {
      if (!sameLine(a, b))
        return "Tap eight even ticks. Leave the gap in the same place before shifting the accents.";
      const old = before(1),
        notes = after(1);
      const accents = old.flatMap((n, i) => (n.gain > 0.4 ? [i] : []));
      const shifted = (direction: number) =>
        accents.length === 3 &&
        [1, 2].every((bar) => {
          const hits = after(bar);
          return (
            hits.length === old.length &&
            hits.every((n, i) =>
              accents.includes((i + hits.length - direction) % hits.length) ? n.gain > 0.4 : n.gain < 0.32,
            )
          );
        });
      const way = shifted(1) ? "later" : shifted(-1) ? "earlier" : undefined;
      if (way)
        return `All three accents moved one sounding tick ${way} in each bar. Keep tapping while the hats fall silent. Does the gap feel longer?`;
      const loud = notes.filter((n) => n.gain > 0.4).length;
      return `The rest stayed put. Count ${loud} strong ${loud === 1 ? "hit" : "hits"} in your first bar. Can you shift each accent to the next tick that sounds?`;
    }
    case "R2": {
      const group = (notes: NEvent[]) =>
        [3, 4].includes(notes.length) && sameTimes(places(notes), steps(notes.length));
      const exchanged = bars.filter((i) => {
        const old = before(i),
          next = after(i),
          note = old[0];
        return (
          note &&
          group(old) &&
          group(next) &&
          next.length !== old.length &&
          next.every((n) => sameNote(n, note))
        );
      });
      if (exchanged.length === 4)
        return "You traded threes for fours and fours for threes on the same pitches. Tap four with the kick. Which bars meet your hand only on beat 1?";
      return `In ${exchanged.length} of 4 bars the pitch stayed while the group switched. Try *3 and *4 on the same note against the kick.`;
    }
    case "R3": {
      const old = before(2),
        next = after(2);
      if (!next.every((n) => old[0] && sameNote(n, old[0]))) return;
      if (old.length !== next.length)
        return `You went from ${old.length} claps to ${next.length} in bar 2. Try turning just the last number in cp(hits,8,rotation).`;
      const points = places(next);
      const meets = [0, 3 / 8, 6 / 8].filter(
        (t) => !places(old).some((x) => near(x, t)) && points.some((x) => near(x, t)),
      );
      const tick = meets[0];
      if (tick !== undefined)
        return `You kept ${next.length} claps in bar 2. On tick ${1 + tick * 8} a clap now meets the kick. Which sound is easier to follow?`;
      return "The count stayed the same. Tap the kicks on ticks 1, 4 and 7. Can a clap join a kick it used to miss?";
    }
    case "A1": {
      if (!sameLine(a, b))
        return "The note pattern changed too. Try the same four notes twice, changing only the filter.";
      const low = after(1).sort(byHeight).slice(0, 2);
      if (!low[0] || !low[1]) return;
      const names = `${name(low[0])} and ${name(low[1])}`;
      const opensLow = b.every((n) => {
        const hz = Number(n.controls?.cutoff ?? 20000);
        return low.some((l) => sameNote(l, n)) ? hz >= 2000 : hz <= 800;
      });
      if (opensLow)
        return `The filter opens on ${names}, the two lowest notes. Listen under them. Can you follow the bass more easily when those notes are bright?`;
      return `The two lowest notes are ${names}. Compare a cutoff near 400 with one near 3000 on just those notes. What happens to the bass?`;
    }
    case "A2": {
      if (!samePitches(a, b) || after(1).length !== 2 || after(2).length !== 2)
        return "Try the same guitar pairs again and listen past the second note. Where does its sound fade?";
      const room = (n?: NEvent) => Number(n?.controls?.room ?? 0);
      const wet = room(before(1)[0]) > room(before(2)[0]) ? 2 : 1;
      if (!after(wet).every((n) => room(n) > 0.5) || !after(3 - wet).every((n) => room(n) < 0.2))
        return "Play the two pairs with the guitar alone. Try changing the order of the two room settings. Which pair leaves a longer trail now?";
      const note = after(wet)[1];
      if (note && sameTimes(places(after(wet)), [0, 0.5]))
        return `The longer reverb moved to bar ${wet}. ${name(note)} now enters on beat 3. Listen through beat 4. How much sound is left when the next bar starts?`;
      return `The longer reverb moved to bar ${wet}. Try delaying its second note by a beat. What can you hear on beat 4?`;
    }
  }
}
