# What we checked and how to repeat it

23 December 2026 · Source tree based on 4d472257, Bun 1.5.0, Node 26.15.1, Chromium and the bundled Strudel engine. Tests used temporary data directories and disposable learner databases. There was no installation, publication or change to a personal profile.

[Course review](README.md) · [Blind student trials](learners.md) · [Independent assessment](assessment.md) · [Exercise index](exercises.csv)

## Follow-up after the 3.0.0 release

On 23 December the final isolated run passed **28,531 tests in 1,195 files** with zero failures, skips or pending cases. All 37 desktop tests passed. TypeScript, lint, generated specs, the two capstone content checks and the production build passed. The [browser selection](#browser-selections) passed 47 of 47 on the first attempt, covering 12 files. This was a targeted browser run.

The original review below records one skip and four deferred comparisons. The [walkthrough test](../../../content/validate/walkthroughs.test.ts) now ran against all seven original private step files. Their hashes, sizes and Toolbox references matched. The seven steps also rendered with the local sound pack. [Publishing](../../development.md#releases) requires the step files in place. A negative control with an absent source failed before packaging. The files remain outside Git and the desktop bundle.

The four [jazz comparisons](../course-practice.md#jazz-repertoire) run unconditionally. JC3 recognises a copy of either reference tune and counts a bar shared by both once. JC4 starts both songs at zero devices. On Body and Soul the first E♭m7 lasts into bar 2. A change at beat three of bar 2 replaces A♭7. The chart, checklist, assessment and tutor now agree. The first session waits for the analysis and allows recovery if the reference fails to load. Untagged Georgia drafts retain their song.

The new score exposed a separate L6 error. An extra dominant in the second half of a held bar earned full credit because the grader chose only the longest overlap. The [regression](../../../packages/grader/src/grade/decisions-wave6.test.ts) checks that the inserted chord costs the bar and names its beat. Repeating the right chord still passes.

Six offline renders covered both settings, the first eight bars of the JC3 preview, both JC4 starters and an edited Body and Soul. All 170 bars had audio, with no missing sounds and a maximum absolute peak of 0.814. These comparisons do not substitute for a musician's edition review.

The [native smoke test](../../../desktop/scripts/smoke.cjs) restores a temporary archive, reopens Appearance and checks focus and a single trusted right-arrow event on the font slider. It requires exactly one successful save against the restored revision and checks for 16 px and High contrast after reload. The earlier timeout had no saved font change. Its precise trigger was not established. The new test reports separately whether input arrived, Oak changed the value and the setting reached disk. Publication stops on any failure.

The signed build of course `1b2071a05729` passed the native smoke test and strict signature verification before and after it ran. All 819 web assets and 198 generated content files matched the build. The sound pack check verified 714 files. The temporary app contained no learner database or private walkthrough steps. This check used disposable profiles and left the installed app unchanged.

## Evidence at the close of the review

| Check | Result | Interpretation |
| --- | --- | --- |
| Types, lint, desktop and content | TypeScript passed across app, server, worklet, tutor, browser tests and packages. Biome passed. All 37 desktop tests passed. Generated specs were current. Full content check passed using the package backends. | One terminology warning at U03.L10 flags “swing” in the title and feedback for *Swing Low*. This is the name of the tune. Rhythm instruction on swing comes later. |
| Isolated test suite | 28,449 passed, zero failed, one skipped and four deferred across 1,193 files. | Covers course and content, player, scoring, audio, server, integration and simulated schedules. The local walkthrough step files were absent in the disposable profile. Four deferred tests depend on two historical jazz keys. |
| Authored musical cases | 5,018 lesson, 477 checkpoint and 298 project cases. Of 5,793 cases, 2,387 expect a pass and 3,406 expect a miss. | This counts examples in the source, separate from the number of test runner assertions. Many recognition and listening steps have no authored code tests. |
| Student browser routes | The initial 294-case run had 290 passes including two passes on isolated retry, two failures and two blocked by the earlier failure. A fresh 81-case run included all six of those cases and passed in full. A closing 46-case run also passed in full. | Overlapping selections. Both clean retests had zero skips, retries classed as flaky, or load-sensitive results. The entire 2,093-case browser library was outside these selections. |
| Song playback | All 27 song checks succeeded across the run and corrected reruns. Five arrangements per song, 165 learner contributions, 825 comparisons with the backing parts. | Checks loudness, peak, section changes and the student's part against the ensemble. Band recalibration and the optional per-part diagnostic were skipped. |
| Offline audio | 4,381 score uses yielded 3,788 distinct renders and 16,204 bars. No failed renders, missing sounds, full-score silence or peaks at or above full scale. Largest absolute peak 0.907. | A fixed render window and deterministic practice sample. See the limits below. |
| Independent challenge | All 219 positive controls passed. The assessor tried 1,902 variations and 25 focused counterexamples. All 25 had the intended outcome on retest. | These are deliberate attempts to elicit wrong decisions, with access to the solutions. Only the two diagnostic students worked blind. |

Two early unit runs during edits exposed stale project, milestone and ladder expectations. Those runs were stopped and superseded by a fresh complete test run with all files included. Corrections retained the musical requirements and tested the revised distinctions between release, help and evidence of independence. The results above report the individual checks.

The first browser batch exposed a checkpoint test tied to the previous input, an outdated Quiet progress expectation, a Studio seed affecting a transport check, and R1 navigation against a build taken during revisions. The follow-up built the course afresh and exercised the changed paths alongside their neighbours. Both the recognition error and a successful recovery matter. The R1 and R2 song tests initially saw new rubric parameters with an older schema during editing. After the definitions agreed, R1, R2, U13 and J1 passed together. R2, A2 and J3 also passed in the last sound retest.

## What was audible

The [score collector](../../../scripts/content/audition.mjs) follows the content loader and each exercise's playable fields. It includes every step example, fixed exercise audio and audio answer card, playable starters, the first passing Make per lesson and checkpoint, the passing project compositions and session starters, and the transcription rhythm guides. Duplicate code, meter and render span share one render. Authored wrong answers serve a different purpose and are outside the sound sweep.

- Listen in isolation and in context. The manifest includes 28 original composition calls, 73 separate parts, the two versions of all 40 Listening room pairs both solo and mixed, the 240 writing takes with accompaniment, ten original transcription studies, four Studio templates and 25 repertoire scores.
- The 23 backing groups supply 115 arrangements. The sweep used C major for key placeholders, 100 BPM except for 180 in 7/8. The unit song tests above check the actual song settings separately.
- For generated work, one seeded draw per declared level and category of the 66 underlying families gave 1,175 trials across 307 levels. The three interleaved families use those generators. Check positive duration and finite start and end times for cue, stimulus and resolution events. Of the trials, 1,033 had sounding stimuli whose score was rendered, and 1,067 had explicit expected answers checked through the answer grader. The other 108 require performances. The two counts overlap. A valid answer key can still present a poor question.
- The [renderer](../../../scripts/content/render-audition.mjs) uses local Web Audio at 24 kHz. A score fails on an error, a missing sound, RMS at or below 0.00001 or peak at or above 1. Ten scores had a quiet bar. Three solo parts enter late or drop out (U09.L07 hats, U11.L08 chords, A2.L09 voice). Five isolated starters leave space (U03.CP, J1.L03, U07.L08, U07.L09 and U09.L01). U09.L05 and the generated mask exercise deliberately remove sound. The check reports these bars so a future author can distinguish a rest from a broken part.
- The reviewing agent listened to all 28 new calls. On a second pass the U08 and R1 drum balance, U09 hats, J3 approach and J4 harmony were revised and heard again. The J3 approach had crossed 13 semitones where the ear was meant to follow a neighbour one semitone away. The assessor listened independently to six calls. Additional judgements appear in the three section reviews. We did not conduct human listening sessions or listen individually to every generated score.

A render can sound unconvincing at a safe peak. A very quiet layer can vanish behind a healthy one. Long cycles, keys, random variations and playback devices can produce results outside the chosen windows. Deliberate silence, an unusual tuning or an abrasive colour needs a musical reason, and a reviewer has to hear that reason.

## Checking what a passing grade means

Alongside the [assessor's tests](assessment.md), a second sweep submitted six variants of each of the 219 positive controls. It tried a single C, a plain four-beat kick, the original starter, zero gain on all parts, keeping only the opening bar, and dropping the first two bars. All controls passed. No bare C, unchanged starter or fully muted version passed. The kick alone worked in U01.L01, which asks for precisely those four beats.

A first pass found that [U13.L05](../../../content/core/U13/L05/lesson.ts) accepted triplets followed by three silent bars. It asks for every beat of every bar. The new negative example and minimum span catch that case. On retest, 12 tasks still allowed the first bar alone and 64 accepted a late start. These counts describe which mutations passed. Estimating an error rate requires separate judgements of the performances. Several assess a sound, a pitch relation, an effect or a specified later bar. For example, a cut can still demonstrate a reordered break in A2.L04. A future review should listen to the short answers at U00.L01, U11.L01–02, U11.L07, U12.L06, U13.L02, A1.L05–07, A2.L04, J3.L05 and R1.L02 before deciding whether any brief needs a stronger continuity requirement. A general ban on rests would reject good music.

The assessment tests also distinguish a tutor-assisted pass, a later unassisted miss, an earlier independent success and a reveal. They do not measure originality. A rubric cannot tell who imagined the idea or how much the player heard.

## Repeat from a checkout

Run in the repository root with dependencies, local pack and Playwright Chromium already available. Choose unused ports. Keep the temporary manifest, audio and test data outside the repository. The manifest includes reference answers. Never give it to a blind student.

```sh
export OAK_DATA_DIR="$(mktemp -d)"
export OAK_AUDITION="$(mktemp -d)"
bun run typecheck
bun run lint
bun test --isolate --parallel=5
bun run test:desktop
bun scripts/content/spec.ts --check
bun run content:check all
bun scripts/content/course-inventory.mjs "$OAK_AUDITION/exercises.csv"
diff -u docs/reviews/oak-3/exercises.csv "$OAK_AUDITION/exercises.csv"
bun scripts/content/audition.mjs
```

The closing test run also used Bun's timings file to schedule the files. There was no name or path filter. For sound, start the local test page in another shell from the root.

```sh
cd packages/strudel/e2e
node ../../../node_modules/vite/bin/vite.js --config vite.config.ts --port 7077 --strictPort
```

In the first shell run the following, then stop the temporary Vite process. Renders are reusable in the same directory if the engine, sample pack and render settings have stayed fixed. Use a fresh directory for a new review.

```sh
node scripts/content/render-audition.mjs
OAK_E2E_SHIFT=3350 SONGS_PAGES=3 node_modules/.bin/playwright test \
  -c packages/strudel/e2e/playwright.config.ts packages/strudel/e2e/songs.pw.ts --project autoplay
```

### Browser selections

Use zsh from the root. The following reproduces the selections in chronological order with a new build for each run. Wait for one batch to finish before starting another. The first includes the lesson walks, all checkpoint groups, writing from silence, live editing, capstone families, a multi-day journey and offline audio. The retests add more coverage of backing, Quiet mode, transcription, progress and narrow screens.

```zsh
specs=(app/src/lesson/e2e/{walk-*,w7-checkpoints,w6-checkpoints,w5-checkpoints,checkpoint,checkpoint-w3,checkpoint-line,make-checklist,make-revisit,exemplars,transfer,byear,preview-locks,investigate-feedback,edit-verdict,home-note,song-return,student}.pw.ts
app/src/answers/e2e/{listening,step-hearing}.pw.ts app/src/studio/e2e/{blank-phrase,composition,live-edit}.pw.ts
app/src/capstone/e2e/{first-bar,final-listen,wave3,wave4,w5-c3,w5-c4-c5,w5-x2,w6-c6-c7,w6-cf-a,w6-cf-t,w7-capstones}.pw.ts
app/src/onboarding/e2e/{first-listen,walk,quiet,unplugged}.pw.ts app/src/drills/e2e/{listening-break,practice-search}.pw.ts
e2e/journey/w7-days.pw.ts packages/strudel/e2e/offline.pw.ts)
args=()
for f in $specs; do
 args+=( --file "$f" )
done
bun run e2e --jobs 4 --shift 2200 $args

specs=(app/src/lesson/e2e/{checkpoint-line,home-note,walk-r1,walk-r2,walk-j1,walk-j3,walk-a2,walk-u13b,make-backing,transfer,listening}.pw.ts
app/src/studio/e2e/{blank-phrase,composition,live-edit}.pw.ts
app/src/onboarding/e2e/{quiet,quiet-today}.pw.ts
app/src/drills/e2e/practice-search.pw.ts
app/src/capstone/e2e/{w5-x2,final-listen}.pw.ts
app/src/session/seeds/e2e/{w6-coda,w7-coda,w7-progress-oak}.pw.ts)
args=()
for f in $specs; do
 args+=( --file "$f" )
done
bun run e2e --jobs 3 --shift 3550 $args

specs=(app/src/lesson/e2e/{walk-u03a,preview-locks,narrow-lesson,home-note}.pw.ts
app/src/onboarding/e2e/{first-listen,quiet}.pw.ts
app/src/capstone/e2e/{wave4,w5-x2,w6-cf-t}.pw.ts
app/src/transcribe/e2e/{ladder,w5-ladder,w5-integration,w6-integration}.pw.ts
app/src/session/seeds/e2e/w5-progress-oak.pw.ts)
args=()
for f in $specs; do
 args+=( --file "$f" )
done
bun run e2e --jobs 2 --shift 4120 $args

```

For the post-release regression run, use the same isolated data directory with the [private walkthrough steps](../../development.md#walkthrough-files) available. The following selection covers retries, restores, the slow Toolbox phrase, transcription, both jazz capstones and the first-bar prompts.

```zsh
specs=(app/src/capstone/e2e/{first-bar,jc4-song,w7-capstones}.pw.ts
app/src/session/e2e/{durability,goal-create-retry,preferences,restore-tabs}.pw.ts
app/src/transcribe/e2e/{save-recovery,w5-ladder,w5-songs}.pw.ts
app/src/toolbox/e2e/{lenses,zz-memory}.pw.ts)
args=()
for f in $specs; do
  args+=( --file "$f" )
done
bun run e2e --jobs 3 --quiet-jobs 1 --shift 3970 $args
```
