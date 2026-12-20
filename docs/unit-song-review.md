# How the unit songs fit the learner's parts

15 December 2026 · Companion to the [music and teaching review](music-pedagogy-review.md)

A learner can write a perfectly good answer and hear an unexpected clash when Oak adds it to the song. In seven passing examples the clash came from a part the lesson specifically promised to keep. Three more examples in the first pitched unit had the same problem with the ordinary backing. The revised arrangements leave room for all ten answers across pop, indie, jazz-soul, funk and electronic.

## What changed

| Lesson and song | What to listen for |
|---|---|
| U02.L03, L05–06 · The riff song | The second riff gives the chromatic climb beat 2 over C. Over F, the chords leave beat 2 open in the first chorus and beats 2 and 4 in the return. The indie and funk bass lines reach for C instead of doubling F beside the learner's low E. |
| U05.L08 · Climb the chord | The last chorus answers the opening climb with G–A–D and a falling F–D–A. The open G–D–A pad lets the learner change the chords from C–G–Am–F to Am–F–C–G. The last beat clears before the ending. |
| U08.L05 · Ground floor | The bridge pad releases on beat 4. Listen for the bass leading from B into C. |
| U12.L05 · Seventh heaven | Two sustained voices trace the thirds and sevenths in the bridge. A third voice adds the flat fifth on Bø7. This leaves space for a high C in both the alternative guide tones and the early changes. |
| U13.L01 · Ahead of the beat | The guitar anticipates G with an open fifth. The third arrives after the learner's held C. The push still lands on the last sixteenth. |
| J5.L01 · Home by another door | The left hand plays first. The melody replies with F–B or A–E♭ on the “and” of 3. Either dominant can now give way to its tritone substitute. |
| R3.L04 · Wood and iron | The first montuno call climbs to G. Sing it over G7 in C, then over C7 when the learner moves the montuno to F. |

The changes preserve the section lengths, lesson order and part assignments. U12 and J5 have local level adjustments to keep the thinner pad and shorter replies audible. In U01, the short cues before each lesson now describe where a beat goes and use words the learner has already met.

## First listening pass

- **All 27 songs.** Evaluating the Strudel events for all 135 arrangements covered the song form, pitched parts and handovers. There were 165 take steps and 18 side sketches. The sketches stay outside the song.
- **Every passing example at review time.** I put each of 564 passing Make answers in the reference position for its lesson and ran `checkSongStep`. Oak looks for a note held for at least one beat against another sounding note a minor second, minor ninth or further octave equivalent away. This catches specific overlaps. It cannot judge the phrasing, register, sample decay or musical purpose of every dissonance.
- **Ongoing checks.** At the first review the [song tests](../content/validate/unit-songs.test.ts) covered 165 examples in 48 steps that explicitly retain Oak parts, plus all 23 examples in U02. They catch new clashes with those retained parts and check U02's ordinary backing as well. Later exercises can still introduce deliberate tension. Additional instruments in creative answers remain legal.
- **Audio comparison.** I rendered four-bar excerpts of the ten affected answers before and after the edits in Chromium, across five flavours. That gave 50 pairs at 22.05 kHz. I listened to selected pairs from each changed song and rendered the 50 revised mixes again through the master limiter at 44.1 kHz. All sounds loaded. U13 and R3 can exceed 0 dBFS before limiting, with a highest raw peak of +1.3 dBFS. The highest limited peak was −1.7 dBFS.
- **Whole songs.** The browser audio tests passed for the seven musically revised songs in all five flavours. The 35 full arrangements peaked at or below −1.8 dBFS before limiting. Across their 43 reference takes the learner's part was at most 2.5 LU below the backing. The tests used the existing loudness budgets.

## Second listen with saved takes

The first pass flagged 14 exploratory answers against the ordinary backing. I listened to selected Chromium renders of the live and saved parts, including versions with the bass and chords muted. I tried these changes in context before updating the arrangements.

| Lessons | Decision and listening cue |
|---|---|
| U03.L05 · Home in three keys | The current Make asks for two bars in C and two in F. Both passing takes fit the lift. Earlier G and D–E variants can sound convincing alone and pull away from the band. With an older sketch, mute bass and chords to sing the shape, then bring them back and try the same shape in C and F. Existing sketches stay intact. |
| U04.L04 · Side by side | The answer bar at the beginning and end now has D and A underneath. Move the C riff up a fourth and hear F. Move it up a whole step and hear F♯. Either note now gives the chord its colour without competing with a held F in the band. |
| U03.L09–10 | An open C–G in the verse and ending leaves the learner's F clear. The jazz-soul ending moves C an octave lower so the learner's B can lead the ear onward. |
| U07.L02, L07 and L10 · Somewhere to land | The keys leave beat 4 of G open in the first chorus. In the bridge the low B and the chord make room for the answer. A lower C and a spare A minor voicing give the learner's B and F room in both outer choruses. |
| J3.L04 | Keep the brief tensions. The chromatic B in the walking bass points to C, and the extra vibes line puts a high C over B for a moment. Listen through the next downbeat before deciding whether to change a note. |

I checked all 37 currently passing examples in these eight lessons across five styles. For each I compared the live Make, the live Make with preceding takes, the answer saved alone, and the answer saved with the other lessons' first passing examples in song-plan order. Across 740 Strudel evaluations, all 185 live parts kept their bar positions, durations, pitches, sounds and controls after saving alone or adding the preceding parts. The complete arrangements retained 165 of them unchanged. In the other 20, U07.L11 deliberately took over both first-chorus lines from U07.L02. The lesson now points back to **How it grew**. A [regression test](../app/src/song/take-placement.test.ts) checks that the original still plays at its own tempo and the later echo enters an eighth note behind.

The only held-note warnings left in this comparison were the two J3.L04 examples above. The seven earlier lessons now have [backing checks](../content/validate/unit-songs.test.ts) for all 33 passing examples. The browser audio tests covered the 15 revised whole arrangements of U03, U04 and U07. They peaked at or below −2.4 dBFS before limiting. Across their 25 reference takes the learner's part was at most 2.4 LU below the backing. These checks cover the sampled combinations. A different register, tempo or set of saved parts still deserves a listen.

## Giving a short answer room

A sparse answer can disappear when the backing plays through its rests. In U04 the riff now has a little more room against the opening and closing bars in pop, funk and electronic. In U07 the first chorus backs off under the learner in the four styles where it was crowding the answer. The attack times, pitches and learner levels are unchanged.

The quietest U04 comparison improved from 3.5 to 2.7 LU below the backing, and U07 from 4.3 to 2.6 LU below. I checked 30 combinations of answer, style and playback context. In A2.L05 the model keeps the tune above the chords and pad, matching the exercise’s listening task. [Song measurements](../packages/strudel/sound-songs.json) changed only for these three songs. The calibration and limits stayed the same.

## Repeat the automated checks

The first command covers the song registry, the backing checks and saved-take placement. The second runs the browser audio tests for the revised songs. The exploratory answer scans and paired listening comparisons were separate review exercises.

```sh
bun test --isolate ./content/validate/unit-songs.test.ts ./content/unit-songs/index.test.ts \
  ./app/src/song/take-placement.test.ts
SONGS_PAGES=3 bunx playwright test -c packages/strudel/e2e/playwright.config.ts \
  packages/strudel/e2e/songs.pw.ts --project autoplay -g 'usong\.(U02|U03|U04|U05|U07|U08|U12|U13|A2|J5|R3)'
```
