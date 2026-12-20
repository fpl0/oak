// Oak 2.0 pitch strategies are read from sounding notes, with one explicit authorship check for parallel chords.
import type { NEvent, Rat } from "@oak/content-kit";
import { parseRat, R, rat } from "@oak/content-kit";
import {
  identifyChord,
  keyFromScaleCtx,
  normalizeNoteName,
  readChord,
  scaleNotes,
  scalePcs,
} from "@oak/theory";
import { inCycles, locAt, mod12, onsets, pitched, num as time } from "../analyze/events.ts";
import { melodyLine } from "../analyze/melody.ts";
import { periodOf, selectTrack } from "../analyze/tracks.ts";
import type { AstNode } from "../lint/ast.ts";
import { callSites, parseProgram, programInfo, walk } from "../lint/ast.ts";
import { noteName } from "../match/common.ts";
import type { Normalized } from "../types.ts";
import type { RubricContext } from "./context.ts";
import type { CorrectionDeps, CorrectionEval, CorrectionRule } from "./corrections-rules.ts";

const num = (p: Record<string, unknown>, k: string, d: number): number =>
  typeof p[k] === "number" && Number.isFinite(p[k]) ? (p[k] as number) : d;
const str = (p: Record<string, unknown>, k: string, d: string): string =>
  typeof p[k] === "string" && (p[k] as string).length > 0 ? (p[k] as string) : d;
const EPS = 1e-8;
const ONSET_TOLERANCE = 1 / 64;
type Note = NEvent & { midi: number };

function notes(n: Normalized, ref: string): Note[] {
  // Literal Band selectors are supported by selectTrack, but cannot earn learner credit here.
  if (ref.startsWith("band.")) return [];
  return pitched(selectTrack(n, ref)).filter(
    (e) => !e.track.startsWith("band.") && e.gain > 0 && time(e.clipDur ?? e.dur) > 0,
  );
}
function result(
  ok: boolean,
  detail: string,
  ctx: RubricContext,
  ref: string,
  at: Rat = rat(0),
  value = 0,
  target = 1,
): CorrectionEval {
  return { ok, detail, value, target, ...(!ok ? { where: locAt(at, ctx, { track: ref }) } : {}) };
}
const missing = (ctx: RubricContext, ref: string) =>
  result(false, `Add sounding notes to ${ref.replace(/^@/, "")} so this part can be checked`, ctx, ref);
const atEnd = (e: NEvent): Rat => R.add(e.onset, e.clipDur ?? e.dur);
const heard = (events: Note[], at: Rat): Note[] =>
  events.filter((e) => R.lte(e.onset, at) && R.lt(at, atEnd(e)));

interface Stack {
  at: Rat;
  midis: number[];
  track: string;
}
function stacks(events: Note[], boundaries: Note[] = events): Stack[] {
  // Ends matter too: a released voice changes the shape even when no new note starts.
  const times = [
    ...new Map(boundaries.flatMap((e) => [e.onset, atEnd(e)]).map((t) => [String(t), t])).values(),
  ].sort(R.cmp);
  return times.flatMap((at) => {
    const sounding = heard(events, at);
    const midis = [...new Set(sounding.map((e) => e.midi))].sort((a, b) => a - b);
    return midis.length >= 3 ? [{ at, midis, track: sounding[0]?.track ?? "chords" }] : [];
  });
}
/** Read the active parts for `tracks`, following any constants they use. Tools on other parts do not count. */
export function usesMethodOnTracks(
  code: string,
  tracks: ReadonlySet<string>,
  names: readonly string[],
): boolean {
  const parsed = parseProgram(code);
  if (!parsed.ok) return false;
  const info = programInfo(parsed.ast);
  const visited = new Set<string>();
  const check = (node: AstNode): boolean => {
    if (callSites(node).some((c) => c.isMethod && names.includes(c.name))) return true;
    let found = false;
    // Consts are common in arranged pieces; hiding the call in one does not make the shape hand-written.
    walk(node, (child, ancestors) => {
      if (child.type !== "Identifier" || visited.has(String(child.name))) return;
      const parent = ancestors[ancestors.length - 1];
      if (parent?.type === "MemberExpression" && !parent.computed && parent.property === child) return;
      if (parent?.type === "Property" && !parent.computed && !parent.shorthand && parent.key === child)
        return;
      const binding = info.consts.find((c) => c.name === child.name);
      if (!binding?.init) return;
      visited.add(binding.name);
      found ||= check(binding.init);
    });
    return found;
  };
  const active = new Map<string, AstNode | null>();
  let anon = 0;
  for (const l of info.labels) {
    if (l.label.startsWith("_") || l.label.endsWith("_")) continue;
    const key = l.label.includes("$") ? `${l.label}${anon++}` : l.label;
    active.set(key, l.expr);
  }
  const bare = info.expressions.at(-1);
  if (bare && !active.has("main")) active.set("main", bare);
  for (const [track, expr] of active) {
    if (tracks.has(track) && expr !== null && check(expr)) return true;
  }
  return false;
}

const sameShape: CorrectionRule = (n, ctx, p) => {
  const ref = str(p, "track", "@chords");
  const events = notes(n, ref);
  if (!events.length) return missing(ctx, ref);
  const first = events[0] as Note;
  // Oak's call: two heights (the shape and one move) by default.
  const target = num(p, "minShifts", 2);
  if (usesMethodOnTracks(ctx.code, new Set(events.map((e) => e.track)), ["voicing", "voicings"]))
    return result(
      false,
      "Move the shape yourself by writing its notes and shifting them together",
      ctx,
      first.track,
      first.onset,
      0,
      target,
    );
  const chords = stacks(events);
  const initial = chords[0];
  if (!initial)
    return result(
      false,
      "Play a chord with at least three notes sounding together",
      ctx,
      first.track,
      first.onset,
      0,
      target,
    );
  const shape = (c: Stack) =>
    c.midis
      .slice(1)
      .map((m, i) => m - (c.midis[i] as number))
      .join(",");
  const wrong = chords.find((c) => shape(c) !== shape(initial));
  // Heights are pitch classes of the lowest note: the same chord an octave up does not move the harmony (X14, U06.L13).
  const shifts = new Set(chords.map((c) => mod12(c.midis[0] as number))).size;
  if (wrong)
    return result(
      false,
      "The chord shapes change, so keep the gaps between their notes the same",
      ctx,
      wrong.track,
      wrong.at,
      shifts,
      target,
    );
  return result(
    shifts >= target,
    shifts >= target
      ? "The same chord shape moves to different pitches"
      : "Move the chord shape to another pitch so the harmony moves",
    ctx,
    initial.track,
    initial.at,
    shifts,
    target,
  );
};

const bassNamesChord: CorrectionRule = (n, ctx, p) => {
  const chordsRef = str(p, "chords", "@chords");
  const bassRef = str(p, "bass", "@bass");
  const stack = p.stack;
  if (
    stack !== undefined &&
    (!Array.isArray(stack) || !stack.length || !stack.every((gap) => Number.isInteger(gap) && gap > 0))
  )
    return result(false, "Choose the gaps the chord notes are stacked in", ctx, chordsRef);
  const chords = notes(n, chordsRef);
  const bass = notes(n, bassRef);
  if (!chords.length) return missing(ctx, chordsRef);
  if (!bass.length) return missing(ctx, bassRef);
  const slots = stacks(chords, [...chords, ...bass]);
  const quality = str(p, "quality", "");
  if (!quality) return result(false, "Choose the chord quality this bass should make", ctx, bassRef);
  if (!slots.length)
    return result(
      false,
      "Play chord notes together above the bass",
      ctx,
      chords[0]?.track ?? chordsRef,
      chords[0]?.onset,
    );
  const stacked = slots.map(
    (slot) =>
      stack === undefined ||
      slot.midis.slice(1).every((midi, i) => (stack as number[]).includes(midi - (slot.midis[i] as number))),
  );
  const matches = slots.map((slot, i) => {
    if (!stacked[i]) return false;
    const lows = heard(bass, slot.at);
    if (!lows.length) return false;
    const midi = Math.min(...lows.map((e) => e.midi));
    return identifyChord([...slot.midis, midi])[0]?.quality === quality;
  });
  // Each stack counts for as long as it sounds over that bass (to the next onset or release of either part), so a
  // wrong bass under most of a bar is not outvoted by short right notes after it (X14, J3.L05).
  const ends = [
    ...new Map([...chords, ...bass].flatMap((e) => [e.onset, atEnd(e)]).map((t) => [String(t), t])).values(),
  ].sort(R.cmp);
  const lengths = slots.map((slot) => {
    const next = ends.find((t) => R.lt(slot.at, t));
    return next ? time(R.sub(next, slot.at)) : 0;
  });
  const total = lengths.reduce((a, b) => a + b, 0);
  const value =
    total > EPS
      ? lengths.reduce((a, l, i) => a + (matches[i] ? l : 0), 0) / total
      : matches.filter(Boolean).length / slots.length;
  // Oak's call: three quarters of the time by default; a step that says "all through the bar" sets `min: 1`.
  const min = num(p, "min", 0.75);
  const met = value >= min - EPS;
  const wrong = slots[matches.indexOf(false)];
  const wrongStack = slots[stacked.indexOf(false)];
  if (!met && wrongStack)
    return result(
      false,
      `Stack the chord notes ${(stack as number[]).join(" or ")} half steps apart so the bass can make the requested ${quality} harmony`,
      ctx,
      wrongStack.track,
      wrongStack.at,
      value,
      min,
    );
  return result(
    met,
    met
      ? `The bass makes the requested ${quality} harmony`
      : `Change the bass beneath the chords to make the requested ${quality} harmony`,
    ctx,
    bass[0]?.track ?? bassRef,
    wrong?.at,
    value,
    min,
  );
};

interface Pair {
  source: Note[];
  copy: Note[];
  sourceRef: string;
  copyRef: string;
}
function pair(n: Normalized, ctx: RubricContext, p: Record<string, unknown>): Pair | CorrectionEval {
  const sourceRef = str(p, "source", "source");
  const copyRef = str(p, "copy", "copy");
  const source = notes(n, sourceRef);
  const copy = notes(n, copyRef);
  if (!source.length) return missing(ctx, sourceRef);
  if (!copy.length) return missing(ctx, copyRef);
  return { source, copy, sourceRef, copyRef };
}
function sameOnsets(pair: Pair, ctx: RubricContext): CorrectionEval | null {
  const { source, copy, copyRef } = pair;
  const mismatch = source.findIndex(
    (e, i) => !copy[i] || Math.abs(time(e.onset) - time((copy[i] as Note).onset)) > ONSET_TOLERANCE + EPS,
  );
  if (mismatch !== -1 || source.length !== copy.length)
    return result(
      false,
      `Keep the note starts in ${copyRef} aligned with the source`,
      ctx,
      copy[mismatch]?.track ?? copy[0]?.track ?? copyRef,
      copy[mismatch]?.onset ?? source[mismatch]?.onset ?? copy[source.length]?.onset,
    );
  for (const events of [source, copy]) {
    const simultaneous = events.find((e, i) => i > 0 && R.eq(e.onset, (events[i - 1] as Note).onset));
    if (simultaneous)
      return result(
        false,
        "Use one note at a time so the copied tune has a clear order",
        ctx,
        simultaneous.track,
        simultaneous.onset,
      );
  }
  return null;
}
function degree(midi: number, pcs: number[]): number | null {
  const index = pcs.indexOf(mod12(midi));
  return index < 0 ? null : Math.floor((midi - (pcs[0] as number)) / 12) * pcs.length + index;
}
/**
 * Oak's call, not the book's: the share of the copy's notes that must mirror the source around one centre. Loose, so
 * one note in seven may miss the mirror (an ornament, a passing note); the number is never shown to the learner.
 */
const INVERTED_SHARE = 0.85;
const invertedCopy: CorrectionRule = (n, ctx, p) => {
  const parts = pair(n, ctx, p);
  if ("ok" in parts) return parts;
  const rhythm = sameOnsets(parts, ctx);
  if (rhythm) return rhythm;
  const pcs = ctx.key ? scalePcs(ctx.key) : null;
  const sums = parts.source.map((s, i) => {
    const c = parts.copy[i] as Note;
    const a = pcs ? degree(s.midi, pcs) : s.midi;
    const b = pcs ? degree(c.midi, pcs) : c.midi;
    return a === null || b === null ? null : a + b;
  });
  const tolerance = pcs ? 0 : 1;
  const centers = [
    ...new Set(sums.filter((s): s is number => s !== null).flatMap((s) => [s - tolerance, s, s + tolerance])),
  ];
  let matches = sums.map(() => false);
  for (const center of centers) {
    const candidate = sums.map((s) => s !== null && Math.abs(s - center) <= tolerance);
    if (candidate.filter(Boolean).length > matches.filter(Boolean).length) matches = candidate;
  }
  const value = matches.filter(Boolean).length / sums.length;
  const moves =
    new Set(parts.source.map((e) => e.midi)).size > 1 && new Set(parts.copy.map((e) => e.midi)).size > 1;
  // The half-step tolerance must not turn a narrow transposition into an inversion.
  const transposed = new Set(parts.source.map((e, i) => (parts.copy[i] as Note).midi - e.midi)).size === 1;
  const ok = moves && !transposed && value >= INVERTED_SHARE;
  const wrong = parts.copy[matches.indexOf(false)] ?? parts.copy[0];
  return result(
    ok,
    ok
      ? "The copied tune mirrors the source around one centre"
      : "Make the copied tune move the opposite way around one fixed centre",
    ctx,
    wrong?.track ?? parts.copyRef,
    wrong?.onset,
    value,
    INVERTED_SHARE,
  );
};

function windowBars(events: Note[], ctx: RubricContext): number {
  return ctx.bars ?? Math.max(1, ...events.map((e) => Math.floor(time(e.onset)) + 1));
}
function loopLength(events: Note[], ctx: RubricContext): number {
  const bars = windowBars(events, ctx);
  return periodOf(events, bars, bars);
}
const rotatedCopy: CorrectionRule = (n, ctx, p) => {
  const parts = pair(n, ctx, p);
  if ("ok" in parts) return parts;
  const rhythm = sameOnsets(parts, ctx);
  if (rhythm) return rhythm;
  const period = loopLength(parts.source, ctx);
  const loop = parts.source.filter((e) => time(e.onset) < period);
  const identical = parts.source.every((e, i) => e.midi === parts.copy[i]?.midi);
  let best = parts.copy.map(() => false);
  for (let k = 1; k < loop.length; k++) {
    const matches = parts.copy.map((e, i) => e.midi === loop[(i + k) % loop.length]?.midi);
    if (matches.filter(Boolean).length > best.filter(Boolean).length) best = matches;
  }
  const value = best.filter(Boolean).length / parts.copy.length;
  const ok = !identical && value === 1;
  const wrong = parts.copy[best.indexOf(false)] ?? parts.copy[0];
  return result(
    ok,
    ok
      ? "The copied pitches start at a different place in the same order"
      : "Start the copied pitches at another place and keep their order around the loop",
    ctx,
    wrong?.track ?? parts.copyRef,
    wrong?.onset,
    value,
    1,
  );
};

const modulo = (x: number, length: number) => ((x % length) + length) % length;
const timeShifted: CorrectionRule = (n, ctx, p) => {
  const parts = pair(n, ctx, p);
  if ("ok" in parts) return parts;
  const period = loopLength(parts.source, ctx);
  const bars = windowBars(parts.source, ctx);
  const loop = parts.source.filter((e) => time(e.onset) < period);
  let min: number;
  try {
    min = time(parseRat(str(p, "min", "1/16")));
  } catch {
    return result(false, "Write the minimum shift as a fraction of a cycle", ctx, parts.copyRef);
  }
  const first = loop[0];
  if (!first) return missing(ctx, parts.sourceRef);
  const offsets = [
    ...new Set(
      parts.copy
        .filter((c) => c.midi === first.midi)
        .map((c) => modulo(time(c.onset) - time(first.onset), period)),
    ),
  ];
  let bestCount = -1;
  let bestOffset = 0;
  let wrong: Note | undefined = parts.copy[0];
  for (const offset of offsets) {
    const expected: { at: number; note: Note }[] = [];
    for (const note of loop) {
      const phase = modulo(time(note.onset) + offset, period);
      for (let at = phase; at < bars - EPS; at += period) expected.push({ at, note });
    }
    expected.sort((a, b) => a.at - b.at || a.note.midi - b.note.midi);
    const matches = expected.map((e, i) => {
      const c = parts.copy[i];
      return (
        !!c &&
        Math.abs(time(c.onset) - e.at) < EPS &&
        c.midi === e.note.midi &&
        Math.abs(time(c.clipDur ?? c.dur) - time(e.note.clipDur ?? e.note.dur)) < EPS
      );
    });
    const count = matches.filter(Boolean).length;
    const distance = Math.min(offset, period - offset);
    if (count > bestCount) {
      bestCount = count;
      bestOffset = distance;
      wrong = parts.copy[matches.indexOf(false)] ?? parts.copy[expected.length] ?? parts.copy[0];
    }
    if (
      matches.every(Boolean) &&
      expected.length === parts.copy.length &&
      distance > EPS &&
      distance + EPS >= min
    )
      return result(
        true,
        "The whole copied tune moves by one steady time shift",
        ctx,
        parts.copyRef,
        undefined,
        distance,
        min,
      );
  }
  return result(
    false,
    "Move the whole copied tune earlier or later by the same amount",
    ctx,
    wrong?.track ?? parts.copyRef,
    wrong?.onset,
    bestOffset,
    min,
  );
};

function arpeggioLeaps(events: Note[]): Set<number> {
  const exempt = new Set<number>();
  // Thirds are arpeggio leaps too, even when the exercise only counts larger gaps to fill.
  for (let start = 0; start + 2 < events.length; start++) {
    const direction = Math.sign((events[start + 1] as Note).midi - (events[start] as Note).midi);
    for (let end = start + 1; end < events.length; end++) {
      const interval = (events[end] as Note).midi - (events[end - 1] as Note).midi;
      if (Math.abs(interval) <= 2 || Math.sign(interval) !== direction) break;
      if (end < start + 2) continue;
      const pitches = events.slice(start, end + 1).map((e) => e.midi);
      if (new Set(pitches.map(mod12)).size >= 3 && readChord(pitches.map(mod12), mod12(Math.min(...pitches))))
        for (let i = start; i < end; i++) exempt.add(i);
    }
  }
  return exempt;
}
const gapFill: CorrectionRule = (n, ctx, p) => {
  const ref = str(p, "track", "@melody");
  const all = notes(n, ref);
  if (!all.length) return missing(ctx, ref);
  const period = loopLength(all, ctx);
  const events = all.filter((e) => time(e.onset) < period);
  if (onsets(events).length !== events.length)
    return result(
      false,
      "Use one note at a time so the tune has a clear direction",
      ctx,
      events[0]?.track ?? ref,
      events[0]?.onset,
    );
  // Oak's calls, not rules of music: a leap is 5 semitones or more, and most (60 %) of the leaps are filled.
  const leap = num(p, "leap", 5);
  const target = num(p, "ratio", 0.6);
  const exempt = arpeggioLeaps(events);
  const counted = events.slice(0, -1).flatMap((e, i) => {
    const next = events[i + 1] as Note;
    const interval = next.midi - e.midi;
    if (Math.abs(interval) < leap || exempt.has(i)) return [];
    const after = events[i + 2];
    // Filled: the next note turns back and lands inside the space the leap jumped over, not on or past its start (a
    // leap straight back is a second leap, X14 U07.L01).
    return [
      {
        note: next,
        filled: !!after && (after.midi - next.midi) * interval < 0 && (after.midi - e.midi) * interval > 0,
      },
    ];
  });
  if (!counted.length)
    return result(
      false,
      "There is no leap yet to answer with a move back",
      ctx,
      events[0]?.track ?? ref,
      events[0]?.onset,
      0,
      target,
    );
  const value = counted.filter((l) => l.filled).length / counted.length;
  const wrong = counted.find((l) => !l.filled)?.note ?? events[0];
  return result(
    value >= target,
    value >= target
      ? "The tune usually turns back after a leap"
      : "After a leap, move back toward the notes you left",
    ctx,
    wrong?.track ?? ref,
    wrong?.onset,
    value,
    target,
  );
};

// A tune needs movement in time. Adding a lower note underneath a repeated note or doubling it an
// octave higher doesn't give the melody a second note name. Check all pitches for scale membership.
const scaleLine: CorrectionRule = (n, ctx, p) => {
  const ref = str(p, "track", "mel");
  const key = keyFromScaleCtx(str(p, "key", ""));
  const repeat = keyFromScaleCtx(str(p, "repeatIn", ""));
  const signature = str(p, "signature", "");
  const bars = num(p, "unitBars", 2);
  const bad = (detail: string, at?: Rat) => result(false, detail, ctx, ref, at);
  if (!key || (p.repeatIn && !repeat)) return bad("Choose a key for the tune");
  const all = notes(n, ref);
  const events = repeat ? inCycles(all, 0, bars * 2) : all;
  if (!events.length) return missing(ctx, ref);
  for (const [part, home] of (repeat ? [key, repeat] : [key]).entries()) {
    const pcs: readonly number[] = scalePcs(home);
    const names = scaleNotes(home);
    const label = `${home.tonic} ${home.mode}`;
    const phrase = repeat ? inCycles(events, bars * part, bars * (part + 1)) : events;
    if (!phrase.length)
      return bad(`Play the tune in ${label} starting in bar ${bars * part + 1}`, rat(bars * part));
    for (const e of phrase) {
      const bar = R.floor(e.onset) + 1;
      if (repeat) {
        const actual = keyFromScaleCtx(e.scaleCtx ?? "");
        if (actual?.tonic !== home.tonic || actual.mode !== home.mode)
          return bad(`Set bar ${bar} to ${label} in the \`.scale()\` pattern on \`${ref}\``, e.onset);
      }
      const expected = names[pcs.indexOf(mod12(e.midi))];
      if (!expected)
        return bad(
          `In bar ${bar}, replace ${noteName(e.midi, home)} with one of ${names.join(" ")}`,
          e.onset,
        );
      // Only a note-name task tests spelling. Normalization keeps a literal only when it made this pitch.
      // Strudel accepts s and f as aliases for # and b. Compare the letter and accidental,
      // retaining the distinction between enharmonic names that sound at the same pitch.
      if (signature && normalizeNoteName(e.written ?? "")?.replace(/-?\d+$/, "") !== expected)
        return bad(
          `In bar ${bar}, write \`${expected.toLowerCase()}\` with its octave in \`note()\` for ${label}`,
          e.onset,
        );
    }
  }
  // Check movement in the part the listener actually hears. Extra bars still follow the same scale.
  const limit = repeat ? bars : num(p, "withinBars", Number.POSITIVE_INFINITY);
  const first = melodyLine(inCycles(events, 0, limit));
  const pitches = new Set(first.map((e) => mod12(e.midi)));
  const when = Number.isFinite(limit) ? ` in bars 1–${limit}` : "";
  if (signature) {
    const wanted = scalePcs(key)[scaleNotes(key).indexOf(signature)];
    if (wanted === undefined || !pitches.has(wanted))
      return bad(`Work \`${signature.toLowerCase()}\` into the tune${when} so we can hear the key signature`);
  }
  if (pitches.size < 2)
    return bad(`Move between two different note names${when}, even if you repeat one a lot`);
  if (repeat) {
    // Compare the two parts heard in the song. Register, sound and articulation are the player's choice.
    const next = melodyLine(inCycles(events, bars, bars * 2));
    const shift = (next[0]?.midi ?? 0) - (first[0]?.midi ?? 0);
    const move = (scalePcs(repeat)[0] as number) - (scalePcs(key)[0] as number);
    for (let i = 0; i < Math.max(first.length, next.length); i++) {
      const a = first[i];
      const b = next[i];
      const at = b?.onset ?? R.add(a?.onset ?? rat(0), rat(bars));
      if (!a || !b || !R.eq(R.add(a.onset, rat(bars)), b.onset) || !R.eq(a.event.dur, b.event.dur))
        return bad(`Keep the first tune's rhythm and rests in bar ${R.floor(at) + 1}`, at);
      if (mod12(shift) !== mod12(move) || b.midi - a.midi !== shift)
        return bad(`In bar ${R.floor(at) + 1}, keep the same numbers and let the scale move the tune`, at);
    }
    return result(
      true,
      `The tune moves from ${key.tonic} to ${repeat.tonic} with its rhythm intact`,
      ctx,
      ref,
      undefined,
      1,
    );
  }
  return result(true, `The tune moves among the notes of ${key.tonic} ${key.mode}`, ctx, ref, undefined, 1);
};

// Two four-bar phrases over I IV I V | I IV V I. Hear the last note over its chord, even if it
// started in the bar before. The answer can change rhythm, register and everything after its opening.
const questionAnswer: CorrectionRule = (n, ctx, p) => {
  const ref = str(p, "track", "mel");
  const events = notes(n, ref);
  if (!events.length) return missing(ctx, ref);
  const key = ctx.key ?? { tonic: "C", mode: "major" };
  const pcs: readonly number[] = scalePcs(key);
  const bad = (detail: string, at: Rat) => result(false, detail, ctx, ref, at);
  // In a two-voice answer the handoff and the opening have independent rules and skill scores.
  const endingOnly = p.endingOnly === true;
  const opening: number[] = [];
  for (const start of endingOnly ? [4] : [0, 4]) {
    const phrase = melodyLine(inCycles(events, start, start + 4));
    const name = start === 0 ? "question" : "answer";
    if (endingOnly) {
      if (new Set(phrase.map((e) => mod12(e.midi))).size < 2)
        return bad("Lead into the last note from another note of the answer", rat(7));
    } else if (p.openingBars === 2) {
      // U09 expands the opening to two bars. Allow a literal echo or a single
      // transposition, including the unequal steps of a diatonic sequence.
      const call = melodyLine(inCycles(events, 0, 2));
      if (start === 0) {
        if (
          new Set(call.map((e) => R.floor(e.onset))).size < 2 ||
          new Set(call.map((e) => mod12(e.midi))).size < 2
        )
          return bad(
            "Give bars 1 and 2 a little tune to repeat, with a note in each and a change of pitch",
            rat(0),
          );
      } else {
        const answer = melodyLine(inCycles(events, 4, 6));
        if (
          answer.length !== call.length ||
          !call.every((e, i) => answer[i] && R.eq(R.add(e.onset, rat(4)), answer[i].onset))
        )
          return bad("Start bars 5 and 6 with the same rhythm as bars 1 and 2. Count the rests too", rat(4));
        const first = (answer[0] as (typeof call)[number]).midi - (call[0] as (typeof call)[number]).midi;
        const byStep =
          Math.abs(first) <= 2 &&
          call.every((e, i) => {
            const copy = answer[i] as typeof e;
            const delta = copy.midi - e.midi;
            return (
              delta === first ||
              (Math.sign(delta) === Math.sign(first) &&
                Math.abs(delta) <= 2 &&
                pcs.includes(mod12(e.midi)) &&
                pcs.includes(mod12(copy.midi)))
            );
          });
        if (!byStep)
          return bad(
            "Repeat the opening pitches in bars 5 and 6 or shift every note one step in the same direction",
            rat(4),
          );
      }
    } else {
      if (!phrase[0] || R.floor(phrase[0].onset) !== start)
        return bad(`Begin the ${name} in bar ${start + 1}`, rat(start));
      if (!phrase[1] || R.floor(phrase[1].onset) >= start + 3)
        return bad(`Give the ${name} two opening notes before bar ${start + 4}`, rat(start));
      for (const [i, note] of phrase.slice(0, 2).entries()) {
        if (start === 0) opening.push(mod12(note.midi));
        else if (mod12(note.midi) !== opening[i])
          return bad("Bring back the first two notes of the question in order, in any octave", note.onset);
      }
    }
    const last = phrase.at(-1);
    if (!last || !R.lt(rat(start + 3), R.add(last.onset, last.dur)))
      return bad(`Play or hold the last note of the ${name} into bar ${start + 4}`, rat(start + 3));
    const degree = pcs.indexOf(mod12(last.midi)) + 1;
    if (start === 0 && ![2, 5, 7].includes(degree))
      return bad("Leave the question open on degree 2, 5 or 7 over V in bar 4", last.onset);
    if (start === 4 && degree !== 1)
      return bad("Bring the answer home to degree 1 over I in bar 8", last.onset);
  }
  return result(
    true,
    endingOnly
      ? "The answer comes home in bar 8"
      : "The same opening leads to an open question and a return home",
    ctx,
    ref,
    undefined,
    1,
  );
};

export function oak2PitchRules(_deps: CorrectionDeps): Record<string, CorrectionRule> {
  return {
    "same-shape": sameShape,
    "bass-names-chord": bassNamesChord,
    "inverted-copy": invertedCopy,
    "rotated-copy": rotatedCopy,
    "time-shifted": timeShifted,
    "gap-fill": gapFill,
    "scale-line": scaleLine,
    "question-answer": questionAnswer,
  };
}
