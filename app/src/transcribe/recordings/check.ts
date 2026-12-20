import type { Transcription } from "@oak/api";
import { type MeterId, type NEvent, R } from "@oak/content-kit";
import { barSeconds, METERS, pcOf } from "@oak/theory";
import { countedMeter } from "../../lib/meter.ts";
import { type Difference, matchDifference, sameNote, soundingEvents } from "../../listen/write/compare.ts";
import { pitchPair } from "../../listen/write/pitch-pair.ts";
import { layerOfTrack } from "../song.ts";
import { stimulusCode } from "../stimulus-code.ts";
import type { Recording, Voice } from "./catalog.ts";

type Count = Pick<Transcription, "meter" | "bpm" | "downbeatS" | "settings">;

/** Match against one written count. A reinterpretation can put every bar line in
 * the right place. Keep that distinct from drifting away over the performance. */
export function countCue(r: Recording, guess: Count) {
  const { meter, bpm, downbeatS } = guess;
  if (!meter || !bpm)
    return "Choose a meter and tap the beat or type a tempo in Bars. Then mark where bar 1 starts.";
  if (downbeatS === null)
    return "Mark the start of the first bar on the recording. Try listening from the very beginning.";
  const actual = barSeconds(r.bpm, r.meter);
  const proposed = barSeconds(bpm, meter);
  const close = Math.abs(proposed / actual - 1) <= 0.02;
  const aligned = downbeatS <= 0.1;
  if (!aligned)
    return "You’ve left a lead-in. Is the first strong beat earlier? Listen for the very first low sound.";
  if (close && r.meter !== meter)
    return "Your bars line up. Oak groups the beats differently. Compare the small steps between the strong ones.";
  if (close) {
    if (Math.abs(bpm - r.bpm) < 0.05) {
      if (downbeatS <= 0.035) {
        if (countedMeter(meter, guess.settings?.countGrouping) !== METERS[meter])
          return "Your bars line up. Oak accents different ticks. Listen to the low notes as you try each grouping.";
        return "Your count lines up with the whole recording, including the meter.";
      }
      return "Your meter and tempo match. The first beat marker is a little late. Try bringing just the marker back to the start.";
    }
    return proposed > actual
      ? "Your meter fits. Your tempo is close. Listen for the click falling behind near the end."
      : "Your meter fits. Your tempo is close. Listen for the click getting ahead near the end.";
  }
  if (r.meter === meter)
    return proposed > actual
      ? "Your meter fits. The grid falls behind the music. Try a faster pulse."
      : "Your meter fits. The grid runs ahead of the music. Try a slower pulse.";
  if (Math.abs(bpm / r.bpm - 1) <= 0.02)
    return "Your taps match the pulse. Listen for how many of those beats fit before the accent returns.";
  if ([0.5, 2].some((factor) => Math.abs(proposed / actual - factor) < 0.04))
    return "Two of one count fit into the other. Try halving or doubling the taps, or changing the number of beats you group.";
  return "The bar lines drift. Tap through a held note, then listen for where the next group begins.";
}

export function keyCue(r: Recording, guess: Transcription["key"]) {
  if (!guess) return "Set a home note and mode under Key. Try the final low note first.";
  if (pcOf(r.key.tonic) !== pcOf(guess.tonic))
    return "Try another home note. The melody and bass can start on different notes. Loop the ending and try each against the low sound.";
  if (guess.mode !== r.key.mode)
    return "Your home note fits. Listen for the third above it. Try a major and a minor chord over the ending.";
  return "Your home note and mode match the written key. Where does the tune pull away from home?";
}

export function partOf(events: readonly NEvent[], voice: Voice) {
  const role = events.filter((e) => layerOfTrack(e.track) === voice);
  if (role.length) return role;
  const candidates = events.filter((e) => (voice === "drums" ? e.midi === null : e.midi !== null));
  const unnamed = candidates.filter((e) => layerOfTrack(e.track) === "other");
  return new Set(unnamed.map((e) => e.track)).size === 1 ? unnamed : [];
}

export type Focus = "opening" | "firstStarts" | "notes" | "starts" | "jumps" | "lower" | "upper";
export function isOutsideVoice(focus: Focus): focus is "lower" | "upper" {
  return focus === "lower" || focus === "upper";
}

/** Pick by pitch at each attack rather than by track order. This also lets a
 * single-note draft stand in for just one voice while learning a dyad. */
function chordLine(events: NEvent[], focus: Focus) {
  if (!isOutsideVoice(focus)) return events;
  const line: NEvent[] = [];
  for (const note of soundingEvents(events)) {
    if (note.midi === null) throw Error("Use pitched notes for the chord. Try a keys: line with note(…).");
    const last = line.at(-1);
    if (!last || !R.eq(last.onset, note.onset)) line.push(note);
    else if (focus === "lower" ? note.midi < Number(last.midi) : note.midi > Number(last.midi))
      line[line.length - 1] = note;
  }
  return line;
}

/** Count each simultaneous attack once. An even, short tone makes the two
 * rhythms audible without letting a chord's size, register or release decide. */
function starts(events: NEvent[]): NEvent[] {
  return soundingEvents(events).flatMap((e, i, a): NEvent[] => {
    const prev = a[i - 1];
    if (prev && R.eq(e.onset, prev.onset)) return [];
    return [
      {
        id: e.id,
        track: e.track,
        midi: 72,
        onset: e.onset,
        dur: [1, 32],
        gain: 0.5,
        s: "triangle",
        pitchSource: e.pitchSource,
        locs: [],
      },
    ];
  });
}

/** Use the very same transformations for feedback and sound. Align a whole
 * line once, before choosing a bar. A fresh anchor per bar could hide a leap. */
export function comparisonLines(
  original: readonly NEvent[],
  draft: readonly NEvent[],
  voice: Voice,
  focus: Focus,
) {
  const source = partOf(original, voice);
  const mine = partOf(draft, voice);
  if (!mine.length) throw Error(`Name your line ${voice}: so Oak can compare just this part.`);
  if (focus === "firstStarts") {
    return { source: starts(source).slice(0, 2), mine: starts(mine).slice(0, 2) };
  }
  if (focus === "starts") return { source: starts(source), mine: starts(mine) };
  if (isOutsideVoice(focus)) return { source: chordLine(source, focus), mine: chordLine(mine, focus) };
  if (focus === "jumps") {
    const target = soundingEvents(source)[0]?.midi;
    const notes = soundingEvents(mine);
    const anchor = notes[0]?.midi;
    if (
      voice === "drums" ||
      voice === "chords" ||
      target == null ||
      anchor == null ||
      notes.some((e, i) => e.midi === null || (i > 0 && R.eq(e.onset, (notes[i - 1] as NEvent).onset)))
    )
      throw Error("Use one pitched line for jumps. For chords, compare the starts or all the notes.");
    const shift = target - anchor;
    return { source, mine: notes.map((e) => ({ ...e, midi: Number(e.midi) + shift })) };
  }
  return { source, mine };
}

/** A stepping stone between hearing one jump and writing a full part.
 * Compare the two audible pitches, including repeats, even before the
 * learner has found a meter. Keep the real attacks for the editor. */
function firstTwo(source: NEvent[], mine: NEvent[]): Difference | null {
  const target = soundingEvents(source).slice(0, 2);
  const draft = soundingEvents(mine).slice(0, 3);
  if (
    target.length < 2 ||
    draft.some((note, i) => {
      const previous = draft[i - 1];
      return note.midi === null || (previous && R.eq(note.onset, previous.onset));
    })
  )
    throw Error("Try a single line with one pitch at a time for the opening.");
  for (const [i, goal] of target.entries()) {
    const tried = draft[i];
    const at = R.toNum(goal.onset);
    if (!tried)
      return {
        issue: "missing",
        at,
        cue: i ? "The first pitch matches. Add a second sound." : "Try two notes on one line.",
      };
    if (sameNote(goal, tried)) continue;
    const distance = Number(tried.midi) - Number(goal.midi);
    const start = i ? "The first pitch matches. Listen to the second." : "Listen to the first pitch.";
    const hint =
      Math.abs(distance) >= 11.75 && Math.abs(distance % 12) < 0.25
        ? "The name fits. Check the octave."
        : `Your note is ${distance > 0 ? "higher" : "lower"}.`;
    return { issue: "pitch", at, draftId: tried.id, cue: `${start} ${hint}` };
  }
  return null;
}

export function checkPart(
  r: Recording,
  original: readonly NEvent[],
  draft: readonly NEvent[],
  voice: Voice,
  focus: Focus = "notes",
) {
  const { source, mine } = comparisonLines(original, draft, voice, focus);
  if (focus === "opening") {
    if (voice !== "melody" && voice !== "bass") throw Error("Choose melody or bass for the opening.");
    return { source, mine, difference: firstTwo(source, mine) };
  }
  const difference = matchDifference(
    source,
    mine,
    undefined,
    r.meter,
    (focus === "notes" || isOutsideVoice(focus)) && voice !== "drums",
  );
  if (focus === "jumps" && difference?.issue === "pitch") {
    const at = difference.at;
    const nearest = (events: NEvent[]) =>
      soundingEvents(events).sort(
        (a, b) => Math.abs(R.toNum(a.onset) - at) - Math.abs(R.toNum(b.onset) - at),
      )[0];
    const distance = Number(nearest(mine)?.midi) - Number(nearest(source)?.midi);
    const higher = distance > 0;
    difference.cue =
      Math.abs(distance) >= 12 && distance % 12 === 0
        ? "The notes began together. Here the two lines are an octave apart. Listen for the size of the leap."
        : `From the same first note, your line reaches ${higher ? "higher" : "lower"} here. Try moving only this note ${higher ? "down" : "up"}, then listen again.`;
  }
  return { source, mine, difference };
}

/** First try the same short piano comparison as Write by ear. A chord,
 * an early/late attack or a later mistake needs the surrounding music. */
export function openingPair(result: ReturnType<typeof checkPart>, voice: Voice, focus: Focus, shift = 0) {
  const { source, mine, difference } = result;
  if (
    (focus !== "notes" && focus !== "opening") ||
    difference?.issue !== "pitch" ||
    (voice !== "bass" && voice !== "melody")
  )
    return null;
  const raised = voice === "bass";
  const move = (note: NEvent) => ({ ...note, midi: Number(note.midi) + shift + (raised ? 12 : 0) });
  if (focus === "opening") {
    const both = (notes: NEvent[]) => soundingEvents(notes).slice(0, 2).map(move);
    const clip = pitchPair(both(source), both(mine), difference);
    return clip ? { ...clip, raised } : null;
  }
  const opening = (notes: NEvent[]) => {
    const [note, second] = soundingEvents(notes);
    if (!note || note.midi === null || (second && R.eq(note.onset, second.onset))) return null;
    return move(note);
  };
  const a = opening(source);
  const b = opening(mine);
  if (!a || !b || !R.eq(a.onset, b.onset) || b.id !== difference.draftId) return null;
  const pair = pitchPair([a], [b], difference);
  return pair ? { ...pair, raised } : null;
}

export function practiceQuestion(voice: Voice, focus: Focus, bar: number, reason: string) {
  if (focus === "opening")
    return `I’m finding the first two ${voice} pitches by ear before I work on the rhythm. Oak says “${reason}” Suggest one way to test this in Strudel. Leave the notes for me to find.`;
  const task =
    focus === "jumps"
      ? "the size and direction of the jumps"
      : focus === "firstStarts"
        ? "when the first two notes start"
        : focus === "starts"
          ? "the timing of attacks"
          : isOutsideVoice(focus)
            ? `the ${focus} voice in the chords`
            : voice === "drums"
              ? "the drum sounds and attacks"
              : "the pitches, starts and holds";
  return `I’m working out the ${voice} by ear. I’m checking ${task} in bar ${bar}. Oak’s self-check says “${reason}” Give me one listening experiment I can try in Strudel and a question about what changed. Leave the notes for me to find.`;
}

export type Clip = "isolate" | "return" | "compare" | "follow";

export function beatPair(first: number, meter: MeterId) {
  const beats = METERS[meter].unitsPerBar;
  const bar = Math.floor(first / beats) + 1;
  const beat = (first % beats) + 1;
  return beat === beats
    ? `Bar ${bar} beat ${beat} → bar ${bar + 1} beat 1`
    : `Bar ${bar} · beats ${beat} and ${beat + 1}`;
}

/** Give the ear a short memory window. Both sides start on the same beat, even
 * with a rest or a tie across it. Each two-beat fragment is one preview cycle,
 * so a listener can see the switch to their own draft on the second downbeat.
 * A quiet pulse makes an empty side countable. */
export function twoBeatClip(
  r: Recording,
  result: ReturnType<typeof checkPart>,
  shift: number,
  onlyHold = false,
) {
  const { source, mine, difference: diff } = result;
  if (!diff) return null;
  const beats = METERS[r.meter].unitsPerBar;
  const note = mine.find((e) => e.id === diff.draftId);
  let at = diff.at;
  const ref =
    diff.issue === "length" && note
      ? source.find((e) => e.midi === note.midi && Math.abs(R.toNum(e.onset) - diff.at) < 0.02)
      : undefined;
  if (onlyHold && (!ref || !note || note.midi === null)) return null;
  if (ref && note) at += R.toNum(R.min(ref.clipDur ?? ref.dur, note.clipDur ?? note.dur));
  const beat = Math.floor(at * beats + 1e-6);
  const first = Math.max(0, Math.min(r.bars * beats - 2, beat - (diff.issue === "late" ? 0 : 1)));
  function fragment(events: readonly NEvent[], side: number) {
    return soundingEvents(events).flatMap((e, index): NEvent[] => {
      const start = R.sub(R.mul(e.onset, [beats, 1]), [first, 1]);
      const end = R.min([2, 1], R.add(start, R.mul(e.clipDur ?? e.dur, [beats, 1])));
      const from = R.max([0, 1], start);
      if (!R.lt(from, end) || (R.lt(start, [0, 1]) && e.midi === null)) return [];
      const timing = { onset: R.add([side, 1], R.div(from, [2, 1])), dur: R.div(R.sub(end, from), [2, 1]) };
      if (e.midi === null) return [{ ...e, ...timing, clipDur: timing.dur }];
      // Different durations inside a chord must stay independent.
      return [
        {
          ...timing,
          id: e.id,
          track: `line${index}`,
          midi: onlyHold ? 67 : e.midi + shift,
          s: "triangle",
          gain: 0.46,
          pitchSource: e.pitchSource,
          locs: [],
        },
      ];
    });
  }
  const a = fragment(onlyHold && ref ? [ref] : source, 0),
    b = fragment(onlyHold && note ? [note] : mine, 1);
  // Mark the small divisions as well as the beat when listening only for
  // the release. Both sides use one tone, independent of transpose.
  const unit = METERS[r.meter].tempoUnit;
  const count =
    !onlyHold || unit === "eighth"
      ? 'pulse: s("rim rim").gain("0.18 0.11")'
      : unit === "dottedQuarter"
        ? 'pulse: s("rim*3 rim*3").gain("[0.18 0.07 0.07] [0.13 0.07 0.07]")'
        : 'pulse: s("rim*2 rim*2").gain("[0.18 0.07] [0.13 0.07]")';
  return {
    code: [count, stimulusCode([...a, ...b], 2).code].join("\n"),
    bars: 2,
    meter: "2/4" as const,
    sourceSilent: !a.length,
    draftSilent: !b.length,
    first,
  };
}

/** Clips use the same heard register as the player. For A/B only, substitute a
 * single neutral sound for both pitched parts, to separate timbre from pitch. */
export function earClip(
  original: readonly NEvent[],
  voice: Voice,
  startBar: number,
  barCount: number,
  shift: number,
  type: Clip,
  draft: readonly NEvent[] = [],
  focus: Focus = "notes",
) {
  const pair = type === "compare" ? comparisonLines(original, draft, voice, focus) : null;
  // Some bass lines play just once per bar. Include both starts on both
  // sides, even if a timing error selected bar two for the separate solo.
  const opening = pair && focus === "firstStarts" ? [...pair.source, ...pair.mine] : null;
  const first = opening ? 0 : startBar;
  const length = opening ? Math.floor(Math.max(0, ...opening.map((e) => R.toNum(e.onset)))) + 1 : barCount;
  function excerpt(events: readonly NEvent[], offset: number, neutral: boolean) {
    return events.flatMap((e): NEvent[] => {
      const end = R.sub([first + length, 1], e.onset);
      if (e.gain <= 0 || R.lt(e.onset, [first, 1]) || !R.lt([0, 1], end)) return [];
      const timing = { onset: R.add(e.onset, [offset - first, 1]), dur: R.min(end, e.clipDur ?? e.dur) };
      const value = e.midi === null ? null : e.midi + shift;
      if (neutral && value !== null) {
        return [
          {
            id: e.id,
            ...timing,
            track: "line",
            midi: value,
            s: "triangle",
            gain: 0.48,
            pitchSource: e.pitchSource,
            locs: [],
          },
        ];
      }
      return [{ ...e, ...timing, clipDur: timing.dur, midi: value }];
    });
  }
  const line = pair?.source ?? chordLine(partOf(original, voice), focus);
  const a = excerpt(line, 0, type === "compare");
  // Keep the chosen line at its recorded level. Only the other players
  // change, so the learner can keep tapping the same entrances by ear.
  if (type === "follow") {
    if (!a.length) throw Error("No sounds from this part here. Choose another bar.");
    const foreground = new Set(line);
    // Give quiet hi-hats a smaller cut so the offbeats remain audible.
    const quiet = original.map((e) =>
      foreground.has(e) ? e : { ...e, gain: e.gain * (e.midi === null ? 0.5 : 0.25) },
    );
    const music = [...a, ...excerpt(quiet, length, false), ...excerpt(original, length * 2, false)];
    return {
      bars: length * 3,
      code: stimulusCode(music, length * 3).code,
      sourceSilent: false,
      draftSilent: false,
    };
  }
  // Separate the two pairs of taps so the gap cannot be mistaken for part of the rhythm.
  const replyAt = opening ? length + 1 : length;
  const b =
    type === "return" ? excerpt(original, length, false) : pair ? excerpt(pair.mine, replyAt, true) : [];
  const bars = type === "isolate" ? length : length + replyAt;
  if (!a.length && !b.length) throw Error("No sounds from this part here. Choose another bar.");
  return {
    bars,
    replyAt,
    code: stimulusCode([...a, ...b], bars).code,
    sourceSilent: !a.length,
    draftSilent: !b.length,
  };
}
