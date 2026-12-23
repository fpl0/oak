# Strudel in Oak

Oak has a good reason to keep its pinned Strudel engine. The scheduler, editor, grader and WAV renderer already understand the same pattern language. Most of the discrepancies I could reproduce came from when Oak evaluated a draft, which clock it used, or which requests it made before playback. The highest priority is keeping the learner's trust when they change a line and listen again.

## From the first bar to a saved take

[Studio](../../app/src/studio/SketchEditor.tsx) keeps the editable sketch and the score together. The transport stays in reach when you browse the score controls. On a shorter screen choose **Roll**, **Staff** or **Both**. On a taller screen the views stack. Adjust the divider with the mouse or arrow keys. Double-click or press Enter on the divider to reset it. **Compose** (Cmd/Ctrl + Shift + E) hides the project tools and gives the code more space. The same editor keeps the selection and Undo history.

- The position reads bar.beat / total bars. A cycle is one written bar. In 6/8 the tempo pulses are the two dotted quarters. Shorter ticks divide each pulse into three eighths. The ruler, the roll and the pattern strip use the same audible clock, including when a region repeats.
- In the full transport, click a numbered bar to loop it. Drag across the ruler, Shift-click a second bar or use Shift + Left/Right to extend the range. The selection can run in either direction. A stopped sketch waits for Play. Moving a running loop keeps it playing. The ruler covers two to sixteen whole bars. For a pickup or longer arrangement, use the loop controls. With focus outside the code, L toggles Loop, [ and ] change the length, and Shift + [ or ] moves it.
- In **Mix**, click a part to mute it or **S** to hear it alone. When the roll uses part colors, the dots, notes and pattern strip share a color for each part. When you select a degree lens, color can instead tell you how a pitch relates to the key.
- Sketch settings and version history sit below the workspace. Use the sliders or history icon beside the title to go there. In the first sketches, choose **Band and timing** beside the beat count. **Back to code** restores the caret. Shift + Tab from Play or Stop also returns to your edit.

## Try it at the keyboard

1. In a Studio sketch with the relevant tools unlocked, type `mel: no` and choose **note** with Tab. Type `c4 [e4 g4]*2 ~ bb4` inside the quotes. Tab again to step past the generated quote and parenthesis, then type a dot to see methods. You can also type the closing characters yourself. The editor pairs mini-notation brackets and distinguishes rests, subgroups and repeat operators. Undo separates the completion from the argument you type. Pick **s** and complete a sound such as **piano**. Ctrl+Space explicitly opens completions. Escape closes them. The Workbench defers draft warnings while the menu is open. If you explicitly run the code, you see any errors straight away.
2. Hover over a function to see its signature and meaning. Hover over a named pitch for its MIDI number and frequency. These describe the literal in the source, before any subsequent transpose, tuning, or playback effect.
3. Put the caret on a pitch or select the whole bracketed group. Option/Alt + ↑ or ↓ moves the written notes one semitone in `note("…")` or `"…".note()`. In `n("…").scale("C4:major")` the same keys move by scale step. Add Shift for an octave, including on five-note scales. One Undo restores the whole gesture. Rests, repetition counts and bracket structure stay put. A sample selector without a named scale stays unchanged. Locked exercise text stays protected.
4. Run with Cmd/Ctrl + Enter. Add `.scaleTranspose(1)` to a line that has no scale and run again. The last valid version keeps playing. Use **Select in code** on the Workbench error to select the offending call. For a chromatic shift, replace the name with `transpose` and run again.
5. In a Workbench with an audible target, move focus outside the code and press Shift+A. Listen to the matching bars in turn. Press it again or use Stop. Run again to hear subsequent edits. Individual A and B buttons still play each side on its own.

## Try a phrase by ear

Start a Studio sketch and paste this loop. Set the key to F major if you want to explore nearby notes.

```js
setcpm(104/4)

drums: s("bd [~ hh] sd hh")
mel: note("d4 [f4 a4] ~ c5").s("piano").gain(.65)
```

1. Put the caret on the melody. Choose **Phrase** to select the pitches in the current bar. For a smaller selection, click a note in the rhythm strip and Shift-click another. Selecting complete pitches in the text works too.
2. Choose **Rotate**. D moves from the start to the end and the new phrase reads `f4 [a4 c5] ~ d4`. Listen for the same pair of short notes on beat two and the same rest on beat three. **Reverse** swaps the pitch order. The other options move all the pitches together. Choices that produce identical text appear just once.
3. With playback stopped, choose **Compare in mix** or Cmd/Ctrl + Shift + Enter. Listen to the same bar twice, first as written, then with the change. The two passes form one scheduled plan, so rests at the boundary keep their full duration. It includes the written parts, respects mute and solo, and omits the generated Band. Each pass is limited to 128 events and eight seconds.
4. Switch between **Original** and **Variation**. Each row highlights the notes as they sound. The code, roll, staff and saved versions keep the original during this comparison. **Escape** discards the preview. **Apply variation** changes the selection in one undoable edit. Run when you want to save it as a version.

The [phrase editor](../../packages/strudel/src/phrase.ts) reads the source leaves of Strudel's mini-notation tree. It can change a number inside `[2 3]*2` without changing the repeat count. It deliberately skips clipped pitches, interpolated strings, range operators, ambiguous scale expressions and selections spanning separate literals. One written pitch can produce several attacks. Changing it changes all its repetitions.

## Make a live change in Studio

Open an editable sketch in **All tools**, choose C major and four bars, and try this loop.

```js
setcpm(92/4)

drums: s("bd [~ hh] sd [~ hh]")
chords: chord("<Dm7 G7 C^7 A7>").dict("lefthand").voicing().s("triangle").gain(.4)
mel: n("<[1 3 5 3] [4 3 ~ 1] [0 2 4 6] [4 ~ ~ ~]>").scale("C4:major").s("triangle").lpf(700).gain(.6)
```

1. Put the caret on the first `1`. **Hear** or Option/Alt + Shift + Enter plays D4. Select `1 3 5 3` to hear that phrase. **Line** previews a bar of the current part, including its initial rests. Existing playback continues. For continuous solo, use the track's **S** switch.
2. Click the D4 in **Pattern**. Oak selects the source step and plays it. The row below offers C major pitches. Underlines mark the tones of Dm7. Choose F4 to replace the step with `3`, or press Ctrl + Space in the code and use Tab. **Double hit** turns a single step into two equal attacks. Page forward to hear the next variation over G7. The space after F4 is a rest.
3. Run the sketch. Option/Alt + drag the dotted `700` horizontally to open or close the filter. Listen on the following attacks. Hold Shift for finer steps, or press Escape to cancel. Release to keep one undoable edit. With the caret on a number, Option/Alt + ↑ or ↓ also works. Try changing `92` the same way.
4. Choose **Follow** to page through the pattern during playback. Selecting a note or paging manually pauses following. Change the melody or tempo in the text. The strip marks the new text **Draft** and hides its playhead while the old version plays.
5. **Next bar** or Cmd/Ctrl + Option/Alt + Enter queues a Run at the first bar that can still be scheduled after the new sounds are ready. Watch **Queued** change to **Playing** at the audible boundary. Editing again leaves the queued version intact until another valid Run replaces it. Invalid edits leave the music running.
6. **Restore** while a change is pending brings back the version playing now. After the change, Restore returns to the preceding version you heard. If you have an unplayed draft, it restores the latest heard Run. A superseded queue entry never becomes the rollback target. Restoring during full playback runs that version immediately.

The [Studio controls](../../app/src/workbench/LiveTools.tsx) are for editable sketches outside review and arranged Band songs. **Follow course** offers the rhythm edits unlocked so far. Quantized changes require full playback outside region loops and pickup starts. A number drag updates live sound only on a playing draft that matches the last evaluation and has no pending switch. Otherwise it edits text for the next Run. A drag and a preview leave version history alone. A Run, including a queued Run, uses Studio's usual version saving.

The [preview](../../packages/strudel/src/audition.ts) evaluates a labelled line with its dependencies when the selection fits inside it. A typo on a different track can stay in place. It maps the selected text to the events it produces, warms their exact sounds and plays a bounded excerpt (up to eight seconds or 128 attacks, with at most 1.5 seconds per voice before release). Clicking a stacked chord plays its voices together. Selecting one pitch in the code auditions that pitch.

Each preview has a [private output](../../packages/strudel/src/preview-output.ts) on Oak's existing audio context. Stopping or replacing it fades its voices and effects over six milliseconds. A preview that finishes on its own has up to 1.8 seconds to decay. Sends and ducking into the main mix are disabled for the preview. The [browser tests](../../packages/strudel/e2e/live-edit.pw.ts) check the remaining audio level against a quiet running bass part. Device buffers can add latency after the fade.

The [bar switch](../../packages/strudel/src/downbeat.ts) uses the scheduler's query boundary. The [recording test](../../packages/strudel/e2e/live-edit.pw.ts) starts with C4 at 240 BPM, supersedes a queued D4 with G4 at 180 BPM, then tries an invalid edit. At 48 kHz one capture put the last C4 at 0.759 s and the first three G4 attacks at 1.009, 1.342 and 1.676 s. The test checks both the pattern's pitches and the recorded onset times. The [Studio scenario](../../app/src/studio/e2e/live-edit.pw.ts) separately checks audible previews, saved versions and rollback.

### How soon does a preview sound?

The preview waits for audio unlock and sample decoding. Once ready, it uses the keyboard's 20 ms lead. In a local Chromium probe, median time from calling `audition.hear` to detecting signal on the master bus fell from **94 ms to 25.5 ms** across eight trials per version. This measures app response for a prepared synth. It excludes the interface's input handling, speaker latency and any cold instrument download.

To repeat the probe, open the adapter test server's `/offline-test.html` and seed `mel: note("c4*8").s("triangle").release(.02).clip(.4)`. Connect a 256-frame analyser to `oak.master.trim`. Time the call with `performance.now()` and poll the waveform every 2 ms for an absolute sample above 0.003. Use the caret on C4, one bar, `atom: true`, and 0.5 cycles per second. Wait for the preview to finish, then leave another 150 ms between trials. For the baseline, omit the explicit `at` when calling `playEvents` and let its 80 ms default apply.

## From text to sound

| Stage | What owns it | What matters when changing it |
| --- | --- | --- |
| Loading | [Pin](../../scripts/strudel/pin.json), [app bootstrap](../../app/src/lib/oak.ts), [adapter](../../packages/strudel/src/index.ts), [pack](../../packages/strudel/src/pack.ts) | The pin is `b8b59d9` from 25 November 2026. One realtime audio context serves the page. Registering synths, fonts and local v5 sample maps is separate from fetching and decoding a note. |
| Editing | [Editor](../../packages/strudel/src/editor.ts), [extensions](../../packages/strudel/src/extensions.ts), [music commands](../../packages/strudel/src/music-editing.ts) | The app owns the CodeMirror extensions and curriculum unlocks. A Play request snapshots the text before async work. Programmatic edits, user transactions and protected exercise ranges have different rules. |
| Evaluation | [Mutex](../../packages/strudel/src/mutex.ts), [session](../../packages/strudel/src/evaluation.ts), [song composer](../../packages/grader/src/song/compose.ts) | Strudel rebinds global tempo functions and the pattern label collector on each evaluation. The mutex keeps editors and hidden players from collecting each other's tracks. Oak tags events with track names, applies live mutes and combines separately evaluated backing parts. |
| Playback | [Transport](../../packages/strudel/src/transport.ts), [player](../../packages/strudel/src/pattern-player.ts), [master bus](../../packages/strudel/src/master-bus.ts) | A pattern lazily produces events called haps over a time interval. Strudel schedules audio against the audio context. The screen follows the audible cycle with latency compensation. The post-limiter recording tap precedes listening aids and monitor volume. |
| Feedback | [Analysis](../../app/src/workbench/use-analysis.ts), [grader runtime](../../packages/grader/src/runtime/evaluate.ts) | The worker checks source independently and normalizes events for assessment. A preview of the current text can legitimately differ from the last successful run. Keep the two identities separate. |
| Export | [Render frame](../../packages/strudel/src/offline/frame.ts), [bounds](../../packages/strudel/src/offline/bounds.ts) | Each take gets its own frame and offline context. Adaptive queries bound work across the whole piece. Preserve the existing note, time and length budgets, deterministic mix and tail checks. |

## What the regression cases establish

### A broken layer can sound like an intentional rest

```js
mel: note("c4").s("sine")
bass: note("e3").scaleTranspose(1).s("sine")
```

Before the change both players reported success. The one-bar export matched the melody-only PCM sample for sample in both channels. The grader correctly reported a query error in bar 1. In the pinned core, `queryArc` catches an exception and can return an empty array. A stack can also catch one failing layer and return the others. Catching thrown exceptions alone cannot distinguish this case from a rest.

[Draft inspection](../../packages/strudel/src/draft.ts) now observes synchronous query errors during validation. An editor checks the candidate inside Strudel's pattern transformation hook, before the scheduler replaces the previous take. The hidden player and the export use the same error detection. Intentional rests remain legal. [Browser cases](../../packages/strudel/e2e/draft-errors.pw.ts) cover repeated errors, playback continuity, the precise source span, export rejection and recovery.

Live validation is bounded to the opening lesson window, at most 16 cycles. A fault that first occurs later may still emerge during playback or export. Checking the entire song synchronously on each Run would make large pieces slow to edit. For a future pin, prefer an upstream per-query error callback. The current solution depends on the pinned logger's event format and its intervening evaluation message.

### Speed and comparison should have one clock

A 140 BPM helper at half practice speed used to yield 70, 35, then 17.5 BPM. The editor was saving the scaled tempo in the walkthrough scope. It now stores the successful unscaled tempo, and hidden loops start from the same base. Read-only event queries pass the scheduler's tempo so tempo-sensitive samples such as `.loopAt(1)` report the speed used for playback. See the [walkthrough test](../../packages/strudel/e2e/walkthrough-tempo.pw.ts).

For [Shift+A](../../app/src/workbench/use-ab.ts), the old timer repeatedly started new schedulers. Each switch paid the scheduling lead again. In two 120 BPM captures the first downbeat triggered twice. The hidden player now uses Strudel's `slowcat` to alternate corresponding bars at the learner's tempo. The UI timer follows the audible side and has no control over note timing. The target stays out of the editor and successful comparison preparation skips the Run-to-save callback. Separate A and B auditions retain their own tempo rules.

The comparison used four triangle notes per bar, C4 against G4, `.clip(0.32).release(0.04)`. Four bars recorded from Oak's master tap at 48 kHz produced 17 attacks before and 16 after. The first G4 moved from 2.129 s to 2.009 s. The [automated recording test](../../packages/strudel/e2e/music-editing.pw.ts) also checks a two-bar phrase at half speed with different written tempi. It detects a fresh attack above 0.02 after 55 ms of quiet. These are digital captures, independent of physical speaker latency.

### Spend the loading budget on the notes in the score

For `n("0 2 4 7").scale("C4:major").s("piano")`, the old [preview](../../app/src/lib/use-preview.ts) first requested a whole instrument. In two fresh local Chromium pages this loaded 29 files, 5,479,076 encoded bytes and took 146–156 ms. Loading through the evaluated player alone took four files, 765,940 bytes and 42–43 ms in the same setup. The file-count difference is the useful result. Wall time will vary by device and cache state. The probe counted resource timing entries for the sound pack after setup.

The player now also prepares newly transposed or unmuted pitches. With a 320 ms delay on each newly needed piano sample, both previews sounded on the first pass. A disposed player releases its wait on the evaluation queue. A newer exclusive Play wins even when an older editor is still waiting for a piano sample. [Transport tests](../../packages/strudel/e2e/transport.pw.ts) hold that request open through the switch. Workbench paint callbacks can read the playhead without mapping and sorting all visible notes each frame.

### Recovering a cold first note

The [sampler patch](../../patches/superdough@1.3.0-main.b8b59d9.patch) shares the first request and one retry for each URL. After the second failure it drops only that failed promise. This prevents a single failed piano note from staying silent for the rest of the session. Recheck the patch when changing the pinned Strudel tarball. The editor preflights registered samples before handing the scheduler a new pattern. A failed load leaves the current take and its tempo intact. Play can try again.

[Relative previews](../../packages/strudel/src/playback.ts) now warm the actual pitches before setting the time origin. The wait is cancellable and bounded to four seconds. A cue with an absolute timestamp keeps its deadline. Extra preload hints can still warm other instruments. The [browser checks](../../packages/strudel/e2e/transport.pw.ts) exercise a cold start, a concurrent request, a persistent failure and recovery.

For free-running sketches, [preloading](../../packages/strudel/src/preload.ts) prepares two opening cycles, then one eight-cycle chunk in the background. When four or fewer cycles remain ready, it requests the next chunk. The position check runs every quarter second while waiting. Explicit arrangements continue warming through the known form. Both paths retain the 256-cycle ceiling. There is no guarantee for a new sound beyond that horizon or a request slower than its lead time.

## Reproduce the checks

Run these from the repository root with the local sound pack and Playwright Chromium installed. Use a free port shift if another Oak test server is running.

```sh
bun run typecheck
bun run lint
bun test --isolate ./packages/strudel ./packages/grader/src/runtime ./packages/theory/src/strudel.test.ts ./scripts/strudel ./app/src/workbench ./app/src/studio ./app/src/lib/use-preview.test.tsx ./app/src/ui/keys/sheet.test.ts
OAK_E2E_SHIFT=3710 bunx playwright test -c packages/strudel/e2e/playwright.config.ts '(^|/)(live-edit|music-editing|locked-edit|editors|transport|sounds|offline|draft-errors|walkthrough-tempo|walkthrough-scope)\.pw\.ts$'
OAK_E2E_SHIFT=3710 bunx playwright test -c packages/strudel/e2e/playwright.config.ts '(^|/)(wave4|wave5|walkthrough-check)\.pw\.ts$' --grep 'pattern player|editableRanges|a Band in sections|walkthrough-check'
OAK_E2E_SHIFT=3780 bunx playwright test -c app/src/workbench/e2e/playwright.config.ts '(^|/)(live-edit|workbench|stop-loop|loop|keys)\.pw\.ts$' --workers=1
OAK_E2E_SHIFT=3990 bunx playwright test -c app/src/studio/e2e/playwright.config.ts '(^|/)(live-edit|view-tools|audio-startup|piano-audio|w1-jam|variation-playback|studio|growing|meter-tempo|studio-recovery|metadata-draft|practice-answer)\.pw\.ts$' --workers=1
```

For the file count, start a fresh browser context for each variant and open the Strudel test server's `/offline-test.html`. After the pack is registered, seed the editor with the four-note example above. Clear resource timings, create a pattern player, and call `player.load(code, { bars: 1, lint: editor.recordingSource().lint })`. For the earlier behavior, also await `oak.preload(oak.soundsIn(code))` immediately before loading. Count `/sounds/` entries in `performance.getEntriesByType("resource")` and sum their `encodedBodySize`. Reusing a tab would measure the decoded buffer cache.

## What still needs a listener

Ask a learner to write a part, loop its second bar, hear a variation, restore a failed edit and name a take without prompting. Observe which gesture they discover first and where their eyes go when a new draft differs from what they hear. Repeat with a screen reader. Automated playback and focus checks cannot establish whether these gestures feel natural.
