import type { FactDeck, FamilyDef } from "@oak/api";

// Learners often name the sound or action where the course names a concept.
const terms: Record<string, string> = {
  jump: "interval",
  jumps: "interval",
  leap: "interval",
  leaps: "interval",
  melodies: "melody",
  melodic: "melody",
  melodi: "melody",
  melodie: "melody",
  tune: "melody",
  tunes: "melody",
  rhythmic: "rhythm",
  rhythms: "rhythm",
  metre: "meter",
  metres: "meter",
  singing: "sing",
  tapping: "tap",
  counting: "count",
  reading: "read",
  transcribe: "dictation",
  transcribing: "dictation",
  transcription: "dictation",
  harmonic: "harmony",
  harmonies: "harmony",
  bassline: "bass",
  basslines: "bass",
  tonal: "key",
  seventh: "7th",
  sevenths: "7th",
  fifth: "5th",
  fifths: "5th",
  twelve: "12",
  two: "2",
  five: "5",
  one: "1",
};

const aliases: Record<string, string> = {
  "fam.rhy.pulse": "beat tempo steady tap along drums",
  "fam.rhy.echo": "tap clap back beat",
  "fam.rhy.meter": "time signature count beats waltz 2/4 3/4 4/4 5/4 6/8 12/8 5/8 7/8 9/8 grouping by ear",
  "fam.rhy.odd-grouping": "odd time signature 5/4 7/8",
  "fam.rhy.dictation": "drum beats pattern",
  "fam.rhy.syncopation": "syncopation offbeat",
  "fam.rhy.subdivision": "subdivision",
  "fam.rhy.swing": "shuffle",
  "fam.rhy.groove-lock": "bass groove drum",
  "fam.pit.match": "sing pitch matching tuning",
  "fam.pit.compare": "note direction up down octave",
  "fam.pit.keyboard": "piano note names",
  "fam.pit.steps": "semitone tone half step",
  "fam.int.in-key": "pitch distance between two notes intervals jump size",
  "fam.not.read": "sight reading staff sheet music notes",
  "fam.deg.tonic": "tonic key",
  "fam.deg.sing": "solfege scale",
  "fam.mel.dictation": "notes phrase contour 2 bar short",
  "fam.mel.echo": "echo phrase",
  "fam.chd.quality-triad": "major minor diminished",
  "fam.chd.quality-7th": "major minor dominant",
  "fam.har.motion": "voice leading",
  "fam.har.bass": "bass dictation",
  "fam.har.rn": "chord progression",
  "fam.har.function": "chord function tonic dominant",
  "fam.har.schema": "chord progression changes",
  "fam.har.progression": "chord progression changes",
  "fam.har.modulation": "modulation",
  "fam.frm.sections": "song structure sections",
  "fam.jzz.voicing": "drop 2 shell rootless",
  "fam.jzz.ii-v": "ii v i 2 5 1 progression",
  "fam.snd.params": "timbre filter",
  "fam.code.mini": "strudel patterns",
  "fam.code.functions": "strudel functions",
  "deck.frm.twelve-bar": "blues form",
  "deck.rhy.meters": "time signatures rhythm",
  "deck.jzz.ii-v": "2 5 1 jazz",
};

// One short listening exercise at most. Each destination is available without a
// lesson completion and can be used without the tutor or a microphone.
const compare = (unit: string, topics: string, cue: string) => ({ unit, topics, cue, write: false });
export const melodyByEar = {
  unit: "U02",
  write: true,
  topics: "melody notes sing echo dictation phrase contour 2 bar short",
  cue: "Listen for the tune and write two bars in Strudel.",
};
export const listeningTopics = [
  melodyByEar,
  compare(
    "U01",
    "rhythm beat steady tap pulse tempo drum hats offbeat groove syncopation dictation pattern clap 4/4",
    "Tap the beat and hear where the hi-hat lands.",
  ),
  compare("U02", "higher lower pitch octave piano", "Listen for the piano moving up an octave."),
  compare(
    "U03",
    "scale degree tonic find home step semitone key solfege",
    "Hear which note brings a phrase home.",
  ),
  compare(
    "U04",
    "interval 5th fourth 4th pitch distance between two notes size half step semitone octave perfect",
    "Compare two piano jumps. The distance between notes is called an interval.",
  ),
  compare("U05", "chord harmony major minor triad quality", "Listen for a major chord turning minor."),
  compare(
    "U06",
    "chord harmony progression cadence changes dictation",
    "Hear how the last chord changes the ending.",
  ),
  compare(
    "U07.L09",
    "3/4 waltz rhythm meter time signature count melody pickup",
    "Count three beats. Does the tune meet the bass or lead into it?",
  ),
  compare("U08", "bass line groove half step dictation", "Follow the bass into its next note."),
  compare("U09", "form song structure section chorus", "Listen for the gap in a returning phrase."),
  compare("U11", "blues blue note", "Find the blue note in a piano line."),
  compare("U12", "chord harmony 7th major", "Compare a triad with a major seventh chord."),
  compare(
    "U13",
    "swing shuffle rhythm subdivision",
    "Compare even eighths with a long and short swing pair.",
  ),
  compare("U14", "mode modal dorian", "Hear how one changed note colours a melody."),
  compare("U15", "secondary dominant applied harmony", "Listen for a chord that pulls towards A minor."),
  compare(
    "U05.L02",
    "chord inner voice inside middle third piano major minor",
    "Follow one note between two steady notes.",
  ),
  compare(
    "U12.L02",
    "chord inner voice harmony seventh 7th dominant major electric piano",
    "Follow the lower piano note under a moving tune.",
  ),
  compare(
    "U16.L03",
    "chord inner voice harmony borrowed minor iv plagal mixture guitar",
    "Track a guitar chord while the bass stays still.",
  ),
  compare("U17", "modulation key change", "Listen for a new home key."),
  compare("J1", "jazz comping swing", "Listen for the piano entering between beats."),
  compare(
    "J2",
    "jazz ii v i 2 5 1 chord progression",
    "Compare the opening chords of two jazz progressions.",
  ),
  compare(
    "J3",
    "jazz chord voicing drop 2 voice leading",
    "Listen to the space between the notes of a chord.",
  ),
  compare(
    "R2.L01",
    "odd meter time signature count grouping rhythm 5/4",
    "Count five beats and hear the grouping change.",
  ),
  compare("R2.L02", "odd meter time signature grouping rhythm 7/8", "Find the long group in seven."),
  compare("U01.L08", "2/4 march rhythm meter time signature snare", "Find the snare between two steps."),
  compare(
    "R2.58",
    "5/8 odd meter time signature grouping rhythm guitar",
    "Tap the long and short groups in five.",
  ),
  compare(
    "R2.98",
    "9/8 compound meter time signature grouping rhythm marimba",
    "Hear nine ticks in three equal groups.",
  ),
  compare(
    "R2.98i",
    "9/8 odd meter time signature grouping rhythm uneven irregular marimba",
    "Listen for the long group in nine.",
  ),
  compare(
    "U13.L06",
    "12/8 compound meter time signature shuffle rhythm",
    "Hear the kicks in a rolling beat.",
  ),
  compare("R2.L03", "compound meter time signature rhythm 6/8", "Hear three accents against two beats."),
  compare(
    "U13.L04",
    "6/8 compound melody pickup downbeat anticipation lead",
    "Find the note just before the bass changes.",
  ),
  compare("R2", "polyrhythm cross rhythm 3 against 4", "Count three hits against four."),
  compare("A1", "sound timbre tone filter synth", "Compare the brightness of two bass sounds."),
] as const;

const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\bin tune\b/g, "pitch matching")
    .replace(/\boff[ -]beat/g, "offbeat")
    .match(/\d+\/\d+|[a-z0-9]+/g) ?? [];
const skip = new Set(
  "a an and the or my to in of by for vs versus ear training learn how can i want do practise practice drill drills exercise exercises hear hearing listen listening play playing write writing".split(
    " ",
  ),
);
const canonical = (word: string) =>
  Object.hasOwn(terms, word)
    ? (terms[word] as string)
    : word.length > 3 && !word.endsWith("ss")
      ? word.replace(/s$/, "")
      : word;

function searchTopics(words: string[]) {
  const topics = words.filter((w) => !skip.has(w)).map(canonical);
  // “Song form” is a topic, but “write a song by ear” asks for dictation.
  const byEar =
    topics.includes("dictation") ||
    words.some((w) => ["write", "writing", "ear", "listen", "listening"].includes(w));
  if (byEar && topics.every((w) => ["music", "song", "room", "dictation"].includes(w))) return ["dictation"];
  // Strudel is where learners write a melody. Searching for the language alone still finds code drills.
  return topics.includes("melody") ? topics.filter((w) => w !== "strudel") : topics;
}

export function practiceSearch(input: string) {
  const words = wordsOf(input);
  const keywords = searchTopics(words);
  // A query made entirely of connective words still searches titles; punctuation
  // alone should not suddenly select the first listening exercise.
  const query = keywords.length ? keywords : words;
  const matches = (text: string) => {
    const index = wordsOf(text).map(canonical);
    return query.every((word) =>
      index.some((entry) => entry === word || (word.length > 1 && entry.startsWith(word))),
    );
  };
  const entry = (d: Pick<FactDeck | FamilyDef, "id" | "title"> & { domain?: string }) =>
    !input.trim() || (query.length > 0 && matches(`${d.title} ${d.domain ?? ""} ${aliases[d.id] ?? ""}`));
  const listening =
    keywords.length && (keywords.length > 1 || (keywords[0]?.length ?? 0) >= 3)
      ? listeningTopics.find(({ topics }) => matches(topics))
      : undefined;
  return { entry, listening };
}
