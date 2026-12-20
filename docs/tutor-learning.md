# Optional tutor evaluation

The test learner wrote a phrase, revised it and asked, “I used three notes to make the answer gentler. What should I listen for?” The checks used synthetic work and temporary profiles. Seven focused browser tests passed with the scripted tutor. No live provider was called.

| Situation | Before | Now |
| --- | --- | --- |
| A Make asks for help after an edit | A previous “not met” verdict could reappear even with the check switched off. | The prompt and lesson tool use only shared rule results from this draft. An absent check gives no verdict. Optional ideas are labelled as suggestions. |
| A learner changes or hides their answer | Selected lines could survive an edit. A shared check could repeat a private answer. | An edit retires the selection and previous check. Keeping only the check leaves out the quoted answer and correction. |
| A reply arrives after moving on | A streamed Reveal could act on the next step. | The panel identifies the earlier step or different draft. Reveal stays with the original step. |
| A capstone saves while a review waits | The server could review the newest save and attach its review to an earlier release. | A draft review names a saved sketch and version. Only a matching check supplies verdicts. The album release keeps its own review. |
| A learner changes meter and key before playing | Studio chat could describe the last save. The checker expected a tempo line even on the learner’s own draft. | The code chip shows and shares the current meter, tempo and key together. A verbatim draft can use Studio’s pulse. Generated examples still need their own tempo line. |
| A learner reviews two arrangements after releasing another pair | A review could compare the first pair and give both versions the same musical settings. | Oak follows the requested release and reads each arrangement in its own meter, tempo and key. |

## From a pitch miss back to the editor

The scripted tutor trial started in a blank Listening room take. On a pitch miss, the learner compared the first note or the missed jump on piano and selected **Draft a tutor question**. That opens a separate draft in General chat. The exercise, the learner’s music, the recording and the result stay out of that draft. The learner can edit it or return without sending. General conversation history remains part of a sent exchange.

At both 820 and 1366 pixels the browser kept the editor text and the comparison when the learner closed the tutor. Reopening kept the edited question. Sending once generated one chat request. The earlier learner walkthrough with the scripted provider also checked the question and its response before a fresh attempt with Tutor off. This tests the controls and the transition back to music. It cannot establish the quality of a live provider’s teaching.

## Testing a suggestion against the music

In Studio the reviewer opened the speech bubble during **Match a new ending**. The first suggestion was about editing a line, and a scripted reply introduced new syntax. The question now asks how to compare the last two notes by ear without naming the target. During drum practice the suggested question changes to listening for gaps. When the learner copies the melody into bar two, it asks about varying the reply over the same beat.

The reviewer edited all three suggestions and checked that none included the missing note. The scripted answer remained generic. With the tutor off, the reviewer found a repeated E, isolated the drum rest, inserted a kick and wrote a different ending for the second bar. Switching off through Settings preserved the draft but hid its listening controls on return. A browser retest now checks that the unsaved ending and **Hear both bars** return together. No live tutor service received these trials.

## Repeat locally

Run from the repository root. Both Playwright configurations start their own development stack with `OAK_TUTOR_FAKE=1`. The startup log should say “the scripted fake backend answers”. Use these stacks for the checks below. They clear their own temporary profiles on startup.

```sh
bun test --isolate app/src/tutor/{context,turns}.test.ts server/src/{tutor/shared-check,wave4-reviews}.test.ts
bun test --isolate app/src/tutor/studio-music.test.ts server/src/tutor/studio-music.test.ts server/src/tutor-adapters/{studio-music,release-pair}.test.ts
OAK_E2E_SHIFT=330 bunx playwright test -c app/src/tutor/e2e/playwright.config.ts studio-music.pw.ts listening-coach.pw.ts --workers=1
OAK_E2E_SHIFT=330 bunx playwright test -c app/src/tutor/e2e/playwright.config.ts tutor.pw.ts -g 'delayed Reveal|Make shares only|hint ladder, Explain|drafts and recall|context chips: switching' --workers=1
OAK_E2E_SHIFT=330 bunx playwright test -c app/src/capstone/e2e/playwright.config.ts w4-review-question.pw.ts --workers=1
```

1. **Opt out.** In Make, leave out the check and ask why the beat feels crowded. The fake tutor’s `#echo` marker exposes the prompt and lesson tool output. Look for an unknown verdict and no checker details. Leave out code too and check that the selection disappears from the request.
2. **Delay a send.** Hold a reply for step S6 while opening S7. Confirm Reveal is unavailable there. Queue a review, make its check private, then release the queue. The request must stay local. Retry must also respect the new choice.
3. **Share intentionally.** Include the check again and send a fresh question. Compare the returned criteria with the current draft. In C3, ask whether bars 9–16 lift the chorus. Verify the review names the requested save and displays its answer before the strengths.
4. **Change Studio settings.** Keep `setcpm(90/3)` while switching from 3/4 to 6/8 and choosing D Dorian. Before playing, ask about the pulse with the code chip off, then on. The first prompt should omit both saved and live settings. The second should report 60 dotted quarters per minute. A separate local grader test uses D and A to verify that beats 1 and 2 have degrees 1 and 5.

## Limits

Sharing controls apply to future messages in that thread until reload. They do not erase earlier turns. The learner can explain an intention in the message or review question. Final listen notes stay in the browser.

Studio shares the displayed key when selected or unambiguous. A piece using several scales can have no single key. A literal tempo line takes priority over the editor default. For a computed tempo, play first to refresh the measured speed. If older saves in a shared sketch leave the A/B pairing unclear, Oak skips that comparison.

The tests verify what Oak sends, withholds and displays. Scripted replies cannot establish whether a live tutor understands the learner’s intention or offers a useful musical experiment. A human listening comparison is still needed for that judgment.
