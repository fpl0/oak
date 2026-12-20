// An independent writing problem for every listening pair. Nothing here
// comes from the current question, the learner's editor or a tutor reply.
import type { KeySpec } from "@oak/content-kit";
import type { WritingBand } from "../listen/write/phrase.ts";
import type { WritingStudy } from "../listen/write/types.ts";
import { type Contrast, contrasts, type Topic } from "./ear-examples.ts";

interface Task {
  cue: string;
  start: string;
  takes: [string, string];
  hint: string;
  reply: string | [string, string];
  key?: KeySpec;
  detail?: WritingStudy["detail"];
}
const task = (
  cue: string,
  start: string,
  takes: [string, string],
  hint: string,
  reply: Task["reply"],
  key?: KeySpec,
  detail?: WritingStudy["detail"],
): Task => ({ cue, start, takes, hint, reply, ...(key ? { key } : {}), ...(detail ? { detail } : {}) });
const major = (tonic: string): KeySpec => ({ tonic, mode: "major" });
const minor = (tonic: string): KeySpec => ({ tonic, mode: "minor" });

const tasks: Record<Topic, Task> = {
  U01: task(
    "One hit has gone quiet. Find the gap and write ~ in its place.",
    "bd hh sd hh",
    ["bd hh sd ~", "bd ~ sd hh"],
    "Tap four times. The deep kick starts beat 1, hh ticks and sd cracks. Keep tapping through the missing sound.",
    "Move the rest. Which version makes the next kick feel stronger?",
  ),
  "U01.L08": task(
    "Keep the two hats. Fit a low kick after one of them. Write one bar and let it repeat.",
    "hh ~ hh ~",
    ["hh bd hh ~", "hh ~ hh bd"],
    "The kick is bd. Does it follow the first little tick or the second?",
    "Use both kicks this time. Take away one hat. Do you still feel two steps?",
  ),
  U02: task(
    "The middle note moved. Keep the two outside notes.",
    "g4 g4 g4 ~",
    ["g4 c5 g4 ~", "g4 d4 g4 ~"],
    "Try a higher note and a lower one. Which way does the line turn? A new C above G4 is written c5.",
    "Give the last note a new height. Does the line still turn back?",
  ),
  U03: task(
    "Find the last note. Does the melody come home to C?",
    "e4 d4 g4 d4",
    ["e4 d4 g4 c4", "e4 d4 g4 e4"],
    "Play c4 alone. Hold its sound in your head through the last note of the new loop.",
    [
      "The first line settles on C. Change its last note so your reply sounds unfinished.",
      "The first line ends on E. Keep the opening and let your reply settle on C.",
    ],
  ),
  U04: task(
    "Find the note at the top of the jump from E.",
    "e4 g4 e4 ~",
    ["e4 a4 e4 ~", "e4 b4 e4 ~"],
    "Try a fourth and a fifth. Count letter names up from E, including E.",
    "Move the whole line up one piano key. Keep the same size jump.",
  ),
  U05: task(
    "Find the note inside this F chord. Listen for it alone before the chord.",
    "f4 c5 g4 [f4,g4,c5]",
    ["f4 c5 a4 [f4,a4,c5]", "f4 c5 ab4 [f4,ab4,c5]"],
    "Try both thirds above F. Change the single note and the middle note between commas.",
    "Keep the middle note and move the bass to a new octave.",
    major("F"),
  ),
  "U05.L02": task(
    "Keep A and E. Find the middle note of each chord.",
    "[a3,b3,e4] [a3,b3,e4]",
    ["[a3,c4,e4] [a3,c#4,e4]", "[a3,c#4,e4] [a3,c4,e4]"],
    "Try C and C♯. Compare them one at a time between A and E. Which one fits first?",
    "Keep the third on top this time. Move the two middle notes up an octave.",
    major("A"),
  ),
  U06: task(
    "The last chord moved. Find the three notes it lands on.",
    "[c4,e4,g4] [g3,b3,d4] [g3,b3,d4] ~",
    ["[c4,e4,g4] [g3,b3,d4] [c4,e4,g4] ~", "[c4,e4,g4] [g3,b3,d4] [a3,c4,e4] ~"],
    "Follow the bass out of G. Compare a step up to A with a leap up to C.",
    "Make the bass move differently on the last chord without changing the harmony.",
  ),
  U07: task(
    "The second bar answers the first with three different notes.",
    "<[g4 a4 b4 ~] [g4 a4 b4 ~]>",
    ["<[g4 a4 b4 ~] [g4 f4 e4 ~]>", "<[g4 a4 b4 ~] [c5 b4 a4 ~]>"],
    "Listen to the first note of bar 2. Try G or the C above it, then walk down.",
    "Keep the reply’s shape and move the rest.",
  ),
  "U07.L09": task(
    "There is a long note in each bar of three. Find where the second long note starts.",
    "<[e4@2 g4] [f4 e4 d4]>",
    ["<[e4@2 g4] [f4@2 d4]>", "<[e4@2 g4] [f4 d4@2]>"],
    "Compare F and D. Try @2 on the one that fills two beats and leave out the E between them.",
    "Keep the first bar. Answer it with a new phrase that leaves beat three free.",
    major("C"),
    "length",
  ),
  U08: task(
    "Find both low notes under the repeating high part.",
    "[c3,g4] e4 [c3,g4] e4",
    ["[g2,g4] e4 [a2,g4] e4", "[a2,g4] e4 [f2,g4] e4"],
    "Leave g4 and e4 in place. Listen for the bass to rise a step or fall a third.",
    "Make the bass move in the other direction while the high part repeats.",
  ),
  U09: task(
    "One bar has changed in this three-bar form. Find it.",
    "<[d4 a4] [d4 a4] [d4 a4]>",
    ["<[d4 a4] [f4 c5] [d4 a4]>", "<[d4 a4] [d4 a4] [f4 c5]>"],
    "Count three bars on your fingers. The contrasting pair starts on F and jumps up a fifth.",
    "Write a return that reminds you of bar 1 but ends on another pitch.",
    minor("D"),
  ),
  U10: task(
    "Find the note just before the return to D minor.",
    "d4 a4 b3 d4",
    ["d4 a4 c4 d4", "d4 a4 c#4 d4"],
    "Match the final step. A half step into D uses C sharp. A whole step uses C.",
    "Keep that last step and give it a longer run-up.",
    minor("D"),
  ),
  U11: task(
    "Find the two quick notes in the third beat of this G blues line.",
    "g3 bb3 [c4 c4] g4",
    ["g3 bb3 [db4 d4] g4", "g3 bb3 [c4 db4] g4"],
    "The short notes are neighbours. Try D flat on either side of the bracket.",
    "Turn a different beat into a pair of notes.",
    { tonic: "G", mode: "blues" },
  ),
  U12: task(
    "Keep the first chord. Find the extra note on top of the second.",
    "[f3,a3,c4] [f3,a3,c4]",
    ["[f3,a3,c4] [f3,a3,c4,e4]", "[f3,a3,c4] [f3,a3,c4,eb4]"],
    "Imagine F above the chord. Try the white key just under it, then the black key below that.",
    "Use the same kind of seventh on a new chord.",
    major("F"),
  ),
  "U12.L02": task(
    "The lower note of each pair is a seventh over an imagined A bass. Find both lower notes.",
    "[f3,c#4] [f3,c#4]",
    ["[g3,c#4] [g#3,c#4]", "[g#3,c#4] [g3,c#4]"],
    "Try G and G♯ under C♯. Which pair sounds ready to lead into D?",
    "Use the pair that pulls you toward D. Give each note a short step into a D chord.",
    major("D"),
  ),
  U13: task(
    "The snare has moved off beat 2. Place it on the right half beat.",
    "bd sd hh hh",
    ["[bd sd] ~ hh hh", "bd [~ sd] hh hh"],
    "Count one and two and. Two sounds in square brackets divide one beat in half.",
    "Keep the snare where it is and answer it with another early hit.",
  ),
  "U13.L04": task(
    "Put a short D into the space before the last high note. Keep both long notes.",
    "<[g4@3 ~ ~ ~] [~ ~ e4 g4@3]>",
    ["<[g4@3 ~ ~ d4] [~ ~ e4 g4@3]>", "<[g4@3 ~ ~ ~] [d4 ~ e4 g4@3]>"],
    "Count 1-la-li, 2-la-li across both bars. Replace one ~ with d4. Does it start just before or right on the next 1?",
    "Answer with a different pickup that still leads up to E.",
    major("G"),
    "length",
  ),
  "U13.L06": task(
    "A low kick leads into one of the snare hits. Keep the four main beats.",
    "bd ~ ~ sd ~ ~ bd ~ ~ sd ~ ~",
    ["bd ~ bd sd ~ ~ bd ~ ~ sd ~ ~", "bd ~ ~ sd ~ ~ bd ~ bd sd ~ ~"],
    "One group of three is bd ~ bd. Check whether it comes before the first or the second snare.",
    "Keep the kick you found. Let a hat answer it one beat later.",
  ),
  U14: task(
    "Find the sixth above E in this rising phrase.",
    "e4 g4 [b4 b4] e5",
    ["e4 g4 [b4 c5] e5", "e4 g4 [b4 c#5] e5"],
    "Compare C natural with C sharp. Which one takes a smaller step up from B?",
    "Make a reply that returns to E through the same sixth.",
    minor("E"),
  ),
  U15: task(
    "Listen for the note leading into the third chord. Change just the middle voice of chord 2.",
    "[f3,a3,c4] [g3,c4,d4] [c4,e4,g4] ~",
    ["[f3,a3,c4] [g3,b3,d4] [c4,e4,g4] ~", "[f3,a3,c4] [g3,bb3,d4] [c4,e4,g4] ~"],
    "Compare the pull of B natural towards C with the whole step from B flat.",
    "Bring the line back to F. Which chord makes that return sound most final?",
    major("F"),
  ),
  U16: task(
    "The middle chord uses a third above C. Find that third in the new loop.",
    "[g3,b3,d4] [c4,d4,g4] [g3,b3,d4] ~",
    ["[g3,b3,d4] [c4,eb4,g4] [g3,b3,d4] ~", "[g3,b3,d4] [c4,e4,g4] [g3,b3,d4] ~"],
    "Listen for the colour above the C. Compare an E with the E flat borrowed from G minor.",
    "Keep the same chords but put the changing note on top.",
    major("G"),
  ),
  "U16.L03": task(
    "Find the lower string in the first two pairs. The upper one stays still.",
    "[g3,d4] [g3,d4] [f#3,d4] ~",
    ["[bb3,d4] [b3,d4] [f#3,d4] ~", "[b3,d4] [bb3,d4] [f#3,d4] ~"],
    "Think G below the first two pairs and D below the last. Is it B♭ or B that leads into F♯?",
    "Take the lower string down to A over D before landing on F♯. Which version tells you more clearly that D is home?",
    major("D"),
  ),
  U17: task(
    "Find the second arrival. The bass moves either to D or back to G.",
    "<[d3 g3] [a2 a2]>",
    ["<[d3 g3] [a2 d3]>", "<[d3 g3] [a2 g3]>"],
    "Play the last pitch of the first bar alone. Is the final note the same or lower?",
    "Write two more bars that make your last bass note sound like home.",
    major("G"),
  ),
  J1: task(
    "Follow the upper guide through three pairs of notes. Find its last pitch.",
    "[bb3,f4] [bb3,e4] [a3,g4] ~",
    ["[bb3,f4] [bb3,e4] [a3,d4] ~", "[bb3,f4] [bb3,e4] [a3,e4] ~"],
    "The lower voice falls to A. Does the higher voice stay on E or drop one more step?",
    "Hold one top note through all three pairs. Let the lower voice move under it.",
    major("F"),
  ),
  J2: task(
    "Find the third of the last chord in this turnaround to D.",
    "[e3,g3,bb3,d4] [a2,g3,c#4] [d3,e3,a3] ~",
    ["[e3,g3,bb3,d4] [a2,g3,c#4] [d3,f3,a3] ~", "[e3,g3,bb3,d4] [a2,g3,c#4] [d3,f#3,a3] ~"],
    "Get the last bass note clear first. Compare F sharp and F above it.",
    "Answer with a melody that tells us which third you chose.",
    minor("D"),
  ),
  J3: task(
    "Find the walking bass note that leads to F on beat 4.",
    "d3 a2 d3 f3",
    ["d3 a2 e3 f3", "d3 a2 gb3 f3"],
    "The approach is a half step away. Come at F from each side.",
    "Give the line a different approach from two notes away.",
    major("F"),
  ),
  J4: task(
    "Find the third root of the turnaround before it drops to C.",
    "f3 d3 d3 c3",
    ["f3 d3 g3 c3", "f3 d3 f3 c3"],
    "Remember the first note. Does beat 3 come back to it or go one note higher?",
    "Lead the last note to a different home on the repeat.",
    major("F"),
  ),
  J5: task(
    "Keep the top two pitches. Find the moving bass of the middle chord.",
    "[g3,bb3,f4] [g3,bb3,e4] [f3,a3,e4] ~",
    ["[g3,bb3,f4] [gb3,bb3,e4] [f3,a3,e4] ~", "[g3,bb3,f4] [c3,bb3,e4] [f3,a3,e4] ~"],
    "Listen below the B flat and E. Compare a half step down from G with a leap down to C.",
    "Keep the landing on F and try a fresh path into the middle chord.",
    major("F"),
  ),
  R1: task(
    "One pair now swings. Find the beat that holds back its hi-hat.",
    "[bd hh] [sd hh] [bd hh] [sd hh]",
    ["[bd ~ hh] [sd hh] [bd hh] [sd hh]", "[bd hh] [sd hh] [bd ~ hh] [sd hh]"],
    "Count the beat number on each kick. Put a rest between the kick and hi-hat inside just one bracket.",
    "Move the late hi-hat to one of the snare beats. Play the other pairs evenly.",
  ),
  R2: task(
    "One of the three big beats loses its low hit. Find the drum that takes its place.",
    "bd hh hh bd hh hh bd hh hh",
    ["bd hh hh sd hh hh bd hh hh", "bd hh hh bd hh hh sd hh hh"],
    "Count three groups of three. A snare replaces one kick at the start of a group.",
    "Make a reply that puts the snare inside a group.",
  ),
  "R2.L01": task(
    "One low G marks a new group within five beats. Find it.",
    "g3 d4 d4 d4 d4",
    ["g3 d4 g3 d4 d4", "g3 d4 d4 g3 d4"],
    "Count the high notes before G comes back. Is there one or are there two?",
    "Change the grouping without adding a beat.",
  ),
  "R2.58": task(
    "Keep high C on tick three. Fit a new note into the climb or the return. The bar repeats.",
    "f4 ~ c5 ~ ~",
    ["f4 a4 c5 ~ ~", "f4 ~ c5 ~ a4"],
    "Try a4 between F and C. Does it lead up to C or come back down?",
    "Keep the first two attacks. Give the last note a new pitch and check the return to F.",
    minor("D"),
  ),
  "R2.L02": task(
    "Find two other drum hits among the ticks in seven pulses.",
    "bd hh hh hh hh hh hh",
    ["bd hh bd hh hh sd hh", "bd hh hh bd hh sd hh"],
    "Count seven ticks. The snare comes on pulse 6. Locate the second kick before it.",
    "Move the long group to a different place in seven.",
  ),
  "R2.L03": task(
    "One of six ticks comes forward. Bring out that tick with .8.",
    '.gain(".25 .25 .25 .25 .25 .25")',
    ['.gain(".25 .25 .25 .8 .25 .25")', '.gain(".25 .25 .25 .25 .25 .8")'],
    "Tap two big beats. Is the accent on the second tap, or two ticks later?",
    "Add another accent. Which way does it make you sway?",
    undefined,
    "gain",
  ),
  "R2.98": task(
    "The same climb plays twice. Fit the middle note just before or just after your second tap.",
    "g4 ~ ~ ~ ~ ~ d5 ~ ~",
    ["g4 ~ b4 ~ ~ ~ d5 ~ ~", "g4 ~ ~ ~ b4 ~ d5 ~ ~"],
    "Tap three beats in nine ticks. Beat two starts on tick 4. Try b4 on 1 li or 2 la and listen to which gap is shorter.",
    "Move the middle note onto beat two. Leave it there and try a different ending.",
  ),
  "R2.98i": task(
    "Find which group now holds three ticks. Keep the order of the four hits. The same bar repeats.",
    "bd ~ hh ~ hh ~ rim ~ ~",
    ["bd ~ hh ~ ~ hh ~ rim ~", "bd ~ hh ~ hh ~ ~ rim ~"],
    "One of the hats now starts a longer group. Listen to the gap between the hats first.",
    "Keep the new grouping. Mark the long group with a rim click instead of a hat.",
  ),
  R3: task(
    "Keep the first snare and place two more in eight slots.",
    "sd ~ ~ ~ ~ ~ ~ ~",
    ["sd ~ ~ sd ~ sd ~ ~", "sd ~ sd ~ ~ sd ~ ~"],
    "Count the shortest distance between hits. Two hits have only one rest between them.",
    "Keep the opening hit and make the last two hits closer together.",
  ),
  A1: task(
    "The filter changed. Match it with a cutoff near 500 or 4000.",
    ".lpf(1500)",
    [".lpf(500)", ".lpf(4000)"],
    "Keep the volume steady. More buzz points to a higher cutoff.",
    "Give the last two notes a brighter cutoff than the first two. Try two numbers in quotes.",
    minor("F"),
    "cutoff",
  ),
  A2: task(
    "Replace two of the soft ticks with accents. Use .75 for each accent.",
    '.gain(".2 .2 .2 .2")',
    ['.gain(".75 .2 .75 .2")', '.gain(".2 .75 .75 .2")'],
    "Tap four beats. Does the first accent line up with your first tap or your second?",
    "Make a quieter reply. Move just one accent.",
    undefined,
    "gain",
  ),
};

export function transferOf(topic: Topic, take = 0, bpm?: number) {
  const entry: Contrast = contrasts[topic];
  const t = tasks[topic];
  const drums = entry.sound === "drums";
  const instrument = entry.sound ?? "piano";
  const line = (pattern: string) => {
    if (topic === "A1") return `mel: note("f3 c4 ab3 f3").s("sawtooth").gain(.22)${pattern}`;
    if (topic === "A2") return `drums: s("hh hh hh hh")${pattern}`;
    if (topic === "R2.L03") return `drums: s("hh hh hh hh hh hh")${pattern}`;
    return drums ? `drums: s("${pattern}")` : `mel: note("${pattern}").s("${instrument}")`;
  };
  const study: WritingStudy = {
    unit: topic,
    name: entry.title,
    part: instrument,
    starter: drums ? 'drums: s("~")' : `mel: note("~").s("${instrument}")`,
    cue: t.cue,
    hint: t.hint,
    reply: typeof t.reply === "string" ? t.reply : t.reply[take === 1 ? 1 : 0],
    lines: t.takes.map(line),
    ...(t.detail ? { detail: t.detail } : {}),
  };
  const band: WritingBand = {
    meter: entry.meter ?? "4/4",
    key: t.key ?? major("C"),
    bpm: bpm ?? entry.bpm ?? 92,
    bars: entry.bars ?? 1,
    band: [],
  };
  return { band, study, start: line(t.start) };
}
