import type { NEvent } from "@oak/content-kit";
import { displayToneName } from "../display-tone.ts";
import {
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
import { sameNote } from "./compare.ts";

// A cycle is one bar. Number the little ticks from 1, just as the prompts do.
const bars = [0, 1, 2, 3];
const near = (x: number, y: number) => Math.abs(x - y) <= 1 / 96;
const tick = (n: NEvent, count: number, slot: number) => near(time(n) % 1, (slot - 1) / count);
const pattern = (notes: NEvent[], count: number, ...slots: number[]) =>
  sameTimes(
    places(notes),
    slots.map((s) => (s - 1) / count),
  );
const barOf = (n: NEvent) => Math.floor(time(n)) + 1;
const end = (n: NEvent) => time(n) + length(n);
const emptyTick = (notes: NEvent[], n: NEvent) =>
  notes.every((m) => end(m) <= time(n) + 1 / 96 || end(n) <= time(m) + 1 / 96);

function extra(a: NEvent[], b: NEvent[]) {
  if (b.length !== a.length + 1) return;
  const added = b.find((n) => !a.some((m) => sameBeat(n, m)));
  if (
    added &&
    sameLine(
      a,
      b.filter((n) => n !== added),
    )
  )
    return added;
}

// A missing attack and a new one of the same pitch, with the other starts intact.
// This also works for repeated pitches and equivalent Strudel spellings.
function moved(a: NEvent[], b: NEvent[]) {
  const from = a.find((n) => !b.some((m) => sameBeat(n, m)));
  const to = b.find((n) => !a.some((m) => sameBeat(n, m)));
  if (
    from &&
    to &&
    sameNote(from, to) &&
    sameLine(
      a.filter((n) => n !== from),
      b.filter((n) => n !== to),
    )
  )
    return { from, to };
}

/** A listening observation for a particular meter experiment, only where the sound supports it. */
export function meterAnswer(unit: string, a: NEvent[], b: NEvent[]): string | undefined {
  const voice = a[0];
  if (!voice || !b.length || sameLine(a, b)) return;
  const drum = unit === "U01.L08" || unit === "U13.L06";
  // These experiments all use a single line. Avoid guessing which voice moved in a chord.
  for (const [i, note] of b.entries()) {
    if (drum ? !sameNote(note, voice) : !Number.isFinite(pitch(note))) return;
    const previous = b[i - 1];
    if (previous && sameBeat(note, previous)) return;
  }
  const pairs = bars.map((i) => ({ old: inBar(a, i), now: inBar(b, i), bar: i + 1 }));
  const last = inBar(b, 3);
  switch (unit) {
    case "U01.L08": {
      if (![0, 2].every((i) => sameLine(inBar(a, i), inBar(b, i))) || starts(inBar(a, 3), last)) return;
      if (last.every((n) => time(n) < 3.5 - 1 / 96))
        return "Your snare returns in bar 3 and leaves the last step to the kick. How does that space change the return to bar 1?";
      return "You kept the snare rhythm in bars 1 and 3. Which step feels heavier in your new last bar?";
    }
    case "U13.L06": {
      for (const { old, now, bar } of pairs) {
        const kicks = old.filter((n) => [6, 7, 8].some((s) => tick(n, 12, s)));
        if (kicks.length !== 2 || !kicks.some((n) => tick(n, 12, 7))) continue;
        const missing = extra(now, old);
        if (!missing || !kicks.includes(missing)) continue;
        const kept = kicks.find((n) => n !== missing);
        if (!kept) continue;
        const place = tick(kept, 12, 7) ? "on" : tick(kept, 12, 6) ? "just before" : "just after";
        return `In bar ${bar}, the pair became one kick ${place} beat three. Does the snare on four feel closer?`;
      }
      return;
    }
    case "R2.58":
      if (inBar(a, 3).some((n) => tick(n, 5, 3)) && pattern(last, 5, 1, 4))
        return "Your second note in bar 4 lands one tick after the rim click. Does that give the return more lift?";
      return;
    case "R2.98": {
      const shifts = pairs.map(({ old, now }) => moved(old, now));
      const early = shifts.find((s) => s && tick(s.from, 9, 9) && tick(s.to, 9, 7));
      const late = shifts.find((s) => s && tick(s.to, 9, 9));
      if (early && late)
        return `Your late note now starts beat three in bar ${barOf(early.to)}. Bar ${barOf(late.to)} has a new note on tick 9. Which ending pulls you forward?`;
      if (early)
        return `In bar ${barOf(early.to)}, your note now meets the drum on beat three. How much space do you hear before the bass returns?`;
      return;
    }
    case "R2.98i": {
      const added = extra(a, b);
      if (!added) return;
      const slot = [1, 3, 5, 7].find((s) => tick(added, 9, s));
      if (!slot) return;
      const other = pairs.find(({ now }) => !now.some((n) => tick(n, 9, slot)));
      if (other)
        return `You play on tick ${slot} in bar ${barOf(added)} and skip it in bar ${other.bar}. Where does the drum come through more clearly?`;
      return;
    }
    case "U07.L09": {
      const climb = inBar(b, 2);
      if (!starts(inBar(a, 0), inBar(b, 0)) || pc(last.at(-1)) !== 0 || sameLine(inBar(a, 2), climb)) return;
      if (climb.length < 2 || !climb.every((n, i) => !i || pitch(n) > pitch(climb[i - 1]))) return;
      return b.every((n) => end(n) < 4 - 1 / 96)
        ? "Your new climb in bar 3 leads to C in bar 4. How much of the last beat is left for a breath?"
        : "Your new climb in bar 3 leads to C in bar 4. Does that C feel like an ending or a way back in?";
    }
    case "U13.L04": {
      const shift = moved(a, b);
      if (!shift || pc(last.at(-1)) !== 7) return;
      const { from, to } = shift;
      if (Math.abs(barOf(from) - barOf(to)) !== 1 || !near(length(from), 1 / 6) || !near(length(to), 1 / 6))
        return;
      if (!emptyTick(a, to) || !emptyTick(b, from)) return;
      const name = displayToneName(Math.round(pitch(from)), { tonic: "G", mode: "major" });
      return `Your ${name} crossed from bar ${barOf(from)} to bar ${barOf(to)}. Which version gives the bass more room at that turn?`;
    }
    case "R2.L01": {
      const shifted = pairs.filter(
        ({ old, now }) =>
          old[0] && now[0] && sameNote(old[0], now[0]) && pattern(old, 5, 1, 4) && pattern(now, 5, 1, 3),
      );
      const first = shifted[0];
      if (!first) return;
      const where = shifted.length === 4 ? "each bar" : `bar ${first.bar}`;
      return `In ${where}, your second bass note now lands one beat before the rim click. Can you feel the longer group at the end?`;
    }
    case "R2.L02": {
      for (const { old, now, bar } of pairs) {
        const opening = (n: NEvent) => time(n) % 1 < 4 / 7 - 1 / 96;
        if (!sameLine(old.filter(opening), now.filter(opening)) || sameLine(old, now)) continue;
        let change = starts(old, now) ? "a new pitch" : "a new rhythm";
        if (now.length > old.length)
          change = now.length === old.length + 1 ? "an extra strike" : "more strikes";
        if (now.length < old.length) change = "no new strike";
        return `You kept the first two strikes in bar ${bar}. The long group has ${change}. How does the next downbeat feel?`;
      }
      return;
    }
    case "R2.L03": {
      if (pc(last.at(-1)) !== 2) return;
      for (const { old, now, bar } of pairs) {
        if (pattern(old, 6, 1, 4) && pattern(now, 6, 1, 3, 5))
          return `You play three even strikes over two big beats in bar ${bar}. Can you still feel both beats on the way to D?`;
        if (pattern(old, 6, 1, 3, 5) && pattern(now, 6, 1, 4))
          return `In bar ${bar}, you now land with both big beats. How does that change the pull towards your last D?`;
      }
    }
  }
}
