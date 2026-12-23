# Second Oak 3.0 bug bash · 23 December 2026

[Course review](README.md) · [First bug bash](bug-bash.md) · [Playback checks](verification.md)

The 27 scenarios below explore what happens when two tabs disagree, a save goes missing, playback is interrupted or a learner resumes on a different day. All destructive actions ran on disposable profiles. The browser sessions used local Oak servers, Chromium and simulated microphones. The installed app and personal data stayed untouched.

## 1. Restart, restore and keep working

| Reproduction | Failure and fix |
| --- | --- |
| Edit a unit song take in Studio without playing it. Reload, restart the course and open the take again. | The new course start date triggered a second, full cache clear. Oak now retires the old date before loading the new profile. The exact edit, pending music, album title and preferences survive. Lesson progress clears. |
| Erase a test profile with a pending capture and a microphone warning. | A capture and old advice could reappear. The reset clears learner storage, including tab-specific entries, and leaves unrelated keys alone. A delayed notice in another tab cannot erase a newly created shared draft. |
| Play a mix from a previous library. Cancel an import, then accept it. | The old mix could keep playing against a different library. Cancellation leaves it playing. A successful restore stops it. |
| Export a Quiet backup. Turn Quiet off, open a microphone in one tab and restore the backup in another. Hold the Settings refresh open. | The server reported Quiet while the track was still live. The server confirmation now triggers cleanup before Settings finishes refreshing. The test checks the actual track ends, the Quiet message appears and the earlier capture disappears. |
| Replace two walkthrough steps. Make step two fail during installation after step one was replaced. | The database rolled back but the original step was gone. Oak now restores the file as well. A successful retry keeps the original beside the safety database and counts only displaced recordings in the audio total. |

[Restart, erase and mix playback](../../../app/src/session/e2e/durability.pw.ts) · [Live microphone during restore](../../../app/src/session/e2e/restore-tabs.pw.ts) · [Storage boundaries](../../../app/src/lib/course-cache.test.ts) · [Interrupted restore](../../../server/src/services/backup.test.ts)

## 2. Record an idea and recover from a failed save

| Reproduction | Failure and fix |
| --- | --- |
| Switch on Quiet in a second tab during an active take. | Setup and Capture could continue recording. The browser checks range, pitch matching, first note, level meter, noise, bleed and humming. Capture also waits for the current Quiet state before offering the mic. |
| Calibrate a new mic, then return to Voice settings. Switch to Quiet during a singing timing check. | Calibration could leave obsolete guidance on screen. Changing mode could hide a running timing check. Oak refreshes the profile and stops an interrupted take without keeping a measurement. |
| Fail a range or timing write after taking the measurement. | The learner could lose the result or see success prematurely. Retry saves the same measurement once without a new take. |
| Start a scrap with an older unsaved sketch in the tab. Discard the old result. | Oak could keep sending the new recording to Studio. Discard now restores the destination of the current request. |
| Let the server save a scrap or sketch but drop its confirmation. Reload and retry. | A duplicate scrap or stranded sketch could result. Capture keeps the original tempo, meter, save stage and retry key. Each endpoint can return its earlier result. A new performance still has its own identity. |

The server retains retry keys for 48 hours. A pending capture lives in the current tab. The browser tests simulate an input signal and check the recording lifecycle. They cannot establish how well a real room, microphone or singer will calibrate.

[Voice scenarios](../../../app/src/voice/e2e/mic-recovery.pw.ts) · [Timing and range](../../../app/src/voice/parts/calibration-stop.test.tsx) · [Capture recovery](../../../app/src/studio/e2e/w1-capture.pw.ts) · [Scrap writes](../../../server/src/services/scraps.test.ts)

## 3. Listen, arrange and release

| Reproduction | Failure and fix |
| --- | --- |
| Cancel an A/B comparison during analysis, then let it fail late. Retry an output error with the same renders. | Cancel used to leave controls busy. Controls return immediately, late work stays cancelled and a successful retry clears the previous warning. |
| Stop while **Play both** is checking a reply or an editor run is queued. | Playback could start after Stop. Both paths now discard pending playback. |
| Add a silent sampler beside a quiet three-note melody or a three-bar reply. | The melody could disappear from the check and the reply could shrink to one bar. Oak now follows the sounding notes. |
| End a phrase with a comment or semicolon. Rehearse bar two, echo the line or copy it to Studio. | Generated code could swallow the assigned instrument or lose the selected bar. The checks cover the isolated bar, the accompaniment and the Studio copy. |
| Delay a style save, return to the original style and try to release. | A late save could choose the wrong mix. Oak keeps style changes in order, previews the latest choice and waits for pending writes before release. |
| Use an old release form in a second tab after the working title changed. Drop a successful release confirmation. | A stale form could rename the live song or show the wrong released title. An unchanged release returns the saved snapshot. A lost network reply retries once with the same key. |
| Mute one track, solo another and leave the song playing while navigating away. | The controls lost their connection to the audible mix. Returning restores both solo and the underlying mutes. |
| Change the editor font from another window. Try Compose, change UI scale and reload. | Studio used the window width and displayed 17.856 px for a 13 px selection. The text and line numbers now follow the saved font size in both views. |
| Open a trusted release while its analysis worker fails to start. | Oak could keep the generic cover even once a replacement worker was ready. The host now identifies requests that never started. Cover analysis can use the replacement once, without retrying a score that timed out or running music awaiting review. |

[Comparison cancellation](../../../app/src/listen/MatchedCompare.test.tsx) · [Listening checks](../../../app/src/session/e2e/listening-grades.pw.ts) · [Melody](../../../app/src/session/e2e/follow-safety.pw.ts) · [Rehearsal](../../../app/src/listen/write/rehearse.test.ts) · [Releases](../../../server/src/services/unit-songs.test.ts) · [Studio preferences](../../../app/src/session/e2e/preferences.pw.ts) · [Cold worker](../../../app/src/album/e2e/cover-startup.pw.ts) · [Imported covers](../../../app/src/album/e2e/import-cover.pw.ts)

## 4. Finish practice and return on a different day

| Reproduction | Failure and fix |
| --- | --- |
| Drop the write for answer three in a six-question contrast. Continue through answer six. | A perfect score could announce recovery with only five answers stored. Recovery waits for a complete, confirmed set. Retry resends missing writes and preserves the original response times. |
| Reload that incomplete link. Finish it, then reload again. | Both links used to start the exercise over. The first now opens question three with the later answers intact. The second shows the saved score. An answer that never reached the server must be given again after leaving. |
| Choose a contrast voluntarily while a checkpoint repair is available. | Optional practice could add an extra Good rating, create a problem card or use up a repair. Ordinary contrasts now stay separate from scheduled recovery. |
| Resume voice practice after shelving a card. | Re-enabling the mic could restore a card the learner set aside. The scheduler now distinguishes shelved cards from Quiet pauses. |
| Submit five, six or ten fact answers together. Travel west before answering the fifth card. | Overlapping requests could duplicate a set or miss it entirely. Each committed answer counts once on the open learner day. Every fifth graded answer earns one set. Quick recalls stay separate. |
| Request more practice, answer only facts and restart the scheduler. Skip all questions in two more sets. | Extra time could disappear on restart. Empty sets could charge a listening break. The saved day now records extra fact answers, and empty sets add no break. Older saves without a recorded start cannot reconstruct an earlier block of facts alone. |
| Change time zone after Monday begins or take a step down as Dublin clocks change. | The prompt could move back to Sunday. Adding 24 hours could schedule a card on the wrong day. Scheduling now uses the learner's day and local rollover, including 23- and 25-hour days. |
| Try to repair a missed week when too few eligible days remain. | The banner could promise three practice days by Wednesday with only two left. Oak checks distinct days still available, excluding today if it already qualifies. |

[Contrast write and reload](../../../app/src/drills/e2e/contrast-save.pw.ts) · [Review history](../../../server/src/services/review-history.test.ts) · [Card scheduling](../../../server/src/services/adaptive.test.ts) · [Weekly credit](../../../server/src/services/streak.test.ts) · [Today banner](../../../app/src/session/streak-model.test.ts)

## Verification

The browser selection includes first use, a complete lesson session, listening, voice, practice, recovery, Studio, album playback, imports and a final capstone listen. It is a selection of the browser suite. The checks use real local writes and deliberately intercepted requests. The contrast test fixes the order of its questions so the missing index is known.

Two test setup problems surfaced. The [album check](../../../app/src/album/e2e/import-cover.pw.ts) now waits for the track heading before looking for a single cover. The album list can show two images for the same title. The [keyboard retry check](../../../app/src/drills/e2e/retry-review.pw.ts) now chooses a genuinely wrong pitch when the expected answer is uppercase C. Oak accepts lowercase c.

| Check | Result |
| --- | --- |
| First browser run | 167 of 169 passed. The two failures led to the Studio font fix and the album loading checks. |
| Expanded browser run | 170 cases from 43 files across nine projects passed after the keyboard test correction. The first attempt blocked four later cases in its serial file. All five passed together on retry. The runner labels any such recovery load-sensitive and exited with status 1. |
| Rebuilt browser run | 21 of 21 passed on the first attempt, with zero skipped or retried. This covered all five keyboard and retry cases, the expanded contrast, two existing cover checks, the new stalled worker case and 12 session checks. The expanded run and this build cover 171 distinct cases out of 2,128 listed. |
| Final full Bun suite | 28,498 passed, zero failed across 1,193 files. The walkthrough `wt.switch-angel-trance-again` lacked its local steps and was skipped. Four deferred checks need the *Body and Soul* and *I Got Rhythm* answer keys. |
| Changed tests | All 195 tests in the 16 edited Bun test files passed together. They overlap the full suite. |
| Desktop | 37 passed. |
| Static checks and builds | TypeScript, Biome and the production and development builds passed. |
| Course content | All checks passed with the existing terminology warning about “Swing Low” in U03.L10. |
| Audio | The audition inventory covered 3,788 distinct scores and 4,381 uses, including 1,175 practice draws and 1,067 answer checks. This pass rendered the 400 distinct listening and dictation scores across 1,156 bars. Peak amplitude was 0.744. No missing sounds or silent bars were reported. |

The first Bun run overlapped active edits and reported six failures in review, capture and browser storage. The next complete run passed those cases, with one failure in a separate grader stress test. It exercises repeated worker replacement within a 100 ms limit. The final full run used five parallel workers and passed the stress test with the same limit.

These measurements test whether the written material renders. They do not measure musical clarity, human learning or physical device performance.

### Repeat the checks

Use zsh from the repository root. The [audition instructions](verification.md) describe the playback tools. For this subset, select scores with at least one use beginning with `listen-` or `dictation-`. Keep the temporary reports local because they can contain lesson answers.

```zsh
export OAK_DATA_DIR="$(mktemp -d)"
bun run typecheck
bun run lint
bun test --isolate --parallel=5
bun run test:desktop
bun run content:check all

specs=(
  app/src/session/e2e/{durability,restore-tabs,preferences,session,song-loading,unit-song,z-goals,follow-safety,reference-keys,listening-playback,listening-grades}.pw.ts
  app/src/drills/e2e/{contrast-save,summary-reload,review-more,review-date,review-restore,fact-reload,retry-review,count-summary,summary}.pw.ts
  app/src/studio/e2e/{studio-recovery,metadata-draft,w1-capture,variation-playback}.pw.ts
  app/src/lesson/e2e/{update-drafts,song-return,make-backing}.pw.ts
  app/src/album/e2e/{song-transitions,song-compare,shelf-return,import-cover,recording-restore}.pw.ts
  app/src/onboarding/e2e/{settings,quiet-today,walk}.pw.ts
  app/src/voice/e2e/{mic-recovery,settings,no-voice,bleed,first-note}.pw.ts
  app/src/session/seeds/e2e/{crash-restore,coda-start}.pw.ts
  app/src/capstone/e2e/final-listen.pw.ts
)
args=()
for f in $specs; do
  test -f "$f" || { echo "missing $f"; exit 1; }
  args+=( --file "$f" )
done
bun run e2e --jobs 3 --shift 3260 $args

# Rebuild and exercise the last fixes together.
bun run e2e --jobs 2 --shift 3710 \
  --file app/src/drills/e2e/retry-review.pw.ts \
  --file app/src/drills/e2e/contrast-save.pw.ts \
  --file app/src/album/e2e/cover-startup.pw.ts \
  --file app/src/album/e2e/import-cover.pw.ts \
  --file app/src/session/e2e/preferences.pw.ts \
  --file app/src/session/e2e/durability.pw.ts \
  --file app/src/session/e2e/restore-tabs.pw.ts
```
