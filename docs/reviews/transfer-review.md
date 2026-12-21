# Does the skill travel to a new piece?

15 December 2026 · Independent AI review of the revised course

I examined all 185 lesson Make definitions, the 20 capstone briefs, and the then-current 31 Listening room writing studies. I rendered the 93 target lines through Oak’s event normalizer, tried deliberately misleading answers with the lesson grader, and traced how completed work reaches the learner’s record. The observations below describe that snapshot during development. I also read the [teaching review](music-pedagogy-review.md) and [student trials](student-walkthrough.md). The student was an agent with musical knowledge. An actual beginner’s later recall remains an open question.

## What to address first

1. **Find a reliable pitch in the mix.** In *Crossing* the student found all 30 entries and 29 changes of direction yet missed every exact pitch on the first attempt. Two rounds of comparison raised that to 19. In the 28 studies with pitched parts, 17 opened on the same first MIDI pitch in all three takes. U02, U03, U04 and U10 even name it in the opening cue. A given note is useful for interval work. For a later trial, hide the pitch until requested and change which scale degree starts. Let the student check a candidate against two other moments, including a near repeat in another sound. Ask which note they trust before they transpose the whole phrase. Keep separate records for first draft, self-correction using playback and a solution-assisted match.
2. **Give three beats a home.** 179 lessons default to 4/4. The only 3/4 lessons are U01.L08 and U07.L09. The writing studies included two in 6/8, one in 5/4, one in 7/8 and none in 3/4. All 20 capstones default to 4/4. Before *Blue Stair*, give the learner a four-bar waltz with a held note, a gap and a nearly repeated return. Count six equal eighths as “ONE and TWO and THREE and”, then “ONE la li TWO la li”. Move the accents in Strudel and explain where the feet want to land. Keep the eighth-note duration constant in the comparison.
3. **Check the music the label promises.** On the Make starters, appending `vox: s("bd*2")` to U04.L01 or `chords: s("bd*3")` to U07.L09 scored 1.0 at review time. A single F on the chord line also passed. Check for pitched events and a readable harmony. Keep hand-voiced chords, inversions and alternate labels eligible. In A1.L06, setting a filter’s movement rate explicitly to zero still passed if depth was positive. Test a default rate, a stopped movement and a genuine sweep.
4. **Protect ear claims.** At review time 34 Make rubric rows, including 15 required rows, carried perceptual skills. U17.L04 gives the learner the chord chart in both keys. Writing bass roots from that chart can demonstrate bass writing without detecting the key change by ear. In U10.L09 a four-part arrangement alone cannot establish melodic dictation. Reserve these claims for a scored hearing task. Check that the learner still has a direct practice route for each skill after the change.

### Follow-up on the three lesson checks

The revised U04.L01 requires one bar of moving thirds or sixths in either direction. A unison, a static pair and a disguised kick each failed. A hand-written upper third, a lower sixth and an upper sixth with a freely changed second bar passed. U07.L09 now checks for pitched melody and harmony, including inversions, arpeggios and short stabs. A single root cannot supply the chord part. The choice of chord against the tune remains a suggestion. In A1.L06 a filter sweep with depth works at its default speed and fails at an explicit rate of zero. These were Strudel grading tests. A learner still needs to judge the result by ear.

## A short independent trial

Run on an unfamiliar recording with the tutor off. Keep a blank editor available, and let the learner save an incomplete first hearing. Allow normal replays. Record when a reference pitch, slowing, solo, bar practice, notation, correction, worked code or tutor first enters. Do not treat an omitted help history as proof of independence.

| Point in course | What to ask | Evidence to keep |
|---|---|---|
| U01–U04 | Start a blank sketch. Write a pulse, a late entry and a short pitched reply. Change one interval while keeping the rhythm. | First runnable Strudel and one prediction checked by ear. Identify the first rhythm discrepancy separately from a wrong starting pitch. |
| U05–U09 | Find the bass first. Test two chords under the same melody. Remove one part at the return, then bring it back. | Bar, bass note, a melody note shared with the chosen chord, and the audible effect of the missing part. Accept more than one defensible harmonization. |
| U10–U17 | Transcribe an unfamiliar pickup through a change of key. Copy the rhythm into a new answer in another register and revise one transition. | Initial and revised takes. Count attacks, lengths, direction, pitch class and register separately. Identify the moment the tonal centre changed. |
| Jazz, rhythm and arranging | Revoice the same guide-tone line. Displace a percussion part while keeping the pulse, then change the attack or filter on one held sound. | Compare at matched loudness. Name the beat, voice or colour that changed, and test whether a listener can find it. |

Finish in Studio. Have the student use labels, rests, grouping and a returning section in `arrange()` to make the answer part of a piece. Play both versions without showing their names. “I kept the late note in bar 3 because it leaves room for the guitar” is useful evidence of listening. A passing code check alone cannot establish intent. On another day change one variable at a time, beginning with the instrument, and see whether the student can start again from silence.

**Reproduction.** Load `loadLessons()` excluding the sample, `capstones`, and `writingStudies`. For each take use `writingSong(..., { solo: true })` with its puzzle’s meter and bars, then `normalizedCode` in `content/validate/harness.ts`. Compare the first event by onset in each authored order. Chord tones share an onset, so this is a measure of the first emitted pitch only. Use `grade` in the same harness for the Make probes. See `server/src/services/course.ts` for credit and `server/src/services/listening.ts` for spacing.

## What changed after the review

Oak now has 40 writing studies with six takes each. The 240 takes exercise short parts and different meters. A learner can start with a blank editor, hear a brief piano comparison, and try a fresh take with no cue. **First matches** separates the first recorded result for each take from the last scheduled review. Repeating a familiar take cannot turn its guided match into a first unaided match.

For a harder trial, use one of the nine duets or nine band recordings in Transcribe. Each starts with the whole mix and a blank editor. Start with **First two pitches** if tuning and counting at once prove difficult. Repeat the check with the original rhythm, then move from a solo part through quiet backing to the full mix. Personal recordings support the same clock, tap pad and pitch reference. The learner judges their own files.

### Evidence from listening and editing

These trials used simulated students listening to playback with the tutor off. The figures come from saved attempts. A student could replay a passage and try reference notes in Strudel. Isolating a voice, filtering the recording, requesting a musical hint and reading written notes are different kinds of help. Record each separately. For older attempts, a saved version before self-check alone cannot tell us whether the student used a filter.

| Performance | First saved attempt | Revision or transfer |
| --- | --- | --- |
| Woodsmoke | The student heard the key, pulse and eight-bar form. The melody had 21 of 22 starts and 8 exact pitches. | With the parts isolated and local comparisons, the melody, bass and chord pitches all matched. |
| Thimble | All 12 melody pitches and starts, 11 lengths. The bass had just 6 of 13 starts and 4 exact pitches. | After solo practice the 25 notes of both parts matched. |
| Orchard Glass | The student placed 21 of 22 melody starts, 11 of 15 bass starts and every hi-hat hit. Four bass pitches matched. | Quiet backing helped expose a masked attack. Following a single chord voice helped with the inner line. By the third version all four parts matched. In Studio the student delayed the final A and changed the contour of the reply. |
| Mica | The same pulse grouped into six bars of 6/8 preserved all nine bass starts in four bars of 9/8. None of the first nine bass pitches matched. | The count, key and isolated parts helped the student finish both lines. Oak now preserves correctly placed attacks when comparing these two counts. |
| Low Tide | The full mix yielded the correct key and tempo in 12/8. There were 16 of 23 bass starts, 6 exact pitches and an octave error at the opening. The melody was much harder, with 2 of 42 pitches. | Comparing the first note on piano, tapping with the low end and following the bass raised the bass result to 20 starts and 16 exact pitches. This was assisted practice. |
| Linen | With the tutor off, the full mix and eight self-written bass attempts led to the right two starting notes, octaves and timing. | After confirming the opening, meter and key, the student wrote 14 of 15 bass pitches and all 10 melody pitches on the next pass. Feedback helped with a bass note and a rest. |
| Clover | Five self-written references and the full duet yielded the right spacing but two wrong bass pitches. | Replaying the first pitch and using direction feedback helped. The student then deliberately delayed the second note, heard the error, repaired it and continued into bar two. |

For composition, the reviewer wrote *Late Ferry*, revised its cadence after a blind comparison and exported eight bars of 7/8. Changing 2+2+3 to 3+2+2 moved the stressed melody notes. The revised analysis matched the manual count in each grouping. A written A5 occurs twice, over B♭ and later over F. An edit to B♭5 affected both. Listening before and after the edit in each bar made the harmonic tradeoff audible.

### From the first edit to a reply

A reviewer tried a fresh ending by ear in Studio with the tutor off. Two listens led to an E4 on the first attempt. The reviewer saved the explanation with the sketch and reopened it. A later trial used a scripted tutor. The question and context were editable and the target stayed hidden. The scripted answer was generic. One unaided retrial reused a recent pitch, so it was weak evidence of transfer. Oak now prefers pitches absent from the recent takes and suggests a question about comparing the final two sounds.

In a fresh trial the reviewer found a repeated E, isolated the drum rest and added a second kick. They changed only bar two’s last E to C and saved v6. The test identified two points where the feedback was misleading. An unsaved reply now reopens with its listening controls, and previewing both bars moves the grid and beat counter without saving a version.

### Hearing a pair, then changing the ending

In [Bell Rope and Ink Blue](student-walkthrough.md#bell-rope-and-ink-blue--two-bass-notes-and-a-longer-answer), correct starts and correct pitches came apart. The reviewer caught both starts on Bell Rope but overshot the second pitch. On Ink Blue both pitches and the second start needed help. A bar of silence made the two comparison pairs distinguishable. After the repair the reviewer wrote a longer original phrase, heard its unresolved ending and revised both voices to end on E♭. Studio can now compare the last two sounding bars of each version even when the transcription is partial.

### Counting and composing in 7/8

On [Linnet](student-walkthrough.md#linnet--trying-a-different-accent), the student used no tutor or musical hints. They could hear two possible accent patterns, choose one, bring it to Studio and change an open ending into a settled one. This tests a musical decision, revision and persistence. The student's estimated tempo and transcription were not graded. The first count and the count used for each part are retained separately when the learner asks for a check.

### Matching entrances and matching pitches

Across [Red Clay and Tulip](student-walkthrough.md#red-clay-and-tulip--getting-the-first-pitch-and-the-release), the first saved takes placed 24 of 24 melody entrances correctly. Five of 24 pitches matched exactly. The reviewer used the grid’s explanation of dotted quarters to correct the tempo on Tulip. A full pitch match on each melody required listening comparisons and repeated revisions. In each piece a final change to the length of one note made space before the next downbeat.

The useful distinction is between hearing the shape and naming the notes. For a first check, ask the learner to sing the first two sounds. Have them try a pitch, compare its height with the recording and change one note at a time. Ask which earlier matches a whole-line shift might disturb. After an aided success, assess the opening of a different line from a blank editor.

### The same intervals in another key

On [two independent WAV imports](student-walkthrough.md#stockbridge-and-wicklow--one-pitch-to-move-a-melody), the first drafts reproduced 21 of 21 melody starts and durations. Only three of the notes were at concert pitch. In one case the student had heard the entire melody accurately relative to the first pitch. Ask the learner to compare one note near the beginning and one near the end. If both need the same shift, try it on the whole line. If one already fits, work on the other bar alone. The repeat attempts with pitch help and a better balanced reference reached 20 of 21 pitches before any score feedback.

On [Headland](student-walkthrough.md#headland--a-rest-before-the-opening), the first take found the opening rest, all 11 attacks and the correct meter and tempo. The first pitch still proved difficult. Using local comparisons brought all 11 melody notes into place before feedback. The student then wrote a rising reply, compared two landings and changed one note. Bass decay was less clear than the attack.

### Next test with real beginners

Keep one unplayed recording for the following day. Give the student a blank editor and the full mix. Let them audition their own pitches. Ask for the opening two bass notes and a short answer, then one change they can explain by ear. Save before giving feedback. Compare that attempt with the practice version, including the octave, the next movement, onset and duration separately. An agent's success on a revision cannot establish what a human beginner will retain.

