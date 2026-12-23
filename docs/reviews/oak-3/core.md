# The middle and end of the core · U06–U17

## What we asked the music to prove

Read with the [twelve review questions, severity scale and evidence levels](README.md). Each lesson below received an educator and composer review across those questions. The Checks column lists graded step numbers. The review also covers the other steps, including previews, predictions, examples, written and sung work, multi-part listening items, backing, hints, Make starters and reference variants. The last column collects the significant finding or revision and a listening or transfer test. Some tests are invitations for a future learner trial. No human performance is inferred from this review.

Use the [actual syllabus](../../../content/syllabus.ts). Sorting by file name puts U07.L11 and U08.L06 in the wrong place. A new unit opens before the preceding checkpoint. That interval can expose weak recall, although it does not guarantee a night of sleep. The sequence survives this review because the contrasting tasks depend on earlier musical experience. The changes shift the balance within that order. In particular U06–07 needed less visible copying, U08–11 needed clearer evidence of what the players actually sound, and U12–17 needed increasing independence without assuming that everyone hears functional harmony or modal colour the same way.

| Unit | Lessons | Steps | Exercises with parts | Examples | Checkpoint exercises with parts | Authored tests including CP | Listen clips | Song bars |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| U06 | 13 | 90 | 88 | 35 | 4 | 299 | 17 | 64 |
| U07 | 11 | 80 | 87 | 37 | 4 | 337 | 13 | 57 |
| U08 | 6 | 39 | 43 | 12 | 0 | 152 | 14 | 58 |
| U09 | 7 | 50 | 50 | 16 | 4 | 211 | 16 | 64 |
| U10 | 9 | 60 | 73 | 17 | 4 | 206 | 16 | 64 |
| U11 | 8 | 56 | 71 | 18 | 7 | 221 | 16 | 64 |
| U12 | 6 | 42 | 67 | 13 | 0 | 162 | 11 | 61 |
| U13 | 6 | 46 | 53 | 14 | 4 | 198 | 12 | 54 |
| U14 | 6 | 42 | 58 | 15 | 8 | 178 | 11 | 64 |
| U15 | 6 | 42 | 64 | 12 | 0 | 162 | 11 | 61 |
| U16 | 5 | 34 | 40 | 11 | 0 | 125 | 10 | 64 |
| U17 | 4 | 26 | 33 | 7 | 4 | 144 | 7 | 60 |
| All | 87 | 607 | 727 | 207 | 39 | 2395 | 154 | 735 |

## Findings by severity

- **High, corrected** · U09.CP awarded groove contrast after a single surviving bar. U11.CP could reward repetition without an opening call. U11.L05 could infer twelve chords from a bass that played only roots. U13.L01 and U13.CP could reward a kick under a chord label or an offbeat stab followed by a rest when the task required a held chord. The edited tests preserve alternative voicings, room for silence and genuine rhythmic choices. All other uses of generic contrast and syncopation keep their existing musical meanings.
- **High, corrected** · U14.L06 relied on stereo separation to answer the investigation. The same choice now has a timing test on the roll. A user can still compare left with right.
- **Medium, corrected** · Several A/B changes confounded a seventh with a new melody or buried attacks under the kit. Seventeen additional openings now ask for a musical recall before inspection. Ten entrances let the revealing part through without the stock drum loop. U07.L10, U11.L02 and U17.CP now give one note instead of a whole ready-made line. U15.L06 and U16.L05 no longer advise a substitution that fails the task or insist on a strict chord tone when the example sustains a ninth.
- **Medium, under observation** · U06 is a long first block of harmony and U12.L06 packs interval naming, voicing and ear work into one session. At the end of U06.L08, ask the learner to change the rate of chord movement without changing tempo. Before U12.L06’s final ear set, ask for a sung 3rd and 7th over bass alone. If learners consistently need the code for both, revisit the prior exercise before adding more symbols. Do not equate the current time estimates with measured novice time.
- **Low, corrected** · Revised absolute claims about brightness, sadness, clashes, genre, melody and stylistic rules. Separated supplied materials from remembered ones and section loops from their actual joins in the songs.

## Review and playback evidence

The exercise count includes compound parents and children. Examples count step examples. The authored tests count declared expected responses, excluding generated drills. Read across a row together with its unit discussion and the linked source. An accepted short line can demonstrate a specified pitch or rhythm while still making a weak composition. Listen for phrasing, intent and reasons for revisions separately.

A diagnostic run made 1,068 grade calls across 87 lesson Makes and eight checkpoint Makes. It included reference answers, whitespace or tempo changes to starters, a lone repeated pitch, four sparse pitches, drums and substitutions or muting by labelled line. A second run followed the edits. Muting optional instruments can pass appropriately. C D C E across four bars is a valid sparse major pentatonic idea. It supplies no evidence that the player could produce an effective hook on demand.

Chromium rendered all 154 authored Listen clips with the pop backing where applicable and all 12 complete pop unit songs. The local offline renderer used 24 kHz. Roughly 69 minutes of audio had nonzero RMS, no missing sounds and peak absolute amplitude below 0.87. These are sample checks, separate from the five-flavour loudness and takeover tests. We auditioned short extracts from every unit’s song and selected lesson comparisons, including a before and after listen for the U08 bass and U12 inner voice. Other examples, dictations, backing and reference variants had code, event and score checks. An uninterrupted audition of every version and a listening panel remain open. The paired-example [regressions](../../../content/core/U09/listening.test.ts) test fixed pitch, rhythm and part relationships, including the time of the reversed figure. Classroom audibility still needs checking with different hardware and listeners.

The authoring checks passed for U06–U17 after focused reruns on revisions. The isolated 23-file run covering music, course, song, Make and grader checks passed 609 of 610 tests. Its one outstanding failure involved a sustained C in J3.L04. After that lesson changed, all 49 tests in the affected course file passed. The U13 unit song passed all three of its checks again after the guitar adjustment. A dedicated Playwright run of U13 passed the existing balance, peak, low end, contrast and takeover checks in all five flavours, with 2.1 LU between the loudest and quietest versions. The test used the existing recorded targets.

## Comparing drafts and carrying a phrase into Studio

The intermediate simulation raised two questions that apply to other Makes, including U11.L01. The [browser checks](../../../app/src/lesson/e2e/make-backing.pw.ts) use a fresh 146 BPM performance in J1.L01. A four-bar vibes phrase and closed hats stay fixed while the learner rewrites the ride.

- **Medium, corrected** · The first replay dropped the Jazz-soul bass and Rhodes. The [draft player](../../../app/src/lesson/MakePractice.tsx) now takes the editor’s backing, mix and selected bars for the other draft. The new test failed on the missing instruments before the fix. In the revised session it heard both versions with the same accompaniment, compared the drafts in both directions, muted the bass and turned the backing off. Soloing an original part remains a separate action.
- **Low, clarified** · In the example the timing, pitches, sounds and gains of bars 5–8 repeated bars 1–4, including the accompaniment. Studio’s four-bar view preserved the phrase. The Make explains how to display both passes with Length. The test plays the saved sketch and verifies the repeating music at the original tempo.
- **Medium, corrected** · A second pass can matter even if the attacks and notes repeat. [Save tests](../../../app/src/studio/piece-read.test.ts) now protect a change of gain or filter cutoff in bars 5–8. Another browser case checks a one-bar beat in U01.L08. The new sketch shows both bars of the waltz accompaniment, including the second bass note. The check covers new saves. Existing sketches and manually chosen lengths are untouched.

These are comparisons of scheduled musical events and browser output levels. A musician should still test the ease of following the ride across the switch and of finding a second pass in Studio.

## U06 · The long way home

**The long way home** turns a four-chord vocabulary into an arrangement. Different rates of change, bass inversions and comping should distinguish sections without a new key. Keep the early previews of sevenths and parallel motion as sounds. Defer naming the full family until U12. The opening unit still needs a novice pacing trial.

**U06.CP** asks for numerals in code, a descending bass and a change of harmonic pace. The Make accepts rotations. It tests a cycle independently of the starting chord. Singing and harmonic identification are diagnostic here. In C2, test whether the same player can leave that cycle to cadence.

| Lesson | Checks | Finding, revision and test of transfer |
| --- | --- | --- |
| [U06.L01](../../../content/core/U06/L01/lesson.mdx) The Seven Chords | 4, 5 | Replace fixed ideas of major and minor mood with the audible gap above each root. Sing a top note into the next part. |
| [U06.L02](../../../content/core/U06/L02/lesson.mdx) Roman Numerals | 5, 6, 7 | Keep the visible chart while learning the notation. Recall vi first in C and then in G and compare the roots with bass. |
| [U06.L03](../../../content/core/U06/L03/lesson.mdx) Home, Away, Tension | 4, 5, 6 | Functional names can distract from duration. Imagine the return one bar too early before identifying the intervening sound. |
| [U06.L04](../../../content/core/U06/L04/lesson.mdx) Endings | 4, 5, 6 | Separate an open pause on V from a close on I. Compare C and E under the final chord and explain the choice. |
| [U06.L05](../../../content/core/U06/L05/lesson.mdx) Hear the Bass First | 3, 4 | Bass is evidence of a root only in context. Try the third beneath a fixed chord, then recover its numeral. |
| [U06.L06](../../../content/core/U06/L06/lesson.mdx) The Four-Chord Schema | 4, 5 | Preserve all rotations. Count a silent bar before restarting elsewhere and listen for a different sense of arrival. |
| [U06.L07](../../../content/core/U06/L07/lesson.mdx) Doo-Wop & Three-Chord Rock | 4, 5, 6 | Keep the progression fixed while comparing blocked and broken attacks. Keep arpeggiation optional. |
| [U06.L08](../../../content/core/U06/L08/lesson.mdx) Harmonic Rhythm | 4, 6, 8 | Move the fastest changes between the opening and closing bars without moving the beat. Check the same skill later in U15. |
| [U06.L09](../../../content/core/U06/L09/lesson.mdx) Chord Dictation Workshop | 2, 3, 4 | Make explicit when the chart is given. Reconstruct by ear earlier in the lesson, then comp around a late bass entry. |
| [U06.L10](../../../content/core/U06/L10/lesson.mdx) Seventh Colour (preview) | 4, 6 | Earlier comparison changed the tune. The same piano and bass now carry both versions, with the extra B, G, C and F in the Rhodes alone. |
| [U06.L11](../../../content/core/U06/L11/lesson.mdx) Slash Chords & Walking Down | 4, 5 | Use the actual root placement call. Walk from C through B toward Am. Distinguish the added G under Am from an inversion. |
| [U06.L12](../../../content/core/U06/L12/lesson.mdx) Comping Patterns | 4, 6 | Tap gaps around the tune before coding attacks. Return to this rhythm on the left-hand voicings of U12.L06. |
| [U06.L13](../../../content/core/U06/L13/lesson.mdx) Parallel Chords | 4, 5 | Avoid implying all deep house requires these chords. Track the fixed shape and offbeats as the bass moves outside C major. |

## U07 · Somewhere to land

**Somewhere to land** uses a one-bar break to put the last hook in relief. The waltz reading remains a separate sketch, so a change of meter does not get forced into this song. L11 belongs after L02, where the effects of delay and reverse can still be heard against a fresh motif.

**U07.CP** tests a chord landing with decoration, phrase reply and pickup reading in 3/4. It asks for a returning idea with a different bar. C2 combines that demand with the harmonic ending. X1 must still ask for a new phrase by ear.

| Lesson | Checks | Finding, revision and test of transfer |
| --- | --- | --- |
| [U07.L01](../../../content/core/U07/L01/lesson.mdx) Shape | 4, 6, 9 | Trace an eight-bar arc and sing what follows its highest note. Keep the contour available to read for this visual task. |
| [U07.L02](../../../content/core/U07/L02/lesson.mdx) Motif & Variation | 4, 5 | Tap the earlier phrase from memory. Which single changed bar keeps a compact hook recognisable? |
| [U07.L03](../../../content/core/U07/L03/lesson.mdx) Landing on Chord Tones | 4, 5, 6 | Hear A over F and G before naming it. The same pitch changes role when harmony moves. |
| [U07.L04](../../../content/core/U07/L04/lesson.mdx) Passing & Neighbour Tones | 4, 5 | Try a passing move before the band enters and a turn afterwards. Remove one and decide whether the phrase needs it. |
| [U07.L05](../../../content/core/U07/L05/lesson.mdx) Leaning & Holding | 4, 6 | Time a delay of the landing over a fixed cadence. Listen again for a held note against changed harmony in U13. |
| [U07.L06](../../../content/core/U07/L06/lesson.mdx) Question & Answer | 4, 6 | Improvise replies while the four bars are empty. Stop before writing, so the phrase must survive a gap. |
| [U07.L07](../../../content/core/U07/L07/lesson.mdx) Call & Response | 4, 6 | Leave the first beat of the answer free. Contrast two players answering with a single voice changing register. |
| [U07.L08](../../../content/core/U07/L08/lesson.mdx) Pickups | 4, 5 | Tap through the rest up to the pickup. Count from there to the next downbeat before editing. |
| [U07.L09](../../../content/core/U07/L09/lesson.mdx) Reading Lead Sheets | 3, 5, 6 | The chart is already visible. Treat this as assisted reading and try a fresh 3/4 Studio reconstruction separately. |
| [U07.L10](../../../content/core/U07/L10/lesson.mdx) Hook Lab | 4, 5, 6 | Retire the complete draft tune. Tap in the break and invent a hook from a single G. Preserve single-pitch rhythmic invention. |
| [U07.L11](../../../content/core/U07/L11/lesson.mdx) Turn It Around | 4, 6 | Remove the stock beat from the illustration. Carry the figure from L02 into a delay and distinguish reversing from turning it upside down. |

## U08 · Ground floor

**Ground floor** lets kick and bass alternate in one chorus and move together in the others. The stop tests whether a groove is still imaginable in silence. L06 before L05 lets the learner compare lock and space before returning to bass by ear. This unit deliberately shares the next checkpoint.

| Lesson | Checks | Finding, revision and test of transfer |
| --- | --- | --- |
| [U08.L01](../../../content/core/U08/L01/lesson.mdx) Roots Down Low | 4, 5 | Sing the roots before filling them. Test the same figure as opening and goodbye. |
| [U08.L02](../../../content/core/U08/L02/lesson.mdx) Root–Five–Octave | 4, 5 | Keep two attacks fixed and compare third, fifth and octave. Check how a jump changes the tune above it. |
| [U08.L03](../../../content/core/U08/L03/lesson.mdx) Walking Up to It | 4, 5 | Aim at the following root from both sides. Check octave mistakes across the repeat as well as inside the bar. |
| [U08.L04](../../../content/core/U08/L04/lesson.mdx) Lock with the Kick | 4, 6 | Turn an earlier hook rhythm into a shared hits pattern. Move a single hit and listen for both players. |
| [U08.L05](../../../content/core/U08/L05/lesson.mdx) Bass Dictation & Tone | 2, 3 | The backbeat obscured attack. Three bass sounds now play one bar alone before piano enters. A common low-pass setting does not imply identical brightness. |
| [U08.L06](../../../content/core/U08/L06/lesson.mdx) Kick and Bass, One Line | 4, 5 | Make room by shortening the bass against the kick. Listen across choruses and compare that with a lock. |

## U09 · Turn it around

**Turn it around** gives the intro, reprise and longer outro jobs beyond marking time. The last exercise should make a listener miss a particular part before it returns.

**U09.CP** joins the bass, staggered entrance and groove-lock tasks. For this groove comparison only, pitched bass and real drums must each sound in two or more bars of the first verse and chorus. Bass holds count. A sparse return or two-bar break can work. A kick labelled bass and the single-bar mask fail. C3 still calls for a full verse–chorus demonstration lasting at least 90 seconds.

| Lesson | Checks | Finding, revision and test of transfer |
| --- | --- | --- |
| [U09.L01](../../../content/core/U09/L01/lesson.mdx) Phrases Make Sections | 5, 6 | Grow a two-bar idea toward two different endings. The learner now chooses the openings too. |
| [U09.L02](../../../content/core/U09/L02/lesson.mdx) Verse & Chorus | 4, 5 | Mute the tune after writing a chorus. Ask which other part signals the change. |
| [U09.L03](../../../content/core/U09/L03/lesson.mdx) AABA & Strophic | 4, 5, 6 | Compare a step and leap into the end of B. Predict where A comes back. |
| [U09.L04](../../../content/core/U09/L04/lesson.mdx) The Energy Curve | 4, 6 | Work backwards from a tapped chorus. Check the build across the boundary, separating intensity from a melody peak. |
| [U09.L05](../../../content/core/U09/L05/lesson.mdx) Arranging in Code | 4, 5, 6 | Stagger the entries over drums. Exchange their order and see how the start of the verse changes. |
| [U09.L06](../../../content/core/U09/L06/lesson.mdx) Endings | 4, 5 | Imagine the last sound first. Ask what earlier event gives away the coming stop. |
| [U09.L07](../../../content/core/U09/L07/lesson.mdx) Carve It | 4, 5, 6 | The four-bar source previously carried sixteen bars of arrangement metadata. Match its events to the full chorus and identify who disappears. |

## U10 · After dark

**After dark** crosses from A minor into a C minor bridge and returns to a final chorus. L05 into L06 is an important return to the learner’s own work. Save the major V for a deliberate comparison with the circulating Aeolian version.

**U10.CP** revisits parallel and relative keys, minor numerals and different ascending and descending forms. The Make moves from Aeolian to a landing. C4 separates those jobs across verse and chorus. Ask a listener where the ending first became predictable.

| Lesson | Checks | Finding, revision and test of transfer |
| --- | --- | --- |
| [U10.L01](../../../content/core/U10/L01/lesson.mdx) The Dark Twin | 4, 5 | Trade me and le between question and answer. Reuse an old phrase shape in a contrasting bridge. |
| [U10.L02](../../../content/core/U10/L02/lesson.mdx) Relative & Parallel | 4, 5, 6 | Follow the same numbers through changing scale calls. Predict the last note over the new bass. |
| [U10.L03](../../../content/core/U10/L03/lesson.mdx) Hearing Minor | 2, 3, 5 | Remove the third and test what still communicates minor. Preserve the unlabelled listening and dictation. |
| [U10.L04](../../../content/core/U10/L04/lesson.mdx) Minor-Key Chords | 4, 5, 6 | G to C can be a local arrival inside A minor. Keep C singing as it becomes the third of Am. |
| [U10.L05](../../../content/core/U10/L05/lesson.mdx) The Aeolian Loop | 4, 5 | Try reserving high A for the second half. Compare the same tune against C as a possible centre. |
| [U10.L06](../../../content/core/U10/L06/lesson.mdx) Raise the Seventh | 4, 5 | Update a remembered loop, accounting for both numeric and chord-derived bass. Compare G and G♯ approaching A. |
| [U10.L07](../../../content/core/U10/L07/lesson.mdx) The Andalusian Cadence | 4, 5 | Walk down and pause on E. Try E under the full descent. Hearing it as V is one contextual reading. |
| [U10.L08](../../../content/core/U10/L08/lesson.mdx) Melodic Minor | 4, 5 | Keep the unaccompanied-by-drums comparison. Separate the textbook descent from choices over E and Strudel’s ascending form used both ways. |
| [U10.L09](../../../content/core/U10/L09/lesson.mdx) Minor Melodies | 2, 4 | Hear the pickup, read the answer and rebuild the spiritual from both sources. A supplied rhythm makes this assisted reconstruction. |

## U11 · Down on C

**Down on C** moves from a guitar entrance and two vamps to four twelve-bar choruses. A shuffle is one choice of feel. A blues chorus means a trip around the form. It can carry a different tune each time.

**U11.CP** builds scales, charts the form and swings an existing line before the Make. The Make now checks the moving opening call in three specified windows and three distinct replies in the spaces. A changed key or register can preserve the figure. Missing the opening or simply repeating the answer fails. C5 and X2 turn that map into two choruses and a separate bass, changes and melody transcription.

| Lesson | Checks | Finding, revision and test of transfer |
| --- | --- | --- |
| [U11.L01](../../../content/core/U11/L01/lesson.mdx) Five Notes, Many Tunes | 4, 5, 6 | Remove the promise that five notes cannot clash. Try sustaining C over G, then moving it to D. |
| [U11.L02](../../../content/core/U11/L02/lesson.mdx) The Minor Pentatonic Riff | 4, 5 | Replace a ready-made riff with one A. A scale change alone cannot create a moving opening. |
| [U11.L03](../../../content/core/U11/L03/lesson.mdx) Blue Notes | 4, 5 | Distinguish two quick piano pitches from a continuous vocal bend. Borrow the rhythm of the earlier riff. |
| [U11.L04](../../../content/core/U11/L04/lesson.mdx) The Dominant Seventh | 4, 5, 6 | Distinguish the dominant seventh shape from its job. Follow E♭ over C7 and F7. |
| [U11.L05](../../../content/core/U11/L05/lesson.mdx) Twelve Bars | 4, 5 | A shared symbol on root bass used to suffice. Check pitch sets on the chords part for 11 of 12 bars, including later attacks. Accept a quick change and altered register. |
| [U11.L06](../../../content/core/U11/L06/lesson.mdx) Quick Change & Turnaround | 4, 5, 6 | Recover the chorus in G. Place a brief reply at the quick change and a longer one at the turnaround. |
| [U11.L07](../../../content/core/U11/L07/lesson.mdx) Shuffle | 4, 5, 6 | Keep tempo fixed before varying swing. Compare a note on the beat with a note between beats. |
| [U11.L08](../../../content/core/U11/L08/lesson.mdx) Riffs & Response | 4, 5 | Invent a call for an existing reply. Rebuild as much of the chorus as possible in Studio without the scaffolding. |

## U12 · Seventh heaven

**Seventh heaven** assigns common tones and small moves to players. The bridge’s fifths cycle and the four-bar turn are a useful check on context. The isolated loop can restart on Am7 while the song moves into its chorus. Hear that join before approving a substitution. The more demanding voicing and naming lab is separated from the guide-tone step by Gym 13.

| Lesson | Checks | Finding, revision and test of transfer |
| --- | --- | --- |
| [U12.L01](../../../content/core/U12/L01/lesson.mdx) Major 7 & Minor 7 | 4, 5, 6 | Revisit U06 with names. Hum the descending sevenths and decide which two are worth retaining in a thinner chorus. |
| [U12.L02](../../../content/core/U12/L02/lesson.mdx) Dominant vs Major 7 | 4, 5 | Keep the highest voice fixed while the inner seventh descends. Dropping drums helps. Repeat the test with the moving voice on top. |
| [U12.L03](../../../content/core/U12/L03/lesson.mdx) Half-Diminished & Diminished 7 | 4, 5, 6 | Sing the fifth of Bm7 before lowering it. Distinguish that alteration from lowering the seventh again. |
| [U12.L04](../../../content/core/U12/L04/lesson.mdx) Diatonic Sevenths in Major | 4, 5 | Test one harmonic order as both introduction and ending. Move the same numerals to another key. |
| [U12.L05](../../../content/core/U12/L05/lesson.mdx) Sevenths in Minor & Guide-Tone Preview | 4, 5 | Sing one guide-tone thread against bass alone. Identify the held pitch that changes its role when the roots move. |
| [U12.L06](../../../content/core/U12/L06/lesson.mdx) Seventh Ear Lab & Left-Hand Voicings | 4, 5, 6 | Revisit comping. Remove and restore the bass beneath a rootless hand. The dictionary call alone cannot certify voicing judgment. |

## U13 · Ahead of the beat

**Ahead of the beat** uses a one-bar stop, a triplet bridge and a four-bar answer before the last chorus. Sustained learner pushes exposed a B3 underneath a retained guitar C4 over an alternate Em7. Lowering just that guitar note an octave keeps the Am triad and clears the close clash. The Indie acoustic guitar needed a small gain reduction after this inversion.

**U13.CP** pairs seventh numerals with two staff readings, 6/8 ties and 4/4 triplets. The groove and L01 now require two different sounding pitch classes to carry a chord across the beat. A third and seventh can work. A short stab can be syncopated, but does not demonstrate this held push. A whole beat early into a new bar is accepted as in the original exercise. No universal rule about how syncopation works is inferred. The checkpoint opens Jazz and Rhythm.

| Lesson | Checks | Finding, revision and test of transfer |
| --- | --- | --- |
| [U13.L01](../../../content/core/U13/L01/lesson.mdx) Pushes & Anticipations | 5, 6, 7 | Test sustain past the foot tap. A clipped chord, rest, kick or single note in octaves cannot supply the held harmony. |
| [U13.L02](../../../content/core/U13/L02/lesson.mdx) Sixteenth Grooves & Ghost Notes | 5, 6 | Keep the backbeat audible, then balance quiet snare hits. Compare by ear before reading the velocities. |
| [U13.L03](../../../content/core/U13/L03/lesson.mdx) Ties Across the Beat | 5, 6, 7 | Use two hands to separate pulse and piano attacks. Distinguish a tie, a rest and a fresh note. |
| [U13.L04](../../../content/core/U13/L04/lesson.mdx) Compound Meter | 5, 6, 7 | Shift weight under six equal hats. Preserve the 6/8 Studio experiment against 3/4 with equal bar durations. |
| [U13.L05](../../../content/core/U13/L05/lesson.mdx) Triplets | 5, 6, 7 | Change only the subdivision against four steady beats. Decide which players should make the change. A new test rejects one bar of triplets followed by three silent bars. The bridge needs the pulse through all four. |
| [U13.L06](../../../content/core/U13/L06/lesson.mdx) Rhythm Dictation II | 4, 5, 6 | Recover the two-bar call and place the reply’s offbeats. Return to an unfamiliar kick pattern in Gym. |

## U14 · Four colours

**Four colours** separates G, D, F and E centres and asks for a new choice over D in the outro. Different modes on the same home in L06 are essential. A genre label or one isolated note cannot establish a mode.

**U14.CP** checks two scale edits, pad construction and modal numerals. In D Mixolydian the required C can sound in the harmony or the riff. Bringing the colour specifically into the riff is a further choice. C6 offers longer Dorian or Mixolydian development.

| Lesson | Checks | Finding, revision and test of transfer |
| --- | --- | --- |
| [U14.L01](../../../content/core/U14/L01/lesson.mdx) Modes as Colours | 4, 5, 6 | Remove the blanket claim that all previous music was plain major or minor. Sing F into G against the bass. |
| [U14.L02](../../../content/core/U14/L02/lesson.mdx) Mixolydian Rock | 4, 5, 6 | Use the rhythm of the old riff over new chords. Test that the guitar can leave room for the organ. |
| [U14.L03](../../../content/core/U14/L03/lesson.mdx) Dorian ♮6 | 4, 5 | Change only B to B♭ on the shanty’s climb. Try B before and after the arrival of G major. |
| [U14.L04](../../../content/core/U14/L04/lesson.mdx) Lydian Glow | 4, 5, 6 | Remove the default kit from the demonstration. Compare a sustained B over low F before and after the song beat enters. |
| [U14.L05](../../../content/core/U14/L05/lesson.mdx) Phrygian Edge | 4, 5, 6 | Recall the last two roots of the Andalusian descent and land on E minor. Can the riff alone suggest the mode? |
| [U14.L06](../../../content/core/U14/L06/lesson.mdx) Mode Lab | 5 | Treat brightness as a possible description. Follow the delayed backwards entrance visually or in stereo. Rebuild a riff on a different tonic. |

## U15 · Visitors

**Visitors** carries notes outside the key from the intro into applied chords in the verses, then to longer chains and an instrumental solo. The historic progressions are a vehicle for original playing. The opening melody of the transcription standard stays hidden. The parallel CF-T sessions test whether the player can find the form and bass before relying on harmonic names.

| Lesson | Checks | Finding, revision and test of transfer |
| --- | --- | --- |
| [U15.L01](../../../content/core/U15/L01/lesson.mdx) Chromatic Degrees | 4, 5 | Compare fi rising and te falling with te rising in minor. Distinguish a written pitch alteration from a slide. |
| [U15.L02](../../../content/core/U15/L02/lesson.mdx) Five of Five | 4, 5, 6 | Raise the 3rd of Dm before adding the seventh. Follow that pitch through the following G. |
| [U15.L03](../../../content/core/U15/L03/lesson.mdx) Visiting Other Chords | 4, 5, 6 | Choose a target and test whether the seventh is necessary. For F, the outside note B♭ falls to the third, A. |
| [U15.L04](../../../content/core/U15/L04/lesson.mdx) Tonicization | 4, 5, 6 | Check the low semitone approach before trying an inversion. Compare the diminished seventh with a V7 to the same target. |
| [U15.L05](../../../content/core/U15/L05/lesson.mdx) Dominant Chains | 4, 5, 6 | Remove the pop backbeat under the dance-band chops. Work back from C and give the trumpet a guide-tone slide. |
| [U15.L06](../../../content/core/U15/L06/lesson.mdx) Hearing Secondaries | 2, 3, 4 | State both required dominant arrivals. A leading-tone chord can be an additional approach. Compare the two bars against the tune. |

## U16 · Borrowed light

**Borrowed light** puts mixture under a stable melody. The sax solo returns to Aura Lee from earlier transcription. The A major close of the bridge points straight into the C major chorus. A loop audition alone misses that relationship.

| Lesson | Checks | Finding, revision and test of transfer |
| --- | --- | --- |
| [U16.L01](../../../content/core/U16/L01/lesson.mdx) The Sad IV | 4, 5 | Make sadness one possible description. Compare A♭ against held C when F changes quality. |
| [U16.L02](../../../content/core/U16/L02/lesson.mdx) ♭VI & ♭VII | 4, 5 | Sing C D E through two different paths home. The same pitches can be fifths in one path and thirds in the other. |
| [U16.L03](../../../content/core/U16/L03/lesson.mdx) ♭III & Minor Plagal | 4, 5, 6 | Try the 3+3+2 organ accents in the riff, then rest at the chord change to reveal E♭. |
| [U16.L04](../../../content/core/U16/L04/lesson.mdx) Picardy & Dorian IV | 4, 5 | Compare a held common E with a tune moving from C to C♯. Check the bridge in its actual song context. |
| [U16.L05](../../../content/core/U16/L05/lesson.mdx) Mixture Lab | 4, 5 | Keep the sax line fixed. A long C can sound as the ninth of B♭. Trial a borrowed ending under an earlier self-authored tune. |

## U17 · The long way round

**The long way round** tests multiple kinds of arrival. Listen across the join from the lifted phrase ending on D into the last chorus starting on D. The ear can reinterpret that chord in retrospect.

**U17.CP** still asks for chromatic numerals in G, a lift from G to A and a pivot read in F and C. Its Make now offers one F instead of a complete chorus melody. Changing the key plan alone leaves a missing tune. A spare four-note hook can pass. C7 and CF-A must still prove that colour and lift serve an entire song. CF-T remains an independent transcription task with separate evidence.

| Lesson | Checks | Finding, revision and test of transfer |
| --- | --- | --- |
| [U17.L01](../../../content/core/U17/L01/lesson.mdx) Pivot Chords | 4, 5, 6 | Compare two shared chords. The optional melodic check listens for F♯ over D7 in bar 7. A new key plan alone does not establish a listener’s sense of arrival. |
| [U17.L02](../../../content/core/U17/L02/lesson.mdx) Truck-Driver & Direct Modulation | 4, 6 | Separate a change of key from a change of instruments. Apply the plan after arranging the sections, then test each part alone. |
| [U17.L03](../../../content/core/U17/L03/lesson.mdx) Hearing Key Changes | 4, 5 | Ask when a further cadence would be needed. A single chromatic note cannot prove the music has settled elsewhere. |
| [U17.L04](../../../content/core/U17/L04/lesson.mdx) Transcribing Through a Key Change | 2, 3, 5 | Recover bass roots in two keys and rebuild the lift later without a template. Compare numeric lines with chord names. |

## Retention and remaining questions

Gyms 1–3 follow motif, phrase and hook work. Test a new contour or a pickup before replay. Gyms 4–7 run from bass through arrangement and C3. Try a different kick under an earlier bass and mark the first unmistakable chorus entrance. Gyms 8–12 straddle minor, pentatonic and blues. Hear the last step into home, then follow a full chorus by ear. Gyms 13–16 revisit guide tones, ties, subdivision and modality. Compare a single moving note over a stable root with a stable note over changing roots. CF-T interrupts that sequence with the staged standard transcription. In Gyms 17 and 18, attempt the key map of fresh music and use the same test to challenge the C7 lift before CF-A. Use these questions as informal follow-ups to the existing Gym exercises.

First human trials should prioritise U06 terminology load, the one-note starters and the handoff from U12 to U13. Check the U08 attacks on small speakers, the U12 inner seventh in hearing devices and the reversed figure on a mono setup. Ask learners to work first from memory and then with a hint. Compare the next day’s unaided version on another tonic and retain the learner’s reasons for keeping or rejecting a revision. The authoring and rendering evidence can rule out particular implementation errors. It cannot establish independent perception, stylistic fluency, long-term retention or a satisfying finished performance.
