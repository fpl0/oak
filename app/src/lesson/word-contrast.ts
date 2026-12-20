import type { MeterId } from "@oak/content-kit";
import { tempoLine } from "@oak/theory";

export interface WordSound {
  code: string;
  bpm: number;
  meter: MeterId;
  bars: number;
  why: string;
  melody?: string;
}

export function wordPair(lesson: string, variant: number) {
  const tonic = [48, 53, 50, 55][variant] ?? 48;
  const sound = ["piano", "rhodes", "vibes", "piano"][variant] ?? "piano";
  const bpm = [96, 108, 88, 102][variant] ?? 96;
  const n = (offset: number) => tonic + offset;
  const chord = (...pitches: number[]) => `[${pitches.map(n).join(",")}]`;
  const line = (pattern: string, gain = 0.55) => `note("${pattern}").s("${sound}").gain(${gain})`;
  const keys = (...pitches: number[]) => `chords: ${line(chord(...pitches))}`;
  const home = chord(0, 4, 7),
    fifth = chord(7, 11, 14);
  const clip = (code: string, why: string, bars = 1, meter: MeterId = "4/4"): WordSound => ({
    code: `${tempoLine(bpm, meter)}\n${code}`,
    bpm,
    bars,
    meter,
    why,
  });
  // Keep the first high note audible above three simultaneous chord notes.
  // The after-answer solo must be the same performance with the chord muted.
  const voices = (a: string, b: string, why: string, bars = 1): WordSound => {
    const melody = `mel: ${line(b, 0.72)}${bars === 1 ? "" : `.slow(${bars})`}`;
    return {
      ...clip(`chords: ${line(a, 0.28)}\n${melody}`, why, bars),
      melody: `${tempoLine(bpm, "4/4")}\n${melody}`,
    };
  };
  const pair = (prompt: string, a: WordSound, b: WordSound, tryIt: string) => ({
    prompt,
    sounds: [a, b] as const,
    tryIt,
  });
  switch (lesson) {
    case "U01.L05":
      return pair(
        "Tap with the low drum. What note value do the hats play?",
        clip('kick: s("bd*4")\nhats: s("hh*4")', "One hat lands on each beat."),
        clip('kick: s("bd*4")\nhats: s("hh*8")', "Two even hat sounds fit inside each beat."),
        "Keep four kicks in a bar. Change only how many hats you hear between them.",
      );
    case "U01.L09":
      return pair(
        "The hats keep time. How does the groove change in bar two?",
        clip(
          'hats: s("hh*8")\ndrums: s("<[bd sd bd sd] [bd ~ sd ~]>")',
          "The snare moves from beats two and four to just beat three.",
          2,
        ),
        clip(
          'hats: s("hh*8")\ndrums: s("<[bd sd bd sd] [bd sd bd sd bd sd bd sd]>")',
          "The snare plays four times instead of twice in the second bar.",
          2,
        ),
        "Change the spacing of the snare in your second bar while the hats stay steady.",
      );
    case "U02.L03":
      return pair(
        "How far apart are these two notes?",
        clip(`mel: ${line(`${n(12)} ${n(13)}`)}`, "The second note is the very next key, black or white."),
        clip(`mel: ${line(`${n(12)} ${n(14)}`)}`, "There is one key between these pitches."),
        "In your own line, keep the first note and change how far the second one travels.",
      );
    case "U04.L03":
      return pair(
        "How does the first pair of notes sound against the resting pair at the end?",
        clip(
          `chords: ${line(`${chord(0, 7)} ${chord(0, 12)}`)}`,
          "A perfect fifth sounds settled here even before the octave arrives.",
        ),
        clip(
          `chords: ${line(`${chord(0, 11)} ${chord(0, 12)}`)}`,
          "The top note presses against the coming octave. It rises a half step to settle.",
        ),
        "Hold the low note. Move the high one and decide where to leave the tension.",
      );
    case "U05.L02":
      return pair(
        "Which kind of triad do you hear?",
        clip(keys(0, 4, 7), "The middle note is four half steps above the root."),
        clip(keys(0, 3, 7), "The middle note is three half steps above the root."),
        "Keep your outer notes. Move only the middle one by a half step.",
      );
    case "U05.L03":
      return pair(
        "Which triad do the three notes make?",
        clip(keys(0, 3, 6), "Two minor thirds stack into a tritone."),
        clip(keys(0, 4, 8), "Two major thirds give the outside notes a wider reach."),
        "Write three notes together. Move each upper note a half step at a time until you hear a different shape.",
      );
    case "U06.L04": {
      const open = `[${home} ${chord(5, 9, 12)}]`;
      return pair(
        "Does this phrase arrive at home or leave a question?",
        clip(
          `chords: ${line(`<${open} [${fifth} ${home}]>`)}`,
          "The last two chords go from V to I. The opening chord comes home.",
          2,
        ),
        clip(
          `chords: ${line(`<${open} [${home} ${fifth}]>`)}`,
          "The last chord is V. Try imagining one more chord to get home.",
          2,
        ),
        "Keep the first bar of a phrase. Write one ending that asks for more and another that settles.",
      );
    }
    case "U07.L04": {
      const turn = variant % 2 === 0 ? [4, 5, 7] : [7, 5, 4];
      const tune = (end: number) => `${[...turn.slice(0, 2), end].map((x) => n(x + 12)).join(" ")} ~`;
      return pair(
        "Follow the high line. What job does the middle note do?",
        voices(
          home,
          tune(turn[2] as number),
          "It keeps moving in the same direction between two chord tones.",
        ),
        voices(home, tune(turn[0] as number), "It steps away and comes straight back to the opening note."),
        "Keep your first two notes. Change just the third to send the line on or bring it back.",
      );
    }
    case "U07.L05": {
      // Same four attacks in the mix. Counting attacks can't tell whether
      // the high note begins before the change or right on it.
      const start = chord(-3, 0, 5);
      const under = `<[${start} ${start}] [${home} ${home}]>`;
      return pair(
        "Follow the high note when the chord changes. How does the clash begin?",
        voices(
          under,
          `${n(12)}@2 ${n(17)}@4 ${n(16)}@2`,
          "The note is already there. It holds across the chord change, then steps down.",
          2,
        ),
        voices(
          under,
          `${n(12)}@4 ${n(17)}@2 ${n(16)}@2`,
          "The high line leaps into the clash on the new downbeat, then steps down.",
          2,
        ),
        "Move the long note earlier so it reaches across the chord change. Keep the resolution where it was.",
      );
    }
    case "U10.L02":
      return pair(
        "The opening chord is major. Which minor chord follows it?",
        clip(
          `chords: ${line(`${home} ${chord(-3, 0, 4)}`)}`,
          "The minor chord has a different root three half steps below the first. Its notes fit the opening scale.",
        ),
        clip(
          `chords: ${line(`${home} ${chord(0, 3, 7)}`)}`,
          "The root stays in place. The third drops a half step.",
        ),
        "Write the two routes from major to minor. Which notes can stay still?",
      );
    case "U12.L01":
      return pair(
        "Which seventh chord do you hear?",
        clip(keys(0, 4, 7, 11), "A major triad supports a note just a half step short of the octave."),
        clip(keys(0, 3, 7, 10), "A minor triad supports a note a whole step short of the octave."),
        "Keep the root and fifth. Change the third and seventh in the same direction.",
      );
    case "U12.L03":
      return pair(
        "Listen to the highest note of the chord. What kind of seventh is this?",
        clip(keys(0, 3, 6, 10), "The highest gap is a major third, wider than the two below it."),
        clip(keys(0, 3, 6, 9), "Three equal minor thirds stack up from the bottom."),
        "Change only the highest note by a half step. Listen for the change in tension.",
      );
    case "U13.L04":
      return pair(
        "Keep four steady taps with the low drum. How does each beat divide?",
        clip('kick: s("bd*4")\nhats: s("hh*8")', "Two equal sounds fill each beat in this bar of 4/4."),
        clip(
          'kick: s("bd*2")\nhats: s("hh*6")',
          "Three equal sounds fill each beat across two bars of 6/8.",
          2,
          "6/8",
        ),
        "Hold the big beats steady while switching between two and three sounds per beat.",
      );
    case "J3.L01":
      return pair(
        "A low bass note gives the root. Which rootless voicing sits above it?",
        clip(
          `${keys(3, 7, 10, 14)}\nbass: ${line(String(n(-12)))}`,
          "In the upper chord the third is lowest, with the ninth on top.",
        ),
        clip(
          `${keys(-2, 2, 3, 7)}\nbass: ${line(String(n(-12)))}`,
          "In the upper chord the seventh is lowest, with the fifth on top.",
        ),
        "Keep the bass. Move the top two voices down an octave and follow the new outer notes.",
      );
    case "R3.L01":
      return pair(
        "Follow the rim against eight steady ticks. Which rhythm is it?",
        clip(
          'hats: s("hh*8")\nperc: s("rim ~ ~ rim ~ ~ rim ~")',
          "Three rim strokes divide the bar into 3 + 3 + 2.",
        ),
        clip(
          'hats: s("hh*8")\nperc: s("rim ~ rim rim ~ rim rim ~")',
          "Two added strokes turn 3 + 3 + 2 into 2 + 1 + 2 + 1 + 2.",
        ),
        "Keep those three shared hits. Add the other two only on the return.",
      );
    default:
      return null;
  }
}
