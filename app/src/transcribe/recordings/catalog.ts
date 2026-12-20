// An open ear challenge. The answers are never interleaved with the audio metadata, project
// code or tutor prompt. This is self-study, independent of the assessed ladder.
import type { Transcription } from "@oak/api";
import type { KeySpec, MeterId } from "@oak/content-kit";
import { tempoLine } from "@oak/theory";

export type Room = "duo" | "band";
export type Voice = "melody" | "bass" | "chords" | "drums";

export interface Recording {
  id: string;
  title: string;
  room: Room;
  bars: number;
  meter: MeterId;
  bpm: number;
  key: KeySpec;
  pulse: string;
  home: string;
  parts: Partial<Record<Voice, string>>;
}

const pitched = (sound: string, bars: string, gain: number) =>
  `note("<${bars}>").s("${sound}").gain(${gain})`;
const hats = (beats: number) => `s("hh*${beats}").bank("RolandTR909").gain("[0.24 0.12]*${beats / 2}")`;

// Keep released IDs tied to their original audio. A revised performance gets a new ID.
export const RECORDINGS: readonly Recording[] = [
  {
    id: "ear.linen",
    title: "Linen",
    room: "duo",
    bars: 4,
    meter: "4/4",
    bpm: 88,
    key: { tonic: "C", mode: "major" },
    pulse:
      "Tap a steady pace through the long high notes. The low strings play on every tap until the final held note. Listen for a heavier sound at the start of each group.",
    home: "Compare the lowest opening sound with the last one. Try that note above the final bass and listen for a settled ending.",
    parts: {
      melody: pitched("piano", "[c4 e4 g4@2] [a4 g4 f4@2] [d4 ~ e4 d4] [c4@3 ~]", 0.82),
      bass: pitched("upright", "[c2 g2 c3 g2] [f2 c3 f2 c3] [g2 d3 g2 g2] [c2 g2 c3@2]", 0.61),
    },
  },
  {
    id: "ear.clover",
    title: "Clover",
    room: "duo",
    bars: 4,
    meter: "3/4",
    bpm: 108,
    key: { tonic: "F", mode: "major" },
    pulse: "Hear the lowest pluck in each group. Count the lighter steps until the bass drops again.",
    home: "The last two bars pull away then settle. Find the bass landing first, then test a bright or dark chord above it.",
    parts: {
      melody: pitched("vibes", "[a4@2 c5] [d5 c5 a4] [g4 e4 g4] [f4@2 ~]", 0.64),
      bass: pitched("fingerbass", "[f2 c3 c3] [bb2 f3 f3] [c2 g2 g2] [f2@2 c3]", 0.53),
    },
  },
  {
    id: "ear.red-clay",
    title: "Red Clay",
    room: "duo",
    bars: 4,
    meter: "2/4",
    bpm: 76,
    key: { tonic: "G", mode: "minor" },
    pulse: "Try a tap on each low note. Listen for a heavy step followed by a lighter step.",
    home: "The next-to-last bar has a raised note pulling up. Listen again to the first rising skip for the colour of home.",
    parts: {
      melody: pitched("cleangtr", "[[g4 bb4] d5] [eb5 [d5 c5]] [[a4 ~] [d4 f#4]] [g4@3 ~]", 0.73),
      bass: pitched("upright", "[g2 d3] [c3 g3] [d2 a2] [g2 d3]", 0.62),
    },
  },
  {
    id: "ear.tulip",
    title: "Tulip",
    room: "duo",
    bars: 4,
    meter: "6/8",
    bpm: 66,
    key: { tonic: "D", mode: "major" },
    pulse: "Sway with the low notes. Fit the quicker sounds in the very first bar evenly inside each sway.",
    home: "Try a single note that fits both ends. Can you hear its third in the little run up at the start?",
    parts: {
      melody: pitched("marimba", "[d4 e4 f#4 a4 f#4 d4] [b3@2 d4 g4@3] [e4@3 a3 b3 c#4] [d4@5 ~]", 0.67),
      bass: pitched("fingerbass", "[d2 a2] [g2 d3] [a2 e3] d2", 0.5),
    },
  },
  {
    id: "ear.bell-rope",
    title: "Bell Rope",
    room: "duo",
    bars: 4,
    meter: "2/4",
    bpm: 84,
    key: { tonic: "A", mode: "minor" },
    pulse: "Follow the slow low sounds. Can you tap twice in the space each one takes?",
    home: "Try the last low note with the first two plucks. Which third fits?",
    parts: {
      melody: pitched("kalimba", "[a4 c5] [d5 ~] [b4 c5 b4@2] a4", 0.9),
      bass: pitched("upright", "a2 d3 e3 a2", 0.57),
    },
  },
  {
    id: "ear.overpass",
    title: "Overpass",
    room: "duo",
    bars: 4,
    meter: "4/4",
    bpm: 88,
    key: { tonic: "G", mode: "major" },
    pulse:
      "The two players take turns. Tap through the gaps in the upper part until the low notes come back around.",
    home: "Try the low landing a few octaves higher. Does it sound settled with the last high note?",
    parts: {
      melody: pitched("cleangtr", "[~ b4 ~ d5] [~ e5 d5 b4] [~ a4 ~ f#4] [g4@2 ~ b4]", 0.79),
      bass: pitched("ebass", "[g2 ~ d3 ~] [c3 b2 ~@2] [d3 ~ d2 ~] [g2 ~ d3 g2]", 0.48),
    },
  },
  {
    id: "ear.skylark",
    title: "Skylark",
    room: "duo",
    bars: 4,
    meter: "5/8",
    bpm: 138,
    key: { tonic: "D", mode: "minor" },
    pulse:
      "Count the little steps between low notes. One group lasts longer than its neighbour. Tap each small step when you set the tempo.",
    home: "Find the small rise into the final note. Try both thirds against the first low sound.",
    parts: {
      melody: pitched("mutetpt", "[d4 f4 a4@2 f4] [g4@2 f4 d4 ~] [e4 f4 e4@2 c#4] [d4@4 ~]", 0.67),
      bass: pitched("fingerbass", "[d2@2 a2@3] [bb2@2 f2@3] [a2@2 e3@3] [d2@2 d3@3]", 0.61),
    },
  },
  {
    id: "ear.halflight",
    title: "Half Light",
    room: "band",
    bars: 8,
    meter: "4/4",
    bpm: 96,
    key: { tonic: "E", mode: "minor" },
    pulse:
      "Ignore the high line’s early entrances. Follow the short ticks until you hear a low attack come back in the same place.",
    home: "The upper line lands on the same note in the middle and at the end. Which landing sounds like it could stop?",
    parts: {
      melody: pitched(
        "rhodes",
        "[~ g4 b4@2] [d5@3 b4] [a4 g4 [f#4 a4] g4] [f#4@2 e4@2] [~ g4 b4 [d5 b4]] [e5@3 d5] [b4@2 a4 d#4] [e4@3 ~]",
        0.88,
      ),
      bass: pitched(
        "fingerbass",
        "[e2@3 b2] [g2@2 d3@2] [d2@3 a2] [c3@2 b2@2] [e2@3 b2] [c3@2 g2@2] [b2@3 b2] e2",
        0.53,
      ),
      chords: pitched(
        "jazzgtr",
        "[g3,b3] [b3,d4] [f#3,d4] [[a3,d4] [g3,b3]] [g3,b3] [g3,e4] [a3,d#4] [g3,b3]",
        0.42,
      ),
      drums: hats(8),
    },
  },
  {
    id: "ear.shale",
    title: "Shale Bay",
    room: "band",
    bars: 8,
    meter: "3/4",
    bpm: 84,
    key: { tonic: "G", mode: "major" },
    pulse:
      "Follow the long first bell until another cuts in. Count the short ticks between low attacks in the first half.",
    home: "Play the low opening pitch under the first and last bells. Does a bright or dark third fit the opening?",
    parts: {
      melody: pitched(
        "vibes",
        "[b4@2 d5] [a4 g4 a4] [b4 d5 g5] [f#5@2 ~] [e5 d5 b4] [e5 c5 a4] [g4 a4 f#4] [g4@2 ~]",
        0.71,
      ),
      bass: pitched("fingerbass", "g2 f#2 e2 d2 c3 a2 [d3@2 d3] g2", 0.54),
      chords: pitched(
        "rhodes",
        "[b3,d4] [a3,d4] [g3,b3] [a3,d4] [g3,e4] [c4,e4] [[b3,d4] [a3,c4]@2] [b3,d4]",
        0.45,
      ),
      drums: hats(6),
    },
  },
  {
    id: "ear.bottle",
    title: "Bottlelight",
    room: "band",
    bars: 8,
    meter: "3/4",
    bpm: 84,
    key: { tonic: "A", mode: "major" },
    pulse:
      "Use the opening climb to find the taps. Keep them going through the first held note and the gap halfway through.",
    home: "Listen through the darker chord near the end. The chord before it is brighter. Test your home note across both.",
    parts: {
      melody: pitched(
        "marimba",
        "[e4 a4 c#5] [b4@2 e4] [f#4 a4 c#5] [b4 g#4 ~] [f#4 a4 d5] [f4 a4 d5] [c#5 b4 g#4] [a4@2 ~]",
        0.71,
      ),
      bass: pitched("fingerbass", "a2 g#2 f#2 e2 d2 d2 [e2@2 e2] a2", 0.54),
      chords: pitched(
        "rhodes",
        "[c#4,e4] [b3,e4] [a3,c#4] [g#3,b3] [f#3,a3] [f3,a3] [[a3,c#4] [g#3,d4]@2] [a3,c#4]",
        0.43,
      ),
      drums: hats(6),
    },
  },
  {
    id: "ear.drift",
    title: "Driftwood",
    room: "band",
    bars: 8,
    meter: "6/8",
    bpm: 72,
    key: { tonic: "D", mode: "minor" },
    pulse:
      "Tap the long swell of the bass. Try to fit the offbeat guitar entrance inside one swell. How many small ticks fit?",
    home: "Compare the first three rising pitches with the final landing. Does the middle pitch make the home chord sound bright or dark?",
    parts: {
      melody: pitched(
        "cleangtr",
        "[~ d4 f4 a4@2 f4] [g4@3 f4@2 d4] [f4@2 a4 c5@2 a4] [e4@5 ~] [~ d4 f4 a4 bb4 a4] [g4@2 f4 d4@2 bb3] [a3@2 e4 g4 e4 c#4] [d4@5 ~]",
        0.77,
      ),
      bass: pitched("upright", "[d2 a2] [bb2 f2] [f2 c3] [a2 e3] [d2 a2] [g2 d3] [a2 e3] d2", 0.63),
      chords: pitched("piano", "[f3,a3] [d3,f3] [a3,c4] [c#4,e4] [f3,a3] [bb3,d4] [c#4,g4] [f3,a3]", 0.45),
      drums: hats(6),
    },
  },
  {
    id: "ear.woodsmoke",
    title: "Woodsmoke",
    room: "band",
    bars: 8,
    meter: "4/4",
    bpm: 96,
    key: { tonic: "E", mode: "minor" },
    pulse: "Tap with the low sound even when the keys play between taps. Keep tapping when that line rests.",
    home: "One long sound halfway through asks a question. Does the last note answer it? Try each over the last low note.",
    parts: {
      melody: pitched(
        "rhodes",
        "[b4 [~ g4] e4@2] [g4@2 b4 c5] [d5 c5 b4 g4] [f#4@3 ~] [b4 [~ g4] e4 g4] [a4@2 c5 b4] [a4 f#4 d#4@2] [e4@3 ~]",
        0.88,
      ),
      bass: pitched(
        "fingerbass",
        "[e2@2 b2@2] [c3@3 g2] [g2@2 d3@2] [d2@3 a2] [e2@2 g2@2] [a2@3 e3] [b2@2 b2@2] e2",
        0.53,
      ),
      chords: pitched(
        "jazzgtr",
        "[g3,b3] [g3,e4] [b3,d4] [a3,d4] [g3,b3] [[c4,e4] [a3,c4]] [a3,d#4] [g3,b3]",
        0.42,
      ),
      drums: hats(8),
    },
  },
  {
    id: "ear.ink-blue",
    title: "Ink Blue",
    room: "band",
    bars: 6,
    meter: "3/4",
    bpm: 102,
    key: { tonic: "Eb", mode: "major" },
    pulse:
      "The low attack and two lighter taps make a group. Keep that count when the horn hangs in the air.",
    home: "Try the last bass note against the long horn note at the start. Then follow the upward pull into the ending.",
    parts: {
      melody: pitched("tenor", "[g4@2 bb4] [c5 bb4 g4] [f4@2 ~] [ab4 c5 ab4] [g4 f4 d4] [eb4@2 ~]", 0.68),
      bass: pitched("upright", "[eb2@2 bb2] [ab2@2 c3] [g2@2 c3] [f2@2 c3] [bb2 f2 bb2] eb2", 0.6),
      chords: pitched("piano", "[g3,bb3] [c4,eb4] [bb3,eb4] [ab3,eb4] [ab3,d4] [g3,eb4]", 0.43),
      drums: 's("bd rim rim").bank("RolandTR909").gain("0.29 0.18 0.12")',
    },
  },
  {
    id: "ear.linnet",
    title: "Linnet",
    room: "band",
    bars: 8,
    meter: "7/8",
    bpm: 154,
    key: { tonic: "A", mode: "minor" },
    pulse: "Tap every small tick. Which ticks stand out in both the bass and the hi-hat?",
    home: "A raised pitch pulls the melody home near the end. Does the low line resolve with it?",
    parts: {
      melody: pitched(
        "marimba",
        "[a4@2 c5 e5 e5@2 c5] [d5 c5 a4@2 ~ a4 b4] [c5@2 e5@2 d5 c5 a4] [b4@4 ~@3] [a4@2 c5 e5 e5@2 d5] [f5 e5 d5@2 c5 b4 a4] [b4@2 d5 b4 g#4@3] [a4@6 ~]",
        0.85,
      ),
      bass: pitched(
        "ebass",
        "[a2@2 e3@2 a2@3] [f2@2 c3@2 f2@3] [c3@2 g2@2 c3@3] [e2@2 b2@2 e3@3] [a2@2 e3@2 a2@3] [d3@2 a2@2 d3@3] [e2@2 b2@2 e3@3] a2",
        0.51,
      ),
      chords: pitched("rhodes", "[c4,e4] [a3,c4] [g3,e4] [g#3,b3] [c4,e4] [f3,c4] [g#3,d4] [c4,e4]", 0.46),
      drums: 's("hh*7").bank("RolandTR909").gain("0.28 0.1 0.22 0.1 0.24 0.1 0.1")',
    },
  },
  {
    id: "ear.thimble",
    title: "Thimble",
    room: "duo",
    bars: 4,
    meter: "4/4",
    bpm: 92,
    key: { tonic: "F", mode: "major" },
    pulse:
      "Tap along with the low plucks. Keep your hand moving through the gap before the pattern starts again.",
    home: "Try the last low note beneath the opening tune. Then try the first low note there again. Which feels more settled?",
    parts: {
      melody: pitched("piano", "[c5 a4 f4@2] [d5 bb4 f4@2] [e4 g4 [bb4 a4] g4] [f4@3 ~]", 0.8),
      bass: pitched("fingerbass", "[a2 c3 a2 ~] [bb2 d3 bb2 ~] [c3 g2 c3 g2] [f2 c3 f2@2]", 0.61),
    },
  },
  {
    id: "ear.orchard-glass",
    title: "Orchard Glass",
    room: "band",
    bars: 8,
    meter: "4/4",
    bpm: 90,
    key: { tonic: "A", mode: "minor" },
    pulse:
      "Tap the heavier ticks. Notice where the first high note slips between two taps. Listen for that entrance again.",
    home: "Compare the low notes under the two endings. Try the final one beneath the opening chord. Which third fits?",
    parts: {
      melody: pitched(
        "cleangtr",
        "[[~ c5] e5 a4@2] [b4@2 a4 g4] [[~ a4] d5 f5@2] [e5@2 b4 ~] [[~ c5] e5 a4@2] [c5@2 a4 f4] [a4 [~ b4] b4 g#4] [a4@3 ~]",
        0.77,
      ),
      bass: pitched(
        "fingerbass",
        "[c3@3 e2] [b2@3 d3] [d2@2 f2@2] [e2@2 b2@2] [c3@3 e2] [f2@3 c3] [e2@2 e2@2] a2",
        0.56,
      ),
      chords: pitched(
        "rhodes",
        "[a3,e4] [g3,d4] [f3,d4] [g#3,d4] [a3,e4] [a3,c4] [[a3,d4] [g#3,d4]] [a3,c4]",
        0.43,
      ),
      drums: 's("hh*8").bank("RolandTR909").gain("0.29 0.1 0.16 0.1 0.21 0.1 0.16 0.1")',
    },
  },
  {
    id: "ear.mica",
    title: "Mica",
    room: "duo",
    bars: 4,
    meter: "9/8",
    bpm: 72,
    key: { tonic: "Bb", mode: "major" },
    pulse:
      "Tap along with the low steps. Fit the quick opening notes inside the first tap. Keep that pace when a low step goes missing.",
    home: "Follow the bass down and back up. Try its final pitch under the first few high notes. Which third do you hear?",
    parts: {
      melody: pitched(
        "piano",
        "[d5 c5 bb4 c5@3 d5@2 ~] [a4 g4 f4 g4@3 bb4@2 ~] [bb4@3 g4 a4 bb4 c5@2 a4] [bb4@3 f4@2 g4 bb4@2 ~]",
        0.75,
      ),
      bass: pitched("ebass", "[bb2 a2 g2] [f2 ~ eb2] [d2 eb2 f2] [bb2@2 ~]", 0.56),
    },
  },
  {
    id: "ear.low-tide",
    title: "Low Tide",
    room: "band",
    bars: 8,
    meter: "12/8",
    bpm: 80,
    key: { tonic: "C", mode: "minor" },
    pulse:
      "Start with the low sound before the horn comes in. Tap the stronger ticks and listen for the lighter ones between them. Does the bass strike again under the high notes?",
    home: "Listen to the two endings. Try the last bass note against the opening chord. Which note in the horn leads you into that final landing?",
    parts: {
      melody: pitched(
        "mutetpt",
        "[~ ~ g4 c5@3 eb5@2 d5 c5@3] [c5@2 bb4 ab4@3 g4 ab4 bb4 c5@3] [ab4@3 ~ ~ c5 f5@2 eb5 c5@3] [b4@2 a4 g4@6 ~@3] [~ ~ g4 c5@3 eb5@2 d5 c5@3] [c5@2 bb4 ab4@3 g4 ab4 bb4 c5@3] [ab4@3 ~ ~ c5 f5@2 eb5 c5@3] [b4@2 a4 g4@2 b4 c5@5 ~]",
        0.72,
      ),
      bass: pitched(
        "fingerbass",
        "[c2@2 c2 g2] [ab2 eb3 ab2@2] [f2@2 f2 c3] [g2 d3 g2@2] [c2@2 c2 g2] [ab2 eb3 ab2@2] [f2@2 f2 c3] [g2@2 c2@2]",
        0.55,
      ),
      chords: pitched(
        "rhodes",
        "[eb3,g3] [c4,eb4] [ab3,eb4] [f3,b3] [eb3,g3] [c4,eb4] [ab3,eb4] [[f3,b3] [eb3,g3]]",
        0.41,
      ),
      drums:
        's("hh*12").bank("RolandTR909").gain("0.30 0.10 0.14 0.22 0.09 0.12 0.24 0.10 0.14 0.22 0.09 0.12")',
    },
  },
];

export function nextRecording(room: Room, projects: readonly Pick<Transcription, "settings">[]): Recording {
  const count = (id: string) => projects.filter((p) => p.settings?.practiceRecording === id).length;
  const first = RECORDINGS.filter((r) => r.room === room).sort((a, b) => count(a.id) - count(b.id))[0];
  if (!first) throw new Error("No recordings available.");
  return first;
}

export const practiceRecordingOf = (p: Pick<Transcription, "settings" | "sourceKind">) =>
  p.sourceKind === "own-audio" ? RECORDINGS.find((r) => r.id === p.settings?.practiceRecording) : undefined;

export function scoreOf(r: Recording, select?: Voice[]): string {
  return [
    tempoLine(r.bpm, r.meter),
    ...Object.entries(r.parts)
      .filter(([name]) => !select || select.includes(name as Voice))
      .map(([name, pattern]) => `${name}: ${pattern}`),
  ].join("\n");
}
