# Three bug-bashing sessions · 23 December 2026

Follow-up to the [curriculum review](README.md), on the same unreleased source. The browser tests used fresh Oak servers, separate learner databases and local audio. They deliberately delayed or interrupted individual requests. The server tests used disposable databases and controlled grade results to isolate the rules for credit. No installed app or personal profile participated.

The three sessions uncovered 16 reproducible problems. The most serious could lose the last edit, block a local save or let a learner release music that had never passed its check.

## 1. Leave a lesson and come back

| Reproduction | What went wrong | What the retest requires |
| --- | --- | --- |
| Complete the headphone check, go back, retry and select **Set up later**. | The button left the player on the same screen. | Continue to microphone setup. Retain the completed ear check. |
| Hold the write for Preferences and choose Quiet before it returns. | An older write could supersede the newer route. | Show the new route immediately, persist writes in order and return at step 6 of 8. |
| Interrupt the last local save with a 503. | The profile could appear onboarded while the first lesson lacked credit. | Keep the coda and saved sketch available. A retry finishes the same sketch and gives U00.L01 credit. |
| Visit the reachable Preferences address with progress saved at the first note. | The saved route immediately replaced the requested page. | Let the earlier page open and keep the learner's progress. |

[Four browser reproductions](../../../app/src/onboarding/e2e/return.pw.ts) · [Persistence tests](../../../app/src/onboarding/persist.test.ts)

## 2. Compose, save, listen and export

| Reproduction | What went wrong | What the retest requires |
| --- | --- | --- |
| Play A, delay the save of B, then play A again. | The last A looked like a duplicate because B was still in transit. | Compare with the last completed save when the request reaches the front of the queue. Reload to hear A, with B still in history. A second identical play creates no extra take. |
| Switch the study, enter Studio and go Back. | The earlier selection reappeared. The matching **Continue** link disappeared. | Return to the selected study and its saved take. |
| Let the server create a sketch and drop its reply. Retry the request. | The learner acquired two copies. | Recover the original sketch ID. Deliberately starting another take remains possible. |
| Have the browser report a lost network connection while the local server remains reachable. | Starting a composition stalled on Practice. The request never reached Oak. | Keep reads and writes local. Open Studio, play a note, then verify the second take in the database before any reconnect. |
| Ask for the earlier idea when it rests through bar four, or when it contains only the tempo. | A fully silent excerpt had a Play control. | Start at the first entrance if the excerpt would otherwise be empty. Preserve an introductory accompaniment and hide playback for an empty sketch. For an older save with no entrance times, derive them locally, hear bars 6–8 and verify the saved version is unchanged. |
| Play the same pitch with a different level, filter, note length or fine tuning each bar. Also try two identical bars followed by a rest. | Four bars of dynamics could become a one-bar export. A three-bar sketch with a final rest could read as one. | Compare how the notes sound over the queried span, including empty bars. A written arrangement still determines its performance length. |
| Put a semicolon or a trailing comment on a track, then measure the mix or export it. | Generated closing brackets landed inside the comment or after a statement terminator. The mix showed no measurements. | Pass the original score and loop length to the renderer. Respect written forms, even with separate section boundaries. Reject malformed arrangements. Check the audio in the downloaded WAV as well as its duration. |

[Save ordering](../../../app/src/studio/e2e/studio-recovery.pw.ts) · [Composition and recall](../../../app/src/studio/e2e/composition.pw.ts) · [Phrase length](../../../app/src/studio/piece-read.test.ts) · [Render inputs](../../../app/src/capstone/export.test.ts) · [Mix measurements](../../../app/src/capstone/e2e/w7-capstones.pw.ts) · [Downloaded audio](../../../app/src/album/e2e/w7-studio.pw.ts)

## 3. Challenge the grades and the record of progress

| Reproduction | What went wrong | What the retest requires |
| --- | --- | --- |
| Submit a 40-bar loop to a 90-second brief at 120 BPM. | Sixty-four bars were queried. The grader could not see a second complete pass and awarded 128 seconds. | Query the same span as playback, up to 128 bars. Count one 80-second pass. At 100 BPM the same piece lasts 96 seconds and passes. |
| Pass the final CF-T arrangement, edit it and release. | Passing all the transcription checks could let the later edit through on the earlier grade. | Refuse that first release until the changed score passes. |
| Release X2 with tutor help on day one. Pass it independently on day two alongside another blues. | The release date supplied an extra day towards level 8. | Count the day the last independent check first passed. Preserve it across retries, archiving and backup restoration. Older records without that timestamp retain the release date as a fallback. |
| Pair an assisted A with an independent B in AC1. | The contrast could count as unaided. | Credit B's eligible work separately. Require two independent versions for the comparison, then credit that evidence once. |
| Combine a failed independent C0 check, an assisted pass and an unchecked album revision. | The separate records could collectively support a Solid claim. | Require a pass on the same unassisted sketch version. Keep prior earned awards intact. |

[Duration](../../../app/src/capstone/check-duration.test.ts) · [Release and independence](../../../server/src/services/capstone-release.test.ts) · [Transcription dates](../../../server/src/services/ladder.test.ts) · [Preserved evidence](../../../server/src/services/transcription-credit.test.ts)

## Verification

The 25 selected browser files exercise onboarding, Quiet mode, lesson playback, composition and recovery, the album, capstone checks, transcription and drills. The album test substitutes a two-bar score at the local source response, uses the actual offline renderer and reads samples in the downloaded stereo WAV. The mixing case measures the whole mix and each of four parts. The UI tests cover real state changes under controlled failures. They cannot establish learning outcomes, real microphone accuracy or the behavior of every hardware device.

| Check | Result |
| --- | --- |
| Full Bun suite | 28,466 passed, zero failed. One walkthrough skipped because its local step files were absent. Four pending tests need the *I Got Rhythm* and *Body and Soul* answer keys. |
| Focused Bun rerun after the local connectivity fix | 229 passed, including the new [read and write regression](../../../app/src/lib/lib.test.ts). These results overlap the full run. |
| Desktop | 37 passed. |
| First browser run | 87 passed across seven projects. No skips, failures or retries needed. |
| Rebuilt browser run | 23 passed across composition, save recovery, onboarding, the first note and album export. This reran 22 of the earlier cases, expanded the earlier-sketch test and added the network-loss case. The two runs covered 88 distinct cases, a selection of the 2,103 listed. |
| Static and content checks | TypeScript, Biome, production and development builds passed. Content checks passed with a terminology warning on the title and pass text for “Swing Low” in U03.L10. The word is part of the song title. |

An additional check varied the loop from one to 64 bars at 120 BPM. Every beat played the same drum part. Only the last bar's gain changed. The grade duration, export length and renderer bounds agreed for all 64 lengths. The 128-bar analysis window needs two full passes to infer repetition, so write an explicit arrangement to specify a longer form. The connectivity test dispatched a browser offline event with loopback available. It left the computer's actual network settings alone.

### Repeat the checks

Run from the repository root in zsh with a disposable profile. The selection below includes the extra offline case added after the first browser run.

```zsh
export OAK_DATA_DIR="$(mktemp -d)"
bun run typecheck
bun run lint
bun test --isolate --parallel=5
bun run test:desktop
bun run content:check all

specs=(
  app/src/onboarding/e2e/{first-listen,quiet,quiet-today,return,unplugged,walk,denied}.pw.ts
  app/src/lesson/e2e/{home-note,make-backing,make-revisit}.pw.ts
  app/src/studio/e2e/{composition,studio-recovery,metadata-draft,blank-phrase,live-edit,variation-playback}.pw.ts
  app/src/album/e2e/w7-studio.pw.ts
  app/src/capstone/e2e/{w7-capstones,final-listen,w6-cf-t,w5-x2,w4-nudge}.pw.ts
  app/src/transcribe/e2e/{w5-ladder,w6-integration}.pw.ts
  app/src/drills/e2e/practice-search.pw.ts
)
args=()
for f in $specs; do
  args+=( --file "$f" )
done
bun run e2e --jobs 3 --shift 2580 $args
```
