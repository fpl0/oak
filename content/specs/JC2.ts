// JC2 "Jazz Blues in F": the capstone spec (rendered to content/specs/JC2.md by `bun scripts/content/spec.ts`). Two
// sessions (contracts §2.6: JC2.S1 "Changes, shell comping and walking bass from one `chord()` pattern", JC2.S2
// "Original head over two choruses; release"), opened by J4.L04 (contracts §3 gate table), rubric of contracts
// §6.6 with the Wave 7 content lead's settled additions. The brief and the scaffold live in content/capstones.ts
// (author:capstones-jazz-a); this is the authoring intent they are written from. The reference piece below was
// evaluated with headless Strudel and run against the real grader's rules for this spec.
import type { UnitSpec } from "./types.ts";

/** The jazz blues in F this capstone plays (@oak/theory `jazzBlues("F")`; content/specs/J4.ts). */
const CHANGES = "<F7 Bb7 F7 [Cm7 F7] Bb7 Bo7 F7 D7 Gm7 C7 [F7 D7] [Gm7 C7]>";
/**
 * The walk of the reference piece: the roots come from the chord pattern (`chord(changes).rootNotes(2)` on beat 1),
 * beats 2–4 are written by hand. Evaluated: every beat 1 a root (F2 B♭2 F2 C2 B♭2 B2 F2 D2 G2 C2 F2 G2), every beat 3
 * a chord tone, every bar line approached by a step or a half step, the loop's included.
 */
const WALK_BEATS =
  "[~ a2 c3 b2] [~ a2 ab2 g2] [~ g2 eb2 db2] [~ eb3 f2 a2] [~ ab2 f2 c3] [~ ab2 f2 e2] [~ e2 eb2 c#2] [~ c3 a2 ab2] [~ bb2 f2 db2] [~ bb2 g2 gb2] [~ a2 d2 f#2] [~ bb2 c3 e2]";

export const JC2: UnitSpec = {
  unit: "JC2",
  title: "JC2 Jazz Blues in F",
  summary:
    "The jazz track's second capstone and its first whole tune of the learner's own: a jazz blues in F, two choruses, with every part driven by one chord pattern. Session 1 writes the changes once (`const changes`), comps them with shells (the 3rd and the 7th on the Rhodes, the root in the bass) and walks the bass, its roots taken from the same pattern; session 2 writes an original head on the muted trumpet or the vibes, plays it over two choruses that are not the same twice, and releases the track to the album. It opens when J4.L04 is completed (contracts §3, wave7.md §5.3) and is an album track like every capstone. Nothing new is taught: J3.L03 (comping), J3.L04 (walking), J4.L02 (the jazz blues) and J1.L05 (one chord pattern, `.set()` / `.rootNotes()`) are put to work.",
  conventions: [
    "Earliest route: J4.L04 completed, so U15.L06, J1–J4, J.CP1 and JC1 are behind the learner; U16–U17 and J5 may not be. The tools are J4's (conventions of content/specs/J4.ts), plus `mutetpt` (J4.L02). `tb.template.jazz-blues-f` (contracts §3.2) unlocks at JC2.S2 (`released JC2`): the Studio template is the released piece's skeleton, never offered inside the capstone itself.",
    'One chord pattern (contracts §2.6, §6.6): the changes are written once, `const changes = "<…>"`, and every line that plays harmony reads them: the comping `chord(changes)…`, the bass\'s roots `chord(changes).rootNotes(2)`, a guide line or arpeggio `n("0 1").set(chord(changes)).voicing()` if the learner wants one. Change a chord in the string and every part follows: that is what the session shows by doing it once (bar 8 D7 → Am7 D7 and back).',
    'The walk is the learner\'s (J3.L04), its roots are the pattern\'s: `bass: stack(chord(changes).rootNotes(2).struct("x ~ ~ ~"), note("<[~ a2 c3 b2] …>")).s("upright")`: beat 1 from the chord pattern, beats 2–4 written by hand, one labelled line. `rootNotes(2)` puts every root between C2 and B2, so an approach note aims at that octave (into C2 from D♭2 or B1, not from D♭3). A bass written entirely by hand sounds right but does not come from the pattern: the brief says so ("the roots come from your chord pattern"), so the `uses` rule refusing it rejects nothing the brief allowed.',
    "Shell comping (J1.L05) from the pattern: the shell's 3rd and 7th on the Rhodes, `chord(changes).dict(\"guidetones\").voicing()` (evaluated: B°7 voices D4 A♭4), and its root in the bass on beat 1. Rootless `lefthand` voicings anchored at A4 (J3.L01) are the learner's alternative; both pass every rule. The comping rhythm is the learner's (J3.L03: the Charleston, pushes).",
  ],
  lessons: [],
  capstones: [
    {
      id: "JC2",
      author: "capstones-jazz-a",
      intent:
        "The first jazz tune that is wholly the learner's, made from the skills of J3 and J4: a jazz blues in F, two choruses, comped in shells and walked by a bass whose roots come from the same chord pattern as the comping, with an original head on top. Session 1 is the band (changes, comping, walk: the tune's floor); session 2 is the tune (a head over two choruses, the second not a copy of the first) and the release. The brief fixes the form and the one-pattern rule and leaves the music to the learner.",
      opens:
        'When J4.L04 is completed (contracts §3: "J4.L04 completed | JC2"; wave7.md §5.3 `TRACK_CAPSTONE_GATES`). J4.L04\'s Coda says JC2 is open; until then the album slot reads "Opens after Reading a Standard (J4.L04)" and Today says the same in one line. JC2 needs no checkpoint (J.CP2 gates JC3 and JC4 only, contracts §7.6). A learner may leave it open and go on with J5 or the other tracks; Today offers it first on a day with no lesson due.',
      band: "None: the learner writes the ride (`drums:`) and the hi-hat (`hats:`) in the starter, because the swing rule reads them and a Band's drums would double them. The flavour sets the starter's sounds (jazz-soul: the jazz kit, upright, Rhodes; other flavours keep the jazz kit, which is the genre) and never changes the rubric.",
      sections: [
        {
          title: "The frame and the freedom",
          lead: 'The brief the learner reads (content/capstones.ts, author:capstones-jazz-a), proposed text: "A jazz blues in F, yours. Write the changes once and let them drive the band: shells on the Rhodes, a bass that walks with its roots taken from your chord pattern, the ride swinging. Then put your own head on top and play it for two choruses, the second one changed. Tempo, comping, the walk and the tune are yours."',
          items: [
            "Use a 12-bar jazz blues in F and play it twice. Put B♭7 in bar 2, Cm7–F7 in bar 4 and Gm7–C7 in bar 12. The starter shows a suggested tempo.",
            "Choose the line, register and timbre of the head. Try shell or rootless voicings on the Rhodes, or play another unlocked pitched sound. Try 100–180 BPM.",
            'The second chorus differs from the first somewhere a listener hears: the head\'s last four bars answered or varied, the head an octave up, a second line entering. `blues-form` with `choruses: 2` refuses two identical choruses ("a chorus that only repeats the one before reads as the same 12 bars looping"), and the brief says it in plain words.',
            "Leave room between calls. A sparse head can enter late, rest through the turnaround and return in the next chorus.",
          ],
        },
        {
          title: "Rubric (the exact rule bodies; contracts §6.6 with the content lead's settled additions)",
          lead: "Required rules gate the release; suggestions show on the checklist and never gate. Every required rule reads what is heard, except `one-pattern-code`, which §6.6 binds and which sits beside the heard check of the same thing.",
          items: [
            'form (required): `{ id: "form", label: "A jazz blues in F, two choruses", required: true, skills: ["J11"], rule: "blues-form", variant: "jazz", choruses: 2 }`.',
            'walking (required): `{ id: "walking", label: "The bass walks", required: true, skills: ["B05"], rule: "custom", fn: "walking-bass", params: { bass: "@bass", harmony: "@chords", rootOnOne: 0.75, chordToneOnThree: 0.5, approachOnFour: 0.5, maxSemis: 2 } }`: judged against the comping\'s chords (no `changes` list), so a bass that walks the right roots under comping in another key fails.',
            "Swing eighths on the ride, hats or comping. The grader measures pairs of attacks with a ratio between 1.6 and 2.4. A quarter-note ride can leave the swung pairs to the pianist.",
            "The walk supplies the root on beat 1 in at least 75% of bars. A comping line on beats 2 and 4 can leave beat 1 to the bass.",
            "Both parts must read one named chord pattern. The `one-pattern` check follows constants on the sounding bass and harmony parts and looks for `rootNotes` or `set`. A separately pasted copy sounds right until the chart changes.",
            "The `head` check needs drums, bass, chords and a tune with two or more pitches, heard in at least three bars of each 12-bar chorus.",
            'Suggestions: `{ rule: "sounds", track: "mel", anyOf: ["snd.mutetpt", "snd.vibes"] }` "The head on the muted trumpet or the vibes"; `{ rule: "chord-tones-strong", minRatio: 0.6, melody: "@melody", harmony: "@chords", strength: "strong" }` "The head lands on chord tones"; `{ rule: "tempo-bpm", min: 100, max: 180 }` "A medium-swing tempo".',
            "If the head drops out, the checklist names the chorus to revisit. Try a short answer in a different register.",
          ],
        },
        {
          title:
            "Tests the brief carries (content:check runs them; the capstone author writes them from these)",
          lead: "The reference passes; each named wrong piece fails on the rule given, and at least three other right pieces pass. Each wrong piece below that uses the right function is marked so.",
          items: [
            "Passes: the reference (two choruses, guidetones comping on the Charleston, the walk of this spec, the head of J4.L02's hook then varied); the comping rootless (`lefthand` anchored at A4) instead of shells; bar 8 as `[Am7 D7]`; the head on `vibes` at 160 BPM.",
            'Fails `walking`: four bass notes crowded into beat 1 (`[f2 f2 f2 f2]` as sixteenths, then rests: RIGHT FUNCTION, no walk; pre-flight A3); a walk with roots on 1 and every beat 4 a repeat of beat 3 (no approaches); the starter\'s four roots a bar (`rootNotes(2).struct("x*4")`: beat 4 repeats the next root, not an approach).',
            "Fails `swing`: the ride and the comping straight (`rd*8`, no swing call) while the bass walks in quarters (swing measured on a quarter-note bass would be no measurement: RIGHT FUNCTION `.swingBy(1/3, 4)` on the bass only).",
            "Fails `form`: the U11 blues changes (`F7 Bb7 F7 F7 Bb7 Bb7 F7 F7 C7 Bb7 F7 C7`); one chorus (12 bars); two identical choruses.",
            "When the walk follows a different chart, listen for a bass note on beat 1 that disagrees with the chord.",
            "A copy of the changes pasted into the bass part fails `one-pattern`. A shared `chord(changes)` constant works.",
            "No melody, one isolated burst or one repeated pitch leaves `head` open.",
          ],
        },
      ],
      sessions: [
        {
          id: "JC2.S1",
          goal: "Changes, shell comping and walking bass from one `chord()` pattern.",
          opens:
            'The starter: the tempo line (132 BPM), the ride and the hi-hat on the jazz kit, `const changes` holding the U11 blues in F (F7 Bb7 F7 F7 | Bb7 Bb7 F7 F7 | C7 Bb7 F7 C7), the comping `chord(changes).dict("guidetones").voicing()` held a bar each on the Rhodes, and the bass `chord(changes).rootNotes(2).struct("x ~ x ~")` (a two-feel on the roots) on `upright`. The brief and a card "From J4.L02: the jazz blues in F" with the chart in the chord band.',
          hear: "The starter plays the U11 blues swinging in two. The chart card plays J4.L02's jazz blues once on request.",
          see: 'The capstone workspace: code, roll with the chord band (numerals on), the checklist with `form` (one chorus counts this session: "1 of 2 choruses"), `walking`, `swing`, `one-pattern-heard` and `one-pattern-code`, and the form lens showing the twelve bars.',
          work: [
            "Turn the changes into the jazz blues (bars 4, 6, 8–12), in the one `const changes`; hear the comping and the bass's roots follow.",
            "Give the comping a rhythm (the Charleston, a push, J3.L03) and decide shells or rootless.",
            'Walk the bass: keep the roots from the pattern on beat 1 (`stack(chord(changes).rootNotes(2).struct("x ~ ~ ~"), note("<[~ … ] …>"))`), write beats 2–4 bar by bar, a chord tone on 3 and a step or half step into each next root on 4.',
            "Change one chord of the pattern (bar 8 D7 → `[Am7 D7]`), hear comping and roots follow, keep it or change it back.",
          ],
          checks: [
            "Look at `form`, `walking`, `swing` and `one-pattern`. The band can be ready after one chorus. Release requires both choruses and a head.",
          ],
          ends: 'The draft is saved (the Make of the session); the Coda says what is walking and what is next: "Tomorrow: a head of your own over two choruses, and the release."',
          epr: {
            enjoyment:
              "A swinging jazz blues band the learner built in one sitting: their changes, their comping and their walking bass all moving together, a loop they can leave playing.",
            pace: "Three jobs the learner has done before (J4.L02's chart, J3.L03's comping, J3.L04's walk) on one tune; the only new move is taking the walk's roots from the pattern. The head waits for tomorrow.",
            return:
              "The Coda says: your band plays a jazz blues in F from one chord pattern. Tomorrow you write the head and release it.",
          },
        },
        {
          id: "JC2.S2",
          goal: "Original head over two choruses; release.",
          opens:
            "The draft from JC2.S1, with an empty `mel:` line on `mutetpt` and an `arrange([12, …], [12, …])` skeleton for it, so the head can be one chorus and its variation the next.",
          hear: "The band from yesterday. A card plays two heads from J4.L02 (the hook's) as an example of chord tones on the strong beats.",
          see: "The same workspace; the checklist now asks two choruses and the head; the form lens shows 24 bars.",
          work: [
            "Write a twelve-bar head: a riff or a line, chord tones on the strong beats where the chords change (bars 4, 6, 8–12).",
            "Play it twice in `arrange()`: chorus 2 changes something a listener hears (the last four bars answered, an octave up, a second voice).",
            "Mix by ear: the head on top, the comping under it, the bass felt; a tempo between 100 and 180.",
            "Release: title, the liner notes' inputs, the cover.",
          ],
          checks: [
            "Every required rule of the rubric on the whole 24 bars; the release waits for all of them. Suggestions show and never gate.",
          ],
          ends: 'The release: the track joins the album. The tutor review is offered (contracts §10.6). The Coda says: "You can now comp and walk a jazz blues from one chord pattern" (`cd.compose.jazz-blues`), and that the Studio template "Jazz blues in F" is yours.',
          epr: {
            enjoyment:
              "Their own jazz blues on the album: a head they wrote over a band they built, two choruses that sound like a small group on a record.",
            pace: "One job: the head and its variation. The band is yesterday's, unchanged unless the learner wants; the release is three fields.",
            return:
              "The Coda says the can-do and the Studio template, and what opens next: J5 (substitutions) once U17.CP is passed, or JC1 and the other tracks, and JC3 and JC4 after J.CP2.",
          },
        },
      ],
      linerNotes: [
        'Deterministic: "A jazz blues in F, two choruses, at {bpm} BPM. The changes are written once and drive the band: shells on the {chords sound}, a walking bass on the {bass sound} with its roots from the chord pattern, the head on the {melody sound}."',
        'From the analysis: the number of bar lines the bass approaches by a step or a half step ("The bass leans into 11 of 12 bar lines"); the chart\'s variants used ("Am7 D7 in bar 8"); the swing ratio of the ride.',
        "The learner's inputs: the title, one line about the head (optional).",
      ],
      notes: [
        "Reference (evaluated with headless Strudel; rules run on the real grader): the changes `" +
          CHANGES +
          '`, the ride and the hat, `chords: chord(changes).dict("guidetones").voicing().struct("x ~ ~ x ~ ~ ~ ~").swingBy(1/3, 4)`, `bass: stack(chord(changes).rootNotes(2).struct("x ~ ~ ~"), note("<' +
          WALK_BEATS +
          '>")).s("upright")`, and the head of J4.L02\'s hook over two choruses with its last four bars changed in the second. Passes `form` (`blues-form` jazz, `choruses: 2`), `walking`, `swing`, `one-pattern`, and `head`.',
        "The walk of the reference, evaluated: beat 1 roots F2 B♭2 F2 C2 B♭2 B2 F2 D2 G2 C2 F2 G2; beat 3 a chord tone in all twelve bars; beat 4 a step or a half step from the next beat 1 at all twelve bar lines, the loop's included.",
        "The head can vary in the second chorus. Another option is to keep the head and change the accompaniment.",
        "A second chorus that sounds exactly like the first still needs an audible change.",
        "Copyright: no standard is used; the head is the learner's.",
      ],
      tests: [
        "The reference passes all required rules.",
        "four bass notes crowded into beat 1 fail `walking` (right function, no walk)",
        "a walk with no approaches fails `walking`",
        "the ride and comping straight with a swung quarter-note bass fail `swing`",
        "the U11 blues fails `form`; one chorus fails `form`; two identical choruses fail `form`",
        "a bass a chord off the comping for four bars fails `one-pattern-heard`",
        "a hand-written walk with no `rootNotes`/`set` fails `one-pattern-code`",
        "no melody fails `head`",
        "rootless comping, `[Am7 D7]` in bar 8, and the head on vibes at 160 BPM each pass",
      ],
    },
  ],
};
