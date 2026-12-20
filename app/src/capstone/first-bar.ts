import type { CapstoneDef, SongDef } from "@oak/api";
import { tempoLineOf } from "@oak/content-kit";
import { METERS, tempoLine, tempoOfCode } from "@oak/theory";
import { starterOf } from "./sessions.ts";
import { arrangeStarter, LOCKED_MELODY_NOTE, melodySpan, reharmStarter, usesSongDraft } from "./tracks.ts";

/** How a draft began. This is a convenience for showing a guide, never evidence of independent work. */
export const OWN_START = "start:own";

const parts = {
  kick: {
    text: 'kick: s("~ ~ ~ ~")',
    advice: "Replace a ~ with bd for each kick. Leave a space between beats.",
  },
  bass: {
    text: 'bass: note("~ ~ ~ ~").s("ebass")',
    advice: "Replace a ~ with a low note like c2. Keep ~ wherever you want silence.",
  },
  chords: {
    text: 'chords: chord("<~ ~ ~ ~>").voicing().s("piano")',
    advice: "Replace each ~ with a chord symbol. The angle brackets give each chord one bar.",
  },
  changes: {
    text: 'const changes = "<~ ~ ~ ~>"\n\nchords: chord(changes).voicing().s("piano")',
    advice: "Replace each ~ with a chord symbol. You can use changes again to build the bass.",
  },
  notes: {
    text: 'mel: note("~ ~ ~ ~").s("piano")',
    advice: "Place a pitch like c4 in one slot. Use ~ to keep a space for breath.",
  },
  voicing: {
    text: 'chords: note("[~,~,~,~]").s("rhodes")',
    advice: "Replace each ~ with one pitch. Commas make the notes sound together.",
  },
  drum: {
    text: 'perc: s("~ ~ ~ ~ ~ ~ ~ ~")',
    advice: "Replace a ~ with rim for a hit. Try keeping your accents across two bars.",
  },
  snare: {
    text: 'snare: s("~ ~ ~ ~")',
    advice: "Replace a ~ with sd for each snare hit. Each slot is one beat here.",
  },
} as const;
interface Launch {
  listen: string;
  next: string;
  part: keyof typeof parts;
}
const launches: Record<string, Launch> = {
  C0: {
    part: "kick",
    listen: "Clap a steady four, then tap a low drum against it. Where do you want the first hit?",
    next: "Answer the low hits with a snare. Save something different for the last bar.",
  },
  C1: {
    part: "bass",
    listen: "Hum one low note against the beat, then move it. Where does your line leave a gap?",
    next: "Let a higher riff fill one gap. Repeat it with a different ending.",
  },
  C2: {
    part: "chords",
    listen: "Hear a four-chord loop in your head. Sing the lowest notes in order.",
    next: "Repeat the opening, then change the last two bars to bring the tune home.",
  },
  C3: {
    part: "kick",
    listen: "Tap a verse groove. Which one sound could make a chorus feel bigger?",
    next: "Try the same first beat in both sections. Change what happens on beat 4.",
  },
  C4: {
    part: "chords",
    listen: "Sing the roots of your minor verse. Save the raised leading note for the end of the chorus.",
    next: "Play the end of the chorus into the verse. Does the last chord point home?",
  },
  C5: {
    part: "changes",
    listen: "Tap three groups of four bars. Mark where the blues moves away from home.",
    next: "Sing a riff over the first group. Leave a gap for its reply.",
  },
  C6: {
    part: "notes",
    listen:
      "Choose Dorian or Mixolydian. Sing the note that gives the mode its colour against the home note.",
    next: "Put a repeating bass under the phrase. Can you still hear that colour?",
  },
  C7: {
    part: "chords",
    listen: "Sing where you want the first chord change to land. Approach it with its own dominant.",
    next: "Save a borrowed chord for a later section so the two colours are easy to hear.",
  },
  "CF-A": {
    part: "kick",
    listen: "Name the moment you want a listener to remember. Tap its pulse and shape the first bar.",
    next: "Give the verse and chorus distinct jobs. Write one bar of each before extending the form.",
  },
  JC1: {
    part: "changes",
    listen: "Choose three destinations. Hum the root of each chord as you approach the first one with ii–V.",
    next: "Keep one upper voice close as you move to the next key.",
  },
  JC2: {
    part: "changes",
    listen: "Clap the backbeat of a jazz blues. Sing the lowest note at the first change.",
    next: "Use the same changes to drive the walking line and the chord shells.",
  },
  JC3: {
    part: "notes",
    listen:
      "Press Play to hear eight bars of A. Sing a new shape over the first two chords. Save `changesB` for the bridge.",
    next: "Write the A theme first. Keep its rhythm in the bridge and change the pitches.",
  },
  JC4: {
    part: "chords",
    listen: "The melody is given. Hum a second bass line beneath its first long note.",
    next: "Try one substitution under that note and check how the next chord connects.",
  },
  RC1: {
    part: "snare",
    listen: "Clap a backbeat, then sing the smaller sounds you hear around it.",
    next: "Keep the snare steady and move one other hit by a sixteenth.",
  },
  RC2: {
    part: "drum",
    listen: "Tap the two sides of your clave. Count the gap that carries over the bar line.",
    next: "Fit a bass rhythm around the accents without doubling all of them.",
  },
  AC1: {
    part: "kick",
    listen: "The tune is given. Clap the pulse in two genres. Which makes you move differently?",
    next: "Pick a different rhythm section for the second version and compare the two.",
  },
  AC2: {
    part: "voicing",
    listen: "Hum the top of a rich chord. Set the other notes underneath it one at a time.",
    next: "Sing a small step to the next top note. Move as few of the lower voices as you can.",
  },
};

export function firstBar(id: string) {
  const cue = launches[id];
  if (!cue) return null;
  return { ...cue, ...parts[cue.part] };
}

export function startLabel(id: string): string {
  if (id === "JC3") return "Changes only";
  if (id === "JC4" || id === "AC1") return "Melody only";
  return "From scratch";
}

/** Always derive the reference from the brief or its given song. Never strip parts out of a learner draft. */
export function workedStart(def: CapstoneDef, song?: SongDef | null): string | null {
  if (def.kind !== "compose") return null;
  if (!usesSongDraft(def)) return starterOf(def);
  if (!song) return null;
  return def.id === "JC4" ? reharmStarter(song) : arrangeStarter(song);
}

const A_CHORDS = 'chords: chord(changesA).voicing().s("rhodes").gain(.42)';

/** Offer a reversible repair only for the exact silent score a previous version supplied. */
export function silentChanges(id: string, code: string, empty: string | null) {
  return id === "JC3" && !!empty && code.trim() === empty.replace(A_CHORDS, "").trim();
}

/** Keep only the tempo and any music the brief requires the learner to keep. */
export function ownStart(def: CapstoneDef, reference: string): string | null {
  if (!firstBar(def.id) || def.kind !== "compose") return null;
  const tempo = tempoLineOf(reference);
  if (!tempo) return null;
  if (def.id === "JC3") {
    const changes = reference.split("\n").filter((l) => /^const changes[AB] = /.test(l));
    if (changes.length !== 2) return null;
    return `${[tempo, "", ...changes, "", A_CHORDS].join("\n")}\n\n`;
  }
  if (usesSongDraft(def)) {
    const given = melodySpan(reference)?.text.trimEnd();
    if (!given) return null;
    return [tempo, "", ...(def.id === "JC4" ? [LOCKED_MELODY_NOTE] : []), given, "", ""].join("\n");
  }
  return `${tempo}\n\n`;
}

export function pulse(code: string, meter: CapstoneDef["meter"], defaultBpm = 100, measured?: number | null) {
  const bpm = measured ?? tempoOfCode(code, meter) ?? defaultBpm;
  const beats = METERS[meter].unitsPerBar;
  const gains = Array.from({ length: beats }, (_, i) => (i === 0 ? 0.78 : 0.29));
  return {
    id: "pulse",
    name: "Four bars of pulse",
    meter,
    bpm,
    bars: 4,
    code: `${tempoLine(bpm, meter)}\ndrums: s("rim*${beats}").gain("${gains.join(" ")}")`,
  };
}

export function firstPart(code: string, id: string) {
  const bar = firstBar(id);
  if (!bar) return null;
  const text = `${code.trimEnd()}\n\n${bar.text}`;
  const from = text.indexOf("~", code.trimEnd().length);
  return { text, from, to: from + 1 };
}
