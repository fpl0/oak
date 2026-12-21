// Catalog, group C of the unlock table (contracts §3.2): pitch, scales and harmony functions.
// Facts stated here were executed against Strudel 1.2.6 (content/STYLE.md §3, §5, §6).
import { defineFns, ex, exConst } from "../types.ts";

export const pitchFns = defineFns([
  {
    name: "note",
    tool: "tb.note",
    kind: "function",
    signature: 'note("c4 e4 g4")',
    explanation: "Plays pitches by name. Like every pattern, the notes share one bar equally.",
    example: ex(84, 'mel: note("c3 c4 c5 c4").s("piano")'),
  },
  {
    name: "c4",
    tool: "tb.note.names",
    kind: "syntax",
    signature: "letter + octave: c4",
    explanation:
      "A pitch is a letter and an octave number. c4 is middle C; c5 is the same note an octave higher.",
    example: ex(84, 'mel: note("c4 d4 e4 c4").s("piano")'),
    gotchas: ["A letter without a number plays in octave 3: always write the octave."],
  },
  {
    name: "# b",
    tool: "tb.note.accidentals",
    kind: "syntax",
    signature: "f#4 · bb3",
    explanation: "A sharp (#) raises a note by a half step and a flat (b) lowers it: f#4, bb3.",
    example: ex(84, 'mel: note("e4 f4 f#4 g4").s("piano")'),
  },
  {
    name: "transpose",
    tool: "tb.transpose",
    kind: "method",
    signature: ".transpose(halfSteps)",
    explanation: "Moves every note up or down by a number of half steps: 12 is an octave up.",
    example: ex(84, 'mel: note("c4 d4 e4 c4").transpose(7).s("piano")'),
    gotchas: ["To change key in a song, change the scale, not the transposition."],
  },
  {
    name: "note(60)",
    tool: "tb.note.midi",
    kind: "syntax",
    signature: 'note("60 62 64")',
    explanation: "Pitches as numbers: 60 is middle C, and each step of 1 is a half step.",
    example: ex(84, 'mel: note("60 62 64 60").s("piano")'),
  },
  {
    name: ".s",
    tool: "tb.s.pitched",
    kind: "control",
    signature: '.s("piano")',
    explanation: "Chooses the instrument that plays the pitches.",
    example: ex(84, 'mel: note("c4 e4 g4 e4").s("piano")'),
  },
  {
    name: "n",
    tool: "tb.n",
    kind: "function",
    signature: 'n("0 2 4")',
    explanation:
      "Plays steps of a scale by number. It counts from 0, so degree 1 is n 0 and degree 5 is n 4. It always goes with .scale().",
    example: ex(84, 'mel: n("0 2 4 2").scale("C4:major").s("piano")'),
    gotchas: ["Without .scale(), n is not a pitch."],
  },
  {
    name: "scale",
    tool: "tb.scale",
    kind: "method",
    signature: '.scale("C4:major")',
    explanation:
      "Names the key: tonic, octave, then the scale, with colons. Change this one string and the whole line moves to another key.",
    example: ex(84, 'mel: n("0 1 2 3 4 3 2 1").scale("G4:major").s("piano")'),
    gotchas: ['Write "C4:major": "C:major" plays an octave lower, and "C4 major" loses most of the notes.'],
  },
  {
    name: "n below 0, n above 6",
    tool: "tb.n.range",
    kind: "syntax",
    signature: 'n("-1 0 7")',
    explanation:
      "The numbers carry on past the scale: 7 is degree 1 an octave up, and −1 is degree 7 just below the tonic.",
    example: ex(84, 'mel: n("0 -1 0 7").scale("C4:major").s("piano")'),
  },
  {
    name: "..",
    tool: "tb.mini.range",
    kind: "mini",
    signature: '"0 .. 4"',
    explanation: "A run of steps: 0 .. 4 is 0 1 2 3 4. Write it with spaces.",
    example: ex(84, 'mel: n("0 .. 7").scale("C4:major").s("piano")'),
    gotchas: ['"0..7" without spaces is an error.'],
  },
  {
    name: 'scale("<…>")',
    tool: "tb.scale.patterned",
    kind: "method",
    signature: '.scale("<C4:major G4:major>")',
    explanation: "A key that changes bar by bar: the same numbers, heard in one key and then in another.",
    example: ex(84, 'mel: n("0 2 4 2").scale("<C4:major G4:major>").s("piano")'),
    gotchas: ["In a piece with sections the key plan goes after arrange()."],
  },
  {
    name: "legato",
    tool: "tb.legato",
    kind: "control",
    signature: ".legato(x)",
    explanation:
      "How long each note is held compared with its slot: 1 fills the slot, .5 is detached, more than 1 overlaps into the next note. The same control as .clip().",
    example: ex(84, 'mel: n("0 1 2 4").scale("C4:major").legato(.5).s("piano")'),
  },
  {
    name: 'transpose("3M")',
    tool: "tb.transpose.interval",
    kind: "method",
    signature: '.transpose("3M")',
    explanation:
      "Moves by a named interval instead of a count of half steps: 3M is a major third up, 5P a perfect fifth.",
    example: ex(84, 'mel: note("c4 d4 e4 c4").transpose("3M").s("piano")'),
  },
  {
    name: "arp",
    tool: "tb.arp",
    kind: "method",
    signature: '.arp("0 1 2 1")',
    explanation: "Plays the notes of a chord one at a time, in the order of the numbers (0 is the lowest).",
    example: ex(84, 'mel: n("[0,2,4]").scale("C4:major").arp("0 1 2 1").s("piano")'),
  },
  {
    name: "chord",
    tool: "tb.chord",
    kind: "function",
    signature: 'chord("<C Am F G>")',
    explanation:
      "Names chords with symbols. On its own it only names them; .voicing() turns the names into notes.",
    example: ex(88, 'chords: chord("<C Am F G>").voicing().s("piano")'),
    gotchas: [
      "Roots are capitals. C Cm Co Caug are the triads; write C^7 for a major seventh.",
      'A slash chord such as "C/E" is an error: give the bass note to the bass part.',
    ],
  },
  {
    name: "voicing",
    tool: "tb.voicing",
    kind: "method",
    signature: ".voicing()",
    explanation:
      "Turns chord names into notes and keeps each chord close to the last one, the way a pianist's hands move as little as they can.",
    example: ex(88, 'chords: chord("<C F G C>").voicing().s("piano")'),
    gotchas: ["Settings such as .dict(), .anchor() and .mode() go before .voicing()."],
  },
  {
    name: "anchor",
    tool: "tb.anchor",
    kind: "control",
    signature: '.anchor("c5")',
    explanation: "Where the chords sit: the top note of each voicing stays at or below this note.",
    example: ex(88, 'chords: chord("<C F G C>").anchor("g4").voicing().s("piano")'),
  },
  {
    name: 'mode("below")',
    tool: "tb.mode.below",
    kind: "argument",
    signature: '.mode("below")',
    explanation: "The usual way a voicing follows its anchor: the top note at or below it.",
    example: ex(88, 'chords: chord("<C F G C>").anchor("c5").mode("below").voicing().s("piano")'),
  },
  {
    name: 'dict("triads")',
    tool: "tb.dict.triads",
    kind: "argument",
    signature: '.dict("triads")',
    explanation: "Three-note voicings in close position, for C, Cm and Co.",
    example: ex(88, 'chords: chord("<C Am F G>").dict("triads").voicing().s("piano")'),
    gotchas: ["This dictionary plays Caug with wrong notes, and has no seventh chords."],
  },
  {
    name: "add",
    tool: "tb.add",
    kind: "method",
    signature: '.add(n("<0 3 4>"))',
    explanation:
      "Shifts scale steps before the scale is applied, so one stacked shape can be moved to any degree: the same triad built on 1, then 4, then 5.",
    example: ex(84, 'chords: n("[0,2,4]").add(n("<0 3 4 0>")).scale("C3:major").s("piano")'),
    gotchas: ['Wrap the amount in n(): .add("<0 3 4>") and .add(3) do nothing.', "It goes before .scale()."],
  },
  {
    name: 'mode("root:c3")',
    tool: "tb.mode.root",
    kind: "argument",
    signature: '.mode("root:c3")',
    explanation: "Root-position voicings: the root is the lowest note, at or above the note you name.",
    example: ex(88, 'chords: chord("<C Am F G>").mode("root:c3").voicing().s("piano")'),
  },
  {
    name: "rev",
    tool: "tb.rev",
    kind: "method",
    signature: ".rev()",
    explanation: "Plays each bar backwards: the last note first.",
    example: ex(84, 'mel: n("0 1 2 4").scale("C4:major").rev().s("piano")'),
  },
  {
    name: "scaleTranspose",
    tool: "tb.scaleTranspose",
    kind: "method",
    signature: ".scaleTranspose(steps)",
    explanation:
      "Moves a line up or down by steps of its own scale, staying in the key. It goes after .scale().",
    example: ex(84, 'mel: n("0 1 2 4").scale("C4:major").scaleTranspose("<0 1 2 1>").s("piano")'),
  },
  {
    name: "rootNotes",
    tool: "tb.rootNotes",
    kind: "method",
    signature: ".rootNotes(octave)",
    explanation:
      "Takes the root of each chord, in the octave you give: a bass line straight from the chord symbols.",
    example: ex(88, 'bass: chord("<C Am F G>").rootNotes(2).s("ebass").lpf(700)'),
  },
  {
    name: 'dict("lefthand")',
    tool: "tb.dict.lefthand",
    kind: "argument",
    signature: '.dict("lefthand")',
    explanation:
      "Mostly rootless, four-note voicings for seventh and sixth chords (m7b5 and o7 include the root), as a pianist's left hand plays them while the bass has the root.",
    example: ex(110, 'chords: chord("<Dm7 G7 C^7 C^7>").dict("lefthand").voicing().s("piano")'),
    gotchas: [
      "Seventh chords and sixth chords (C6, Cm6, C69) only: plain triads, add9 and sus chords are silent here.",
    ],
  },
  {
    name: '"3#" "6b"',
    tool: "tb.n.chromatic",
    kind: "syntax",
    signature: 'n("3#") · n("6b")',
    explanation:
      "A scale step raised or lowered by a half step. The number is the step, counted from 0: 3# is the raised fourth degree, 6b the lowered seventh.",
    example: ex(84, 'mel: n("4 3# 4 6b").scale("C4:major").s("piano")'),
    gotchas: ['"4#" is the raised fifth degree, not the raised fourth.'],
  },
  {
    name: 'dict("guidetones")',
    tool: "tb.dict.guidetones",
    kind: "argument",
    signature: '.dict("guidetones")',
    explanation:
      "Two notes per chord: the third and the seventh, the notes that tell one chord from the next.",
    example: ex(110, 'chords: chord("<Dm7 G7 C^7 C^7>").dict("guidetones").voicing().s("piano")'),
  },
  {
    name: "set",
    tool: "tb.set",
    kind: "method",
    signature: ".set(pattern)",
    explanation:
      "Adds the values of another pattern to this one. With a chord pattern it lets one set of changes drive a melodic line.",
    example: exConst(
      110,
      ['const changes = "<Dm7 G7 C^7 C^7>"'],
      'mel: n("0 1 2 3").set(chord(changes)).voicing().s("vibes")',
    ),
  },
  {
    name: "n(…).chord(…).voicing()",
    tool: "tb.voicing.n",
    kind: "syntax",
    signature: 'n("0 1 2 3").chord(changes).voicing()',
    explanation:
      "Plays the notes of each voicing one at a time, lowest first: n goes first, then the chords.",
    example: exConst(
      110,
      ['const changes = "<Dm7 G7 C^7 C^7>"'],
      'chords: chord(changes).dict("lefthand").voicing().s("piano").gain(.5)',
      'mel: n("0 1 2 3").chord(changes).voicing().s("vibes")',
    ),
    gotchas: [
      ".n() written after .voicing() picks a sample variant instead of arpeggiating the chord's notes — put n() before .chord().voicing().",
    ],
  },
  {
    name: 'dict("ireal-ext")',
    tool: "tb.dict.ireal-ext",
    kind: "argument",
    signature: '.dict("ireal-ext")',
    explanation: "Richer voicings that add colour notes, even to plain symbols.",
    example: ex(100, 'chords: chord("<Dm9 G13 C^9 C^9>").dict("ireal-ext").voicing().s("piano")'),
  },
  {
    name: 'mode("duck")',
    tool: "tb.mode.duck",
    kind: "argument",
    signature: '.mode("duck")',
    explanation:
      "Voices the chord at or below the anchor and leaves out the note equal to the anchor, so a chord under a melody note never doubles it. It does not remove the root: anchored on G4, Cmaj7 in `lefthand` plays B3 D4 E4 and drops the G4.",
    example: ex(
      110,
      'chords: chord("<Dm7 G7 C^7 C^7>").dict("lefthand").anchor("<e4 e4 d4 d4>").mode("duck").voicing().s("piano")',
      'mel: note("<e4 e4 d4 d4>").s("vibes")',
    ),
  },
  {
    name: "offset",
    tool: "tb.offset",
    kind: "control",
    signature: ".offset(n)",
    explanation:
      "Picks the next voicing up (or, negative, down) from the one .voicing() would choose. In `lefthand` that moves between the two rootless positions: Cmaj7 plays B D E G (7th lowest, the B position) and with `.offset(1)` E G B D (3rd lowest, the A position).",
    example: ex(110, 'chords: chord("<Dm7 G7 C^7 C^7>").dict("lefthand").offset(1).voicing().s("piano")'),
  },
]);
