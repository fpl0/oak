import type { MeterId, NEvent, Rat } from "@oak/content-kit";
import {
  type EvalSuccess,
  instrumentMidi,
  normalize,
  SILENT_GAIN,
  samplePlaybackRate,
  toNEvent,
} from "@oak/grader";
import { METERS } from "@oak/theory";
import type { WritingStudy } from "./types.ts";

type Detail = WritingStudy["detail"];

/** Remove silent layers before the normalizer calculates the masking
 * threshold. An idle sampler must not drown out an audible quiet voice. */
export function phraseEvents(result: EvalSuccess, meter: MeterId) {
  const events = result.events.filter(
    (e) => (e.clip ?? 1) > 0 && (e.controls?.speed !== 0 || samplePlaybackRate(toNEvent(e)) > 0),
  );
  return normalize({ ...result, events }, { meter }).all;
}

export function matchFocus(study: WritingStudy, holds = false) {
  const notes = study.starter.includes("note(");
  const detail = study.detail;
  const focus = notes ? ["pitches", "note starts"] : ["drum sounds", "hit times"];
  if (detail === "gain") focus.push("accents");
  if (detail === "cutoff") focus.push("filter settings");
  if (detail === "room") focus.push("reverb");
  if (detail === "length" || holds) focus.push("note lengths");
  const criteria = `${focus.slice(0, -1).join(", ")} and ${focus.at(-1)}`;
  return {
    criteria,
    summary: `Matched ${criteria}.`,
    offerHolds: notes && detail !== "length" && !holds,
  };
}

/** For a single voice, listen only for the starts of notes. Give both
 * patterns one neutral pitch. This keeps the original event IDs, silences,
 * meter tolerance and timing cues. A doubled attack is still extra. */
export function rhythmDifference(
  reference: readonly NEvent[],
  response: readonly NEvent[],
  meter: MeterId,
): Difference | null {
  const tap = ({ id, track, onset, dur, gain, locs }: NEvent): NEvent => ({
    id,
    track,
    onset,
    dur,
    gain,
    locs,
    midi: 60,
    pitchSource: "note-num",
  });
  return firstDifference(
    reference.filter(sounds).map(tap),
    response.filter(sounds).map(tap),
    undefined,
    meter,
  );
}

/** A second pass on phrasing keeps all the first pass's criteria. */
export function matchDifference(
  reference: readonly NEvent[],
  response: readonly NEvent[],
  detail: Detail,
  meter: MeterId,
  holds: boolean,
) {
  if (detail === "cutoff" || detail === "room" || detail === "gain") {
    // Don't send a learner chasing the sound of a wrong pitch. Check all
    // entrances and notes before comparing accents, brightness or tails.
    const notes = firstDifference(reference, response, undefined, meter);
    if (notes) return notes;
    const colour = firstDifference(reference, response, detail, meter, false, true);
    if (colour)
      return {
        ...colour,
        cue: `${detail === "gain" ? "The drum sounds and hit times match." : "All the pitches and note starts match."} ${colour.cue}`,
      };
  } else {
    const notes = firstDifference(reference, response, detail, meter);
    if (notes) return notes;
  }
  return holds && detail !== "length" ? firstDifference(reference, response, "length", meter) : null;
}

type Issue = "silent" | "late" | "early" | "missing" | "extra" | "pitch" | "drum" | NonNullable<Detail>;
export interface Difference {
  /** The sounding event in the learner’s code, if a particular one needs attention. */
  draftId?: string;
  /** A short hold can take time from immediately following rests. */
  extendHold?: true;
  issue: Issue;
  /** In cycles, starting at zero. */
  at: number;
  cue: string;
}

const time = ([n, d]: Rat) => n / d;
const start = (e: NEvent) => time(e.onset);

const sounds = (e: NEvent) =>
  e.gain > SILENT_GAIN && time(e.clipDur ?? e.dur) > 0 && samplePlaybackRate(e) > 0;
export const soundingEvents = (events: readonly NEvent[]) =>
  events.filter(sounds).sort((a, b) => start(a) - start(b));
export const eventPitch = instrumentMidi;

/** Match aliases such as sd and snare. A broad tom or percussion role
 * alone does not make two different instruments sound alike. */
function drumSound(e: NEvent) {
  if (e.drum === "tom" || e.drum === "perc" || e.s === "brush") return e.s?.split("_").at(-1) ?? e.drum;
  return e.drum ?? e.s;
}

export function sameNote(a: NEvent, b: NEvent): boolean {
  const x = eventPitch(a);
  const y = eventPitch(b);
  if (x === null || y === null) return x === y && drumSound(a) === drumSound(b);
  return Math.abs(x - y) < 0.25;
}

/** Identify a single unmatched voice while the whole chord is still available.
 * The notes either side give the ear landmarks, even in a different Strudel order. */
function chordCue(target: NEvent[], response: NEvent[], at: number): Difference | null {
  if ([...target, ...response].some((e) => eventPitch(e) === null)) return null;
  const expected = target.sort((a, b) => Number(eventPitch(a)) - Number(eventPitch(b)));
  const played = response.slice().sort((a, b) => Number(eventPitch(a)) - Number(eventPitch(b)));
  const absent = expected.filter((note) => {
    const match = response.findIndex((e) => sameNote(e, note));
    if (match < 0) return true;
    response.splice(match, 1);
    return false;
  });
  if (!absent.length && response.length === 1)
    return {
      issue: "extra",
      draftId: (response[0] as NEvent).id,
      at,
      cue: "All the chord notes are there. Yours adds one more sound here. Try taking one voice out at a time.",
    };
  if (absent.length !== 1 || response.length > 1) return null;
  const voice = absent[0] === expected[0] ? "lowest" : absent[0] === expected.at(-1) ? "highest" : "inner";
  const wrong = response[0];
  if (wrong) {
    const position = wrong === played[0] ? "lowest" : wrong === played.at(-1) ? "highest" : "inner";
    if (position !== voice) {
      // A matched note need not hold the same position in both chords.
      const crossed =
        expected.length === 2
          ? `Your ${voice} note matches the recording’s ${position} note. Keep it.`
          : "Keep the other pitches.";
      return {
        issue: "pitch",
        at,
        draftId: wrong.id,
        cue: `${crossed} Move your ${position} note and listen for the recording’s ${voice} voice.`,
      };
    }
  }
  const anchor =
    voice === "inner"
      ? "The two outside pitches match."
      : expected.length > 2
        ? "The other pitches match."
        : voice === "lowest"
          ? "The higher pitch matches."
          : "The lower pitch matches.";
  const action = response.length ? "Compare" : "Listen for";
  return {
    issue: response.length ? "pitch" : "missing",
    ...(response[0] ? { draftId: response[0].id } : {}),
    at,
    cue: `${anchor} ${action} the ${voice} voice. Follow it through the recording, then try it against the notes you found.`,
  };
}

function nuance(
  target: NEvent,
  answer: NEvent,
  detail: Detail,
  tolerance: number,
  next: NEvent | undefined,
  meter: MeterId,
  matchColour: boolean,
): Difference | null {
  const at = start(target);
  if (detail === "length") {
    const d = time(target.clipDur ?? target.dur) - time(answer.clipDur ?? answer.dur);
    if (Math.abs(d) > tolerance) {
      const end = at + time(target.clipDur ?? target.dur);
      const lead = d > 0 ? "Yours ends sooner." : "Yours holds on longer.";
      const count = (t: number) => {
        const label = where(t, meter);
        return Math.floor(at) === Math.floor(t + 1e-8)
          ? label.slice(label.indexOf(" · ") + 3)
          : label.replace(" · ", ", ").toLowerCase();
      };
      const cue =
        next && Math.abs(start(next) - end) <= tolerance
          ? `The recording goes straight to the next note. Tap the change at ${count(start(next))}.`
          : next && start(next) > end + tolerance
            ? `Tap the start of the rest at ${count(end)}. The next note comes in at ${count(start(next))}.`
            : `Hold a finger down with the recording and lift it ${Math.abs(end - Math.round(end)) < 1e-6 ? "at the bar line" : `at ${count(end)}`}.`;
      return { issue: detail, at, cue: `${lead} ${cue}`, ...(d > 0 && { extendHold: true as const }) };
    }
  }
  if (detail === "gain" && Math.abs(answer.gain - target.gain) > 0.12)
    return {
      issue: detail,
      at,
      cue:
        answer.gain > target.gain
          ? "Your hit is louder here. Try a lighter touch with gain."
          : "Your hit is quieter here. Bring out this accent with gain.",
    };
  if (detail === "cutoff" || detail === "room") {
    const read = (e: NEvent) => Number(e.controls?.[detail] ?? (detail === "room" ? 0 : 20000));
    const a = read(answer),
      t = read(target);
    // A1 asks for a muffled/bright pattern. Compare in ratios for the ear
    // exercise. A smaller intentional change can still matter in a reply.
    const differs =
      detail === "room"
        ? Math.abs(a - t) > 0.13
        : matchColour
          ? a < t / 1.6 || a > t * 1.6
          : Math.abs(a - t) > t * 0.25;
    if (!Number.isFinite(a) || differs)
      return {
        issue: detail,
        at,
        cue:
          detail === "room"
            ? a > t
              ? "Your sound leaves a longer trail. Try less room."
              : "Your sound is drier. Listen to the space after the note."
            : a > t
              ? "Yours is brighter. Try lowering the filter cutoff."
              : "Yours is darker. Open the filter a little.",
      };
  }
  return null;
}

/** Compare unison layers at the same attack in a consistent order. Reversing
 * two stacked voices must not swap their accents or holds on the check. */
function ordered(events: readonly NEvent[], detail: Detail) {
  const value = (e: NEvent) => {
    if (detail === "length") return time(e.clipDur ?? e.dur);
    if (detail === "gain") return e.gain;
    if (detail === "room" || detail === "cutoff")
      return Number(e.controls?.[detail] ?? (detail === "room" ? 0 : 20_000));
    return 0;
  };
  return events
    .filter(sounds)
    .sort(
      (a, b) => start(a) - start(b) || Number(eventPitch(a)) - Number(eventPitch(b)) || value(a) - value(b),
    );
}

/** Compare what sounds, independent of labels, how a chord is ordered, or how the pattern is written.
 * Keep the first meaningful location. A learner can repair it by ear without seeing the solution. */
export function firstDifference(
  reference: readonly NEvent[],
  response: readonly NEvent[],
  detail?: Detail,
  meter: MeterId = "4/4",
  markRelease = false,
  matchColour = false,
): Difference | null {
  // Keep the 4/4 tolerance of one twenty-fourth of a beat in every meter.
  const tolerance = 1 / (24 * METERS[meter].unitsPerBar);
  const target = ordered(reference, detail);
  const mine = ordered(response, detail);
  if (!target.length) throw Error("The reference part is silent. Choose another take.");
  if (!mine.length)
    return {
      issue: "silent",
      at: start(target[0] as NEvent),
      cue: "Your part is silent. Try just the first sound. Use ~ for any space before it.",
    };
  for (const [i, note] of target.entries()) {
    const at = start(note);
    const head = mine[0];
    const missing: Difference = {
      issue: "missing",
      at,
      cue: "There’s a sound in the recording that’s missing from your part. Solo it and tap where it starts.",
    };
    if (!head) return missing;
    const early = start(head) < at - tolerance;
    if (early || start(head) > at + tolerance) {
      // If the next attack aligns, an extra or skipped event is more useful than "late".
      if (early && mine.some((e) => Math.abs(start(e) - at) <= tolerance && sameNote(note, e)))
        return {
          issue: "extra",
          draftId: head.id,
          at: start(head),
          cue: "Your part adds a sound here. Count the space leading up to the next attack.",
        };
      if (
        !early &&
        target.slice(i + 1).some((e) => Math.abs(start(e) - start(head)) <= tolerance && sameNote(e, head))
      )
        return missing;
      if (sameNote(note, head) && Math.abs(start(head) - at) < 0.5)
        return {
          issue: early ? "early" : "late",
          draftId: head.id,
          at,
          cue: early
            ? "Yours arrives early. Count a little more space before the sound."
            : "Yours arrives late. Tap with the recording, then move your note toward that tap.",
        };
      return early
        ? {
            issue: "extra",
            draftId: head.id,
            at: start(head),
            cue: "You play where the recording leaves space. Try a rest here.",
          }
        : missing;
    }
    const next = target[i + 1];
    if (next && start(next) === at && (!i || start(target[i - 1] as NEvent) !== at)) {
      const difference = chordCue(
        target.filter((e) => start(e) === at),
        mine.filter((e) => Math.abs(start(e) - at) <= tolerance),
        at,
      );
      if (difference) return difference;
    }
    const match = mine.findIndex((e) => Math.abs(start(e) - at) <= tolerance && sameNote(note, e));
    if (match < 0) {
      const expected = eventPitch(note);
      const played = eventPitch(head);
      if (expected === null || played === null)
        return {
          issue: "drum",
          draftId: head.id,
          at,
          cue: "The attack is in place. Compare the sound itself. Is it a thump, a clap, a tick or a pitched note?",
        };
      const tones = mine.filter((e) => Math.abs(start(e) - at) <= tolerance);
      const later = target.slice(i + 1).filter((e) => Math.abs(start(e) - at) <= tolerance);
      if (tones.every((e) => later.some((t) => sameNote(t, e))))
        return {
          ...missing,
          cue: "Listen for one more note sounding with the others here. Pick out the notes from the bottom up.",
        };
      const chord = tones.length > 1 || later.length > 0;
      const distance = played - expected;
      return {
        issue: "pitch",
        ...(chord ? {} : { draftId: head.id }),
        at,
        cue: chord
          ? "The chord starts in the right place. Compare its lowest note, then work up one voice at a time."
          : Math.abs(distance) >= 11.75 && Math.abs(distance - 12 * Math.round(distance / 12)) < 0.25
            ? "The note name fits. Listen for the octave."
            : distance > 0
              ? "Your note is higher. Replay the recording, then step down from yours."
              : "Your note is lower. Replay the recording, then step up from yours.",
      };
    }
    const hit = mine.splice(match, 1)[0] as NEvent;
    const nextAttack =
      detail === "length" && next && start(next) === at ? target.find((e) => start(e) > at) : next;
    const difference = nuance(note, hit, detail, tolerance, nextAttack, meter, matchColour);
    if (difference) {
      // In an original reply the audible change is the earlier release, which can
      // be several beats after the attack. Keep the attack for error correction.
      if (markRelease && difference.issue === "length")
        return {
          ...difference,
          at: Math.min(at + time(note.clipDur ?? note.dur), start(hit) + time(hit.clipDur ?? hit.dur)),
        };
      return { ...difference, draftId: hit.id };
    }
  }
  const last = mine[0];
  return last
    ? {
        issue: "extra",
        draftId: last.id,
        at: start(last),
        cue: "Your part adds a sound here. Hear how much space the recording leaves.",
      }
    : null;
}

// A reply is a musical choice. Its differences invite a comparison, never a correction.
const reflection: Record<Issue, string> = {
  silent: "Where could a single note answer the first line?",
  late: "The reply holds back here. Does the extra space change where you feel the beat?",
  early: "The reply comes in sooner here. Can you tap the old beat against the new entrance?",
  missing: "The first line has a sound here that the reply leaves out. What can you hear through that space?",
  extra: "The reply adds a sound here. Listen for what it does to the next beat.",
  pitch: "The notes change here. Trace both versions and compare where they lead.",
  drum: "A different sound lands here. Does it draw your ear to a different beat?",
  gain: "An accent changes here. Which beat feels strongest in each version?",
  length: "A note changes length here. Does it touch the next note or leave space?",
  room: "The tail of the sound changes here. Which version feels closer?",
  cutoff: "The brightness changes here. Where does your ear go in each version?",
};

export function replyDifference(
  line: readonly NEvent[],
  reply: readonly NEvent[],
  detail?: Detail,
  meter: MeterId = "4/4",
): Difference | null {
  // Allow an expressive reply even to a study that checked only pitch and timing.
  // A drum pattern re-spelled as shorter slots can play the same samples.
  const tests: Detail[] = [detail, "gain", "room", "cutoff"];
  if (line.some((e) => sounds(e) && eventPitch(e) !== null)) tests.push("length");
  let first: Difference | null = null;
  for (const test of new Set(tests)) {
    let diff = firstDifference(line, reply, test, meter, true);
    // A correction points to the target. For a creative reply the first
    // audible change can be an earlier entrance, even in the previous bar.
    if (diff?.issue === "early") {
      const attack = reply.find((e) => e.id === diff?.draftId);
      if (attack) diff = { ...diff, at: start(attack) };
    }
    if (diff && (!first || diff.at < first.at)) first = diff;
  }
  if (!first) return null;
  const at = first.at;
  const held = line.filter(
    (e) => sounds(e) && eventPitch(e) !== null && start(e) < at && start(e) + time(e.clipDur ?? e.dur) > at,
  );
  const added = reply.some(
    (e) =>
      sounds(e) &&
      eventPitch(e) !== null &&
      Math.abs(start(e) - at) < 1e-6 &&
      !held.some((h) => sameNote(h, e)),
  );
  if (held.length > 1 && added && (first.issue === "extra" || first.issue === "length"))
    return {
      issue: "pitch",
      at,
      cue: "One voice moves while the chord holds. Which notes stay still around it?",
    };
  return { ...first, cue: reflection[first.issue] };
}

export function where(at: number, meter: MeterId = "4/4") {
  const m = METERS[meter];
  const pulse = Math.max(0, at) * m.unitsPerBar;
  const whole = Math.floor(pulse + 1e-9);
  const bar = Math.floor(whole / m.unitsPerBar);
  const beat = whole % m.unitsPerBar;
  const fraction = pulse - whole;
  if (m.tempoUnit === "dottedQuarter") {
    if (Math.abs(fraction - 1 / 3) < 0.02) return `Bar ${bar + 1} · ${beat + 1} la`;
    if (Math.abs(fraction - 2 / 3) < 0.02) return `Bar ${bar + 1} · ${beat + 1} li`;
  }
  if (m.tempoUnit === "eighth")
    return `Bar ${bar + 1} · ${fraction > 0.03 ? "after " : ""}eighth ${beat + 1}`;
  if (m.tempoUnit === "quarter") {
    if (Math.abs(fraction - 0.25) < 0.02) return `Bar ${bar + 1} · the “e” of ${beat + 1}`;
    if (Math.abs(fraction - 0.75) < 0.02) return `Bar ${bar + 1} · the “a” of ${beat + 1}`;
    if (Math.abs(fraction - 1 / 3) < 0.02) return `Bar ${bar + 1} · second triplet of beat ${beat + 1}`;
    if (Math.abs(fraction - 2 / 3) < 0.02) return `Bar ${bar + 1} · third triplet of beat ${beat + 1}`;
  }
  const point =
    Math.abs(fraction - 0.5) < 0.02
      ? `the “and” of ${beat + 1}`
      : fraction > 0.03
        ? `after beat ${beat + 1}`
        : `beat ${beat + 1}`;
  return `Bar ${bar + 1} · ${point}`;
}
