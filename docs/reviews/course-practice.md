# Learning to make music in Oak

Review on 22 December 2026

A useful test of a lesson is whether the learner can predict a change, hear it, write a different example and explain which musical choice survived the edit. The clearest gap was the move from a worked example to the learner’s own version. Several exercises also rewarded the right sound in the wrong place, or a plausible chord outside the requested key.

## What we checked

A simulated student worked through fresh and seeded local profiles. The walkthrough covered first sound, Quiet mode, a first sketch, mistakes and retries, saving and returning, listening, transcription, practice, review, the course map, progress, goals, the album, the optional tracks and settings. A second agent reviewed the music and Strudel as an educator. We compared the written instructions with the notes, chord tones, attack times and gain values that Strudel produced. We tried musically valid alternatives as well as near misses.

The inventory comes from [the registries](../../content/index.ts) and [the lesson loader](../../content/lib/load.bun.ts), excluding the sample. The 185 lessons contain 1,261 steps. All 143 skills appear in lesson exercises. The 185 composition steps between them name 131 skills. Some skills, such as vocal pitch matching, are better assessed in performance. The course also has 69 drill families, 17 checkpoints, 27 unit songs and 20 capstone projects.

| Area | How to check transfer | Result of this review |
| --- | --- | --- |
| First listening and Strudel | Follow one instrument through the first loop. Explain a rest, a group and the first note. | The listening preview explains the code in context. It leaves the later graded tools locked. |
| Pulse, rhythm and meter | Move one attack while keeping the notes. Regroup six eighths as two groups of three and three groups of two. | Studio’s **Move the note** compares both rhythms and can restore the first. U13.L04 spells out the 12/8 reply and offers a separate 3/4 variation to try in Studio. |
| Pitch, notation, ear and voice | Read a count, sing or imagine the next pitch, then check the roll or staff against the sound. | Quiet mode gives a listening prompt. Wrong choices now suggest a specific comparison for the next listen. Modal review can isolate the changing pitch or play it against its chord. |
| Dynamics, articulation and melodic shape | Make a rising tune softer. Try the other way round. Then decide which bar should stand out in a longer phrase. | U03.L09 adds a listening comparison and a writing exercise. U07.L01 separates a high note from a climax. U09.L04 carries the same idea into a build. |
| Scales, chords and voice leading | Keep the degree number and change the scale. In C major, compare D7 with Dm7 and G7. | Review connects the half-step to `n()` and `.scale()`. U12.L04 checks the chord against the key while allowing inversions. A missing, silent or unpitched line cannot earn credit for staying in key. |
| Jazz and layered rhythm | Swing six ride hits, close the hat on 2 and 4, then write a bass part against changing chords. | J1.L01 checks the skip notes beat by beat. J2.L02 distinguishes the required cadence from the optional minor melody. R3.L01 checks the bass roots and the three starts while allowing a pickup. |
| Timbre, effects and mixing | Hold the source constant. Change one parameter and compare the attack, decay, space or balance. | The sound and production tasks give a listening target. A gain value describes a control setting. The learner judges perceived loudness and the effect tail by ear. |
| Transcription, form and arranging | Copy a line, write a reply, compare it with the band, then keep the preferred version. | The [listening room](../../app/src/listen/studies.ts) has 40 comparisons and [240 writing takes](../../app/src/listen/write/pieces.ts). The Toolbox now offers specific prompts for all 211 entries that support a blank attempt. |
| Practice and longer projects | Revisit an error, make a variation, save it and find it again outside the exercise. | The new checks use the learner’s current draft. They leave the course grade, review schedule and choice of finished version with the existing lesson, practice and Studio flows. |

## A five-minute check with a learner

1. Open the gain example in the Toolbox. Listen once, then choose **Try from memory**. Ask for four evenly spaced hats with one accent. Ask which beat will stand out before pressing Play.
2. Open **Check a bar by ear**. Choose the count they heard and find it in the code. Give two hits the same high gain. Can they bring out one without changing the rhythm?
3. Add a low part. Listen alone and in the full bar. Open the sketch in Studio and keep a version that makes the beat easy to follow.
4. On another day, ask for a different accent in a new rhythm without showing the example. Ask what changed and what stayed fixed.

The bar display groups simultaneous notes and reports written starts before effects. It deliberately gives no score for a creative choice. The browser checks use disposable learners, recorded microphone fixtures and a scripted tutor. They cannot establish recall after a delay, the comfort of singing into a real microphone or the quality of a live tutor response. The clean learner saw the missing-media instructions for the optional trance walkthrough. In a separate temporary folder, all nine files from a local backup matched their recorded hashes. The tool lists for the seven steps now link `.o()` to Orbit and `.att()` to the amplitude envelope. The walkthrough checker rendered all seven steps successfully in Chromium. The video, helper and source files stay outside the app bundle.

Most sustained writing is in common time. All 27 unit songs and all 20 capstones default to 4/4. The meter studies, U13 and the rhythm track give a way to practise other groupings. A useful follow-up with a human learner is to ask for a finished short piece in a different meter and see where pulse, editing or arrangement breaks down.

## Keeping the learner’s work

Two timing failures changed what a learner heard or saved. Both reproduced on the earlier build.

- In the mastering project, a paste just as the editor opened could disappear. The original, louder arrangement played instead. Workbench now loads the initial draft once. [The regression check](../../app/src/capstone/e2e/master-reset.pw.ts) pastes a quiet mix at editor registration. A separate check verifies the gain applied to the reference recording.
- In Transcribe, the first save could clear a later section name. The waveform and form editor now share the latest list of sections until its save finishes. [The regression check](../../app/src/transcribe/e2e/w6-own-audio.pw.ts) holds back two writes while the learner names three sections. It checks all three labels on the server and after a reload. The same suite checks section boundaries, backup export and the form written into Strudel.

The swing warm-up test uses a 25-minute session. After U11.L07, the simulated learner’s overdue sets could use all the time in a 20-minute session. We compared both plans across seven learner days. The longer plan included the new swing set on every day. The scheduler and the learner’s own session length are unchanged.

## Jazz repertoire

Two [repertoire records](../../content/repertoire/index.ts) now have full teaching settings. Each has a separate ABC reading of the printed vocal line. Tests compare pitch, attack and release for every note and check the engraved lead sheets.

- [I Got Rhythm](../../content/repertoire/i-got-rhythm/song.ts) follows [New World Music, 1930, pp. 4–5](https://commons.wikimedia.org/wiki/File:George_Gershwin_and_Ira_Gershwin_-_I_Got_Rhythm.pdf), including the closing two-bar tag and 83 note attacks. JC3 checks the 32-bar head against this refrain and the J4.L04 model. A matching bar counts once even when both sources share it.
- [Body and Soul](../../content/repertoire/body-and-soul/song.ts) follows [Harms, 1930, pp. 5–7, Baylor University](https://digitalcollections-baylor.quartexcollections.com/Documents/Detail/body-and-soul-from-threes-a-crowd/2220259). Oak takes the first ending and moves all 130 note attacks up a semitone. The bridge moves to D, then C, before returning to D♭. JC4 also offers Georgia on My Mind. Only changes the learner makes can earn credit for reharmonization.

The setting notes document reductions to the accompaniments. A musician must still check each edition before its historical transcription becomes eligible for the ladder. [Original Oak studies](../../server/src/services/studies.ts) remain available.

## Browser coverage and test time

The [runner](../../scripts/e2e-parallel.ts) sums test durations across workers. The last measurement behind the project budgets was the unit-song run at `d94f3722`. The later walkthrough project had no budget and would fail the coverage check even with every assertion green.

We compared the spec paths in that commit with the 22 December 02:34 UTC run on this laptop. The increments below use the recorded duration of each new project and file pair and the named new tests in existing files, capped at the net increase in case count per file. The two new browser cases in this review took another 26.5 seconds for modal listening and 9.3 seconds for rhythm editing. Values are minutes of test time rounded by group. The tolerance remains 15% for each group and the overall limit is the sum of the groups.

| Group | New spec entries | Additional cases in existing files, including this review | Old minutes | New minutes |
| --- | ---: | ---: | ---: | ---: |
| Lessons | 71 | 6 | 59.7 | 86.4 |
| Daily practice | 74 | 15 | 24.4 | 55.0 |
| App features | 72 | 15 | 44.1 | 70.0 |
| Strudel | 9 | 8 | 28.0 | 29.3 |
| Voice | 2 | 0 | 2.4 | 4.6 |
| Transcription | 8 | 13 | 3.5 | 10.5 |
| Workbench | 5 | 7 | 1.3 | 2.5 |
| Walkthrough | 2 | 0 | 0 | 0.6 |
| Journey, review and audio | 0 | 0 | 42.3 | 42.3 |
| **Total** | **243** | **64** | **205.7** | **301.2** |

The previous six-worker run reported 315.6 minutes of test time. We used four workers on the shared machine to reduce contention during timed audio checks. No browser project is excluded.

## Verification on this Mac

The [post-release run](oak-3/verification.md#follow-up-after-the-300-release) covers the previously deferred scores and the walkthrough with its original files. All 28,531 isolated tests passed with no skips or pending cases.

### Earlier practice audit

The full check passed type checking and lint. It recorded 28,245 unit passes, one optional walkthrough skip, four deferred repertoire comparisons and 37 desktop passes. The browser run took 84.1 minutes, with 289.1 minutes summed across tests. All timing groups met their limits. Of 2,049 listed cases, 2,047 passed after retries and two optional sound calibration and diagnostic runs were skipped. The runner returned exit code 1 because eight tests failed on the first pass.

We fixed the two editing bugs above and corrected test timing or setup in the lesson, practice, tutor, warm-up and tempo flows. A fresh four-worker run covered all eight affected files, both new regression cases and related Studio, Workbench and Toolbox checks. All 66 cases passed on the first attempt. The focused run took 4.2 minutes. We did not repeat the entire suite.

The installed Apple Silicon app passed its signature and runtime checks. A disposable learner played the bundled audio, edited a note, used Quiet mode, saved a sketch and reopened it after relaunch. The same check played a duet, corrected a note by ear, reloaded the draft, transferred it to Studio and followed the next lesson link on the course map.
