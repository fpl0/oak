# Oak music and teaching review

15 December 2026 · Independent AI review using music theory, musicianship and assessment criteria

This records the working tree at the start of this review, including the existing uncommitted lesson, Studio and listening work. Implementation proceeded in parallel. The observations below are a baseline for comparison. Re-run the checks against the current tree before treating a finding as outstanding.

See the [follow-up checks](#follow-up-checks) for changes since this baseline and the next listening trial.

## The central question

Can a programmer who has never studied music hear a phrase, work it out, write it in Strudel and turn it into music of their own?

Oak gives a beginner unusually good reasons to keep listening. A change to a few characters can become the opening of a song. The learner can compare what they heard with a roll, staff, named parts and code. That link between hearing and making is worth protecting.

The weakest step is learning to start without Oak's example. In the baseline, **every one of the 185 lesson Makes starts with at least one named part already written**. All 17 composition capstones also supply code. A learner can keep completing demanding musical edits without ever deciding how to begin a piece. The same issue appears in transcription when the last step is choosing the missing token from a small set. Oak should regularly give the learner a chance to reconstruct a part with the example hidden, then use it in a different piece.

A strong test at the end of the core would be to hear an unfamiliar four-bar phrase, find the pulse and tonal centre, encode the rhythm and contour, and compare the two by ear. Then close the example, write a contrasting answer, arrange a return and explain one change that improved the music. A listener should be able to locate the change. The learner should be able to recreate it on a later day.

## Scope and evidence

I loaded every non-sample lesson and checkpoint from `content/lib/load.bun.ts`, inspected the registries and ran checks on actual Strudel expressions. I reviewed selected lessons in depth and traced the teaching and assessment paths in the app, services and grader. These findings do not establish how actual learners perform, how the recordings sound on different systems, or whether the repertoire matches the historical editions. Those require listening, source comparison and learner trials.

| Material | Baseline |
|---|---|
| Course | 130 core lessons across U00–U17 plus 55 advanced lessons across 10 units. 191 core sessions, 35 jazz, 21 rhythm and 23 arrangement, for 270 total. The README still advertised 175 lessons and 259 sessions. |
| Lesson design | 1,259 steps. 183 lessons open with a listening step. 185 Makes, 237 Modify steps, 113 Predict steps, 112 Ear steps, 38 Sing steps, 31 Tap steps and 20 Dictate steps. Step labels and exercise kinds differ, particularly in multi-part work. |
| Review | 143 skill nodes, 210 can-do statements, 64 drill families including three mixed reviews, 28 decks with 463 cards, 17 checkpoints. |
| Musical work | 27 unit songs in five arrangements each. 165 lesson takes and 18 separate sketches after onboarding. 20 capstones comprising 50 sessions. 18 standalone gym sessions. |
| Transcription | Eight ladder levels. 37 repertoire entries and 25 authored song files, including short reading excerpts. These counts describe different things. All 25 had a pending human verification marker. |

### What already works

- The U00 loop grows by parts, the learner changes a note, then saves a version. U01 turns the physical pulse into a pattern. U02 distinguishes pitch from sound choice. U03 lets one numbered tune move to a new key. This is a credible route into music for a programmer.
- The shared Workbench, mute/solo controls, links between notes and code, and the beat grid let the learner test a prediction. Keep the ability to hear one line against the rest, compare versions and undo an experiment.
- The listening room lets the learner hear both takes, isolate a part, rebuild a different phrase and revisit it over backing only. The first wrong attempt produces a location and a listening cue. The separate review schedule protects against same-day repetition inflating recall.
- The drill system distinguishes recognition, tapping and sung production. It protects first answers, supports quiet practice and revisits weak members of a mixed set. The tutor's graduated hints, independent deterministic grader and option to finish without a tutor are valuable.
- The Studio's Blank, templates, cards, takes, version comparisons, projects and album are strong destinations for independent work. The next improvement is to connect them to the precise moment when a learner has something to try alone.

## Highest-priority teaching changes

### 1. Let the learner write the next line unaided

Keep an editable example for first contact. On a later step, offer **Start with just the tempo** on a separate draft. Keep the original one action away, with its take and progress intact. For a layered piece, hide only the target part and keep the backing audible. Name the missing part, its duration, and one sound to listen for. Give hints in this order.

1. Hear or tap the missing part over the pulse.
2. Locate one landmark, such as the snare on 2 or the high note at the start of bar 2.
3. Show the shape of the call with an empty pattern or give an example in a different key.
4. Restore the worked line if requested. Record assistance and offer a fresh example later.

For a new player, a single line can be enough. After Backbeat, try “Clap on 2 and 4. Write just the snare. Press Play and clap again. Do the hits meet your hands? Add a kick where you want the floor to be.” After Degrees in Code, ask the learner to sing a three-note reply, write it against the same pulse and keep the numbers while changing home. After Arranging in Code, ask for a returning section with one deliberate omission. Give the option to listen in a new key, tempo or sound before claiming transfer.

**Evidence.** A character-level comparison of each starter with its nearest authored passing test found 22 Makes with a passing example one edit away and 40 within two edits, ignoring outer whitespace. This is useful for isolating a single variable. It gives little information about writing a whole line. U03.L11 can pass after the last 1 becomes 0. U14.L02 can pass after the second G becomes F. The CF-A brief already contains 1,725 characters of starter code. A separate blank draft would give a clearer picture of independent skill without making simple discoveries laborious.

**Keep the concepts distinct.** A slot is a share of the enclosing span. In a four-token bar of 4/4 a slot may be a beat. Inside brackets it is a fraction of that beat. An angle-bracket choice advances across cycles. A written one-bar loop can fill four bars of a song. In U01.L01 the prompt asks for a one-bar beat while the prose asks for four bars. Say “Write one bar. Oak repeats it four times to open the song.” Test the learner with a rest, a subdivision and a changed tempo, one at a time.

### 2. Make passing work demonstrate the advertised skill

I ran the lesson grader against a deliberately sparse piece using each starter's tempo line and one repeated piano tonic. It received 1.0 in U00.L02, U02.L07, U03.L01, U03.L06, U03.L07, U03.L08, U03.L11, U07.L06, U11.L01 and U11.L02. A sustained tonic is a valid first exercise. Several later claims need stronger evidence.

| Musical claim | What to listen for | Acceptable freedom |
|---|---|---|
| G major and F major in U03.L06–07 | A phrase that actually includes F♯ or B♭ once and lets the listener hear its relationship to the key | Any register, sound, direction or rhythm that works within the brief |
| Question and answer in U07.L06 | Sound in both halves, a recognisable idea returning and a more settled end to the answer | A varied opening, displaced rhythm or a different path to home |
| Hook writing in U07.L10 | A returning figure with space or contrast. Invite the learner to sing it after one silent bar. | Chance operations are one technique among many |
| Pentatonic riff in U11.L02 | An audible short figure with at least one change of pitch or deliberately varied rhythm, then a return | Repeated pitches and rests are legitimate musical material |

Use a single coherent musical criterion when possible. Keep other observations as suggestions, and supply tests with several musically valid alternatives. Avoid a universal minimum note count. It would penalise drones, pedal points and deliberate space.

### 3. Align learning evidence with what the learner actually did

These are baseline implementation findings. Changes should preserve prior work, distinguish quiet alternatives and avoid retroactive penalties.

| Priority | Observed behaviour | Recommended test or correction |
|---|---|---|
| High | In `server/src/services/mastery.ts`, the family-level test accepts any linked non-concept family. All 22 perception and production nodes link to a mixed review with mastery level 1. A missing family state defaults to 1. A perfect score can therefore clear the family condition while a real drill is still at its first level. | Exclude mixed review containers from the level decision. With E07 at melodic dictation level 1 of 5 and good scores on two days, hold at practised. Repeat at level 5. Check that the same mixed card is not counted twice for freshness. |
| High | In `course.ts`, every returned rubric row can add a success or a zero at weight 1.5. There are 377 optional rules across 180 lesson Makes. A successful U07.L10 hook can get two zeros for declining chance and exceeding an octave. The rubric path also bypasses the adjusted step score. | Ignore unmet optional suggestions. Keep positive optional observations only when they demonstrate the named skill. Compare an unaided pass, a reveal, a tutor draft and a retry. Preserve a clear distinction between guided completion and independent performance. |
| High | R01 and E01 are production nodes so the blanket no-mic pause in `mastery.ts` also covers taps. V01, V03 and V04 appear on code rules. V05 is listed on the bass degree-pad family and can receive evidence from identifying, coding or self-rating a bass line. | A keyboard tap should still count with the microphone disabled. Voice claims need an actual sung response. Test quiet fallback, singing, a degree-pad response, the U06 checkpoint, a bass transcription and a personal recording checklist separately. |
| High | Creative mastery requires two distinct rubric pieces. M06 and M09 each have one eligible lesson piece and no capstone rubric. The U07 checkpoint has an answer-writing task and a hook Make, yet passes only checkpoint evidence to mastery. | Count a genuinely successful second composition, for instance the appropriate checkpoint piece, once. Retrying the first draft or failing an optional row must not create another piece. Preserve the two-day condition. |
| Medium | In `cando.ts`, two strong days on any linked skill can upgrade the entire claim after the source is done. 67 statements have multiple skills. A learner can have melody evidence without having sung the minor tune named in `cd.transcribe.minor-tune`. | Split independent actions or require evidence of each essential component before a strong combined claim. Distinguish exposure, aided work and unaided return. A quiet learner can still earn the transcription claim. |

### 4. Give every checkpoint result a real path back

I exercised `GatesService.composeCheckpoint` for all 17 definitions with all lesson levels open, attempt 1 and no prior repair debt. This isolates the structure of the recipes. Real histories, quiet choices and debt can alter the mix.

- Of 121 named gating skill positions, 26 had no item scored directly under that skill and 37 had one. Of the 26, 25 were listed as secondary skills on authored work. The service uses the first skill. In J.CP1, writing the major and minor progressions can test J06, yet the score attaches to J05. The sung J07 task should remain non-blocking. In U07.CP the optional second melody track is a weak proxy for M07, since two tracks can play in unison.
- With sound enabled, U14 had 6 items, U10 and U11 had 9, U04 and U09 had 11. U03 had 26 against the recipe's maximum of 18, and U06 and U13 had 18 against 16. The U03 recipe cannot fit two tasks for each of 13 skills in 18 slots. The padding loop can also stop early on a skill with no generator. Use focused coverage and rotate lower-priority review across days. Keep the musical Make. Avoid filling a quota by repeating the only available family.
- At baseline, 36 directly scored skill positions lacked a family for repair. `course.ts` can return two planned sets with no family. `server/src/srs-wiring.ts` drops null families while `CheckpointPlayer.tsx` promises sets. For each of these, link back to a named exercise or a new short attempt. A learner who misses the hook should get a chance to make another hook.
- S08, S10, C09, C10, B03 and J06 each had a single eligible lesson, no directly linked drill family or fact-deck unlock, no independently scored checkpoint item and no capstone rule. The musical idea can recur elsewhere, but the skill's evidence does not follow it. Give each a deliberately spaced return in a new context.

Map multi-skill items to their observable parts. An item containing two chords does not show which one the learner missed if the only result is a single aggregate score. Count the item once in the pass score. Show secondary progress only where the response supports it. Keep local preview and server scoring in agreement.

### 5. Make the transcription ladder playable in a regular installation

All 25 authored repertoire files returned false from `songVerified`. Regular mode in `server/src/services/index.ts` leaves the human-verification lock active. The song and standard ladders therefore had no selectable verified repertoire at L5, L6 or L8, while the level-up logic could still suggest L5 after L4. This finding concerns ladder availability. Capstones and reading excerpts have separate paths.

Preserve verification. Distinguish a repertoire candidate, an authored answer key, a verified edition and an available exercise. Say what can be practised today. Offer a fresh generated piece or a personal recording when the next pool is empty. A reliable interim option would be an original Oak recording rendered from an authored score whose events and accepted variants are tested. Label it as an Oak study.

The verification queue should begin with enough material for progress at each level. Compare source edition, phrase cuts, pickups, metre, rhythm, pitch, harmonic substitutions and accepted variations. Have a musician record which differences are intentional in Oak's rendition. Include examples with equivalent rhythms encoded in more than one way. Only a genuine reviewer should sign an edition check.

For a first independent transcription, keep the short kick warm-up. Vary the second kick on a later visit. Ask for the same rhythm on a different drum in an empty line, then a second bar of the learner's own. In personal audio, have the learner mark the first downbeat, tap a short stretch, check the last downbeat for drift and loop two bars. Ask for a hummed outline before exact notes, then one bass landmark and an ending. The key selector's major/minor pair is too narrow for a learner returning with a modal piece. Keep the option to leave the key unsettled.

## Unit-by-unit revision plan

The right column proposes one audible task per unit. It can replace an existing example, inform a repair exercise, or travel with a copy into Studio. It need not become another required screen.

| Unit | Lessons | Unit song | One useful return |
|---|---:|---|---|
| U00 | 2 | First sketch | Mute each part, name the missing sound in plain language and change the final piano note. Reopen the saved edit and identify what changed without a prompt. |
| U01 | 9 | Count me in | Start with the hands. Count four, clap the backbeat through a silent bar and enter the snare from memory. Repeat in three using the separate U01.L08 sketch. |
| U02 | 8 | The riff song | Hear a rising or falling answer in another timbre. Rebuild it with explicit octaves, then check it on the roll. Distinguish pitch height from a brighter sound. |
| U03 | 11 | Home in three keys | Sing 1–3–5, write 0–2–4 and move the phrase from C to G. Ask for the new note names and a short answer using the leading tone. |
| U04 | 4 | Side by side | Hear a fourth and fifth from two starting notes, then write the second line against a tune. Test naming by letter span as well as counting half steps. |
| U05 | 9 | Climb the chord | Play the same three pitches with a different note in the bass. Have the learner name the chord, then its bass. Keep the hand-written voicing before automation. |
| U06 | 13 | The long way home | Transcribe a root-position loop. Repeat with one inversion and ask where the bass stops giving the root. Revisit C10 by adding a fourth chord tone to one bar. |
| U07 | 11 | Somewhere to land | Improvise an answer over the second four bars and recreate the opening motif by ear next time. Leave the final note up to the writer when the brief allows it. |
| U08 | 6 | Ground floor | Sing the bass at a comfortable octave. Add one approach into the next root and compare a step from above with one from below. Attribute listening and singing separately. |
| U09 | 7 | Turn it around | Mute the lead. Mark the return of the chorus from changes in density, register and rhythm, then move one transition by a beat in the code. |
| U10 | 9 | After dark | Compare F–G♯–A with F♯–G♯–A, then descend with different sixths and sevenths. Ask which version serves the phrase. Treat the classical ascending pattern as one use. |
| U11 | 8 | Down on C | Match equal-length examples of pentatonic and seven-note lines. Hold C against a G chord, hear its relationship to B and choose when to resolve it. Invent a two-bar answer. |
| U12 | 6 | Seventh heaven | Keep the root and rhythm fixed. Move one inner note to change the chord quality, sing the moving line and use it to identify an unfamiliar chord. |
| U13 | 6 | Ahead of the beat | Tap two broad beats over six eighths, then three beats over the same six. Keep the grouping audible when the hat drops out. Write the two groupings explicitly. |
| U14 | 6 | Four colours | Hold the bass on D and alternate B♭ with B in the same line. Write a new Dorian phrase that reveals the characteristic sixth without changing the harmony. |
| U15 | 6 | Visitors | Remove the chord names. Find the chromatic leading tone by ear, predict its destination, then build the applied dominant around it. |
| U16 | 5 | Borrowed light | Sing A–A♭–G through F–Fm–C. Place the moving pitch in a different voice and listen again. Compare with an applied dominant targeting another chord. |
| U17 | 4 | The long way round | Stop after the apparent new tonic, then add a confirming phrase. Ask which key now feels like home, what supports it and where to change the Strudel scale plan. |
| J1 | 5 | Two-five street | Hear a suspended chord beside an added-note chord. Sing or locate the third, then write a two-note guide-tone line without calling a voicing helper. |
| J2 | 4 | On the road | Write a minor iiø–V–i from a bass and guide tones in an unfamiliar key. Compare natural and altered ninths with the same register and attack pattern. |
| J3 | 5 | Four rooms | Hold the top note constant. Move the second voice from the top down an octave and trace the new lowest voice. Check how a bass part changes the result. |
| J4 | 4 | Back to the top | Locate the bridge without the chart. Transcribe the turnaround as roots first and then chord qualities. Write an original two-bar pickup into the head. |
| J5 | 5 | Home by another door | Keep a melody fixed while a new bass approaches the tonic by half steps. Record one reason to keep the substitution and one reason to undo it. |
| R1 | 6 | In the pocket | Compare delayed offbeats with softer offbeats. Tap the unmoved pulse and change timing alone, then velocity alone. |
| R2 | 5 | Crosscurrent | Reopen a five- or seven-beat sketch. Change the grouping without changing the number of eighths. Explain the difference between the bar length and the accents. |
| R3 | 5 | Wood and iron | Hear a two-bar son clave, sing a phrase across it and keep the direction when the percussion drops away. Use a second example that interlocks without doubling every hit. |
| A1 | 7 | Turn the dial | Use one sustained note. Predict an envelope change or filter change before turning the control. Compare at similar loudness and recreate the sound on another pitch. |
| A2 | 9 | Room to breathe | Keep the hook recognisable in two contrasting arrangements. Compare at similar loudness, identify which part gives the entrance away and rebuild that transition from an empty section. |

## Lessons, language and sound

**Point the ear at a musical event before scoring it.** U07.L02 asks which melody holds attention, U07.L10 which the learner could sing back, U06.L12 which tune is easier to follow, and J3.L02 which texture turns to mud. Listeners can disagree in good faith. In U07.L10 ask “Which tune brings back the rhythm of its opening bar?” if that is the distinguishing feature. Then ask “Which one would you keep?” without grading preference. In U06.L12 ask where the chord attacks line up with the snare. In J3.L02 identify the closest spacing in the bass and let the learner compare clarity on their own system. Confirm every reworded distinction against both clips.

**Remove easy shortcuts in ear tests.** In U11.L01 the pentatonic runs end in two rests while the major-scale runs fill all eight slots. A learner can answer by counting attacks. Keep pulse, length, register, sound and number of attacks alike. Change the scale material, vary the contour and use a new tonic later. In U03.L03 the prompt itself spells out which ending goes 2–1. Move this to the explanation if the goal is listening. In the 44 two-option, single-answer audio-card exercises, the second authored option was correct 29 times. Where explanations name A and B, rebalance the authoring or bind labels to the shuffled position everywhere. The listening room already randomises its comparisons.

**Separate a model from a universal rule.** Useful replacement lines include the following.

- U06.L09 — “In these four bars the bass plays every root. Match each root with the chord’s quality. Soon the bass will move under the same chord.”
- U07.L06 — “These two phrases start alike. The first stops on V and the second comes home to I. That stronger ending makes the second phrase sound like an answer.”
- U10.L01 — “The third moved down a half step. Does the new chord feel darker to you? Keep it minor and try a faster groove.”
- U10.L08 — Replace the promise of all three minor forms in tomorrow’s warm-up with a specific comparison the learner can make now. Only promise a later return when the planner has actually scheduled it.
- U11.L01 — “These five notes have no half steps between neighbours. Hold one while the chords move. Where do you want to let it go?”
- U11.L03 — Keep the excellent distinction between stepped piano notes and a sung bend. Ask for a short vocal or instrumental answer to the riff before giving another scale label.
- U03.L02 and U11.L01 — “Strudel counts positions in the chosen scale from zero.” In C major, index 3 plays F. In C major pentatonic, index 3 plays G. Connect note name, musical degree and index with a single selected note.

**Give listening enough real time.** I summed the stated bars at each clip's own tempo for the 189 listening steps. A single pass through the clips in U07.L10 S1 takes about 37 seconds against 30 planned. U09.L06 S1 takes 67 against 45 and U09.L07 S1 takes 77 against 30. Allow reading time and replay. A shorter first comparison followed by the full arrangement can work better than accelerating music. Let the learner know whether they are hearing the whole piece or an excerpt.

## Songs, repertoire and capstones

I ran `checkSong`, `checkPlanCoverage` and `checkSongStep` from `content/validate/unit-songs.ts` over all 27 unit songs and all 183 lesson placements. The run returned zero issues. The checks cover event-level consistency across Pop, Indie, Jazz-soul, Funk and Electronic, the reference placement, and starter and plan constraints. They cannot judge musical interest, whether the learner's own part is audible or whether every valid learner alternative fits the accompaniment.

The arrangements range from 37 to 64 bars. Uniform 4/4 across all 27 unit songs and 20 capstone definitions means the six lesson metres outside 4/4 all lead to separate sketches. This is sensible for inserting a take into a fixed arrangement. Give the separate sketches a destination. R2.L01–03 could form a short sequence with a choice of 3+2 or 2+3, a seven-eighth groove and a 6/8 answer. Offer a listen to the finished sketch with the learner's count-in and let it become an independent track. Preserve its original metre throughout, including preview, cursor and export. The current listening preview uses BPM divided by 240 and four beat markers per bar.

U07 shows how an arrangement can teach. Its verse asks and answers, the chorus moves a motif, the bridge trades parts, a stop leaves room for a pickup and the ending uses a suspension. Each section gives the learner an audible job. Borrow that precision elsewhere. When a new take replaces a line, play two bars before and after the join and offer the original beside the new take at comparable loudness. Name which parts the learner wrote and which are still Oak's. Let the learner keep an intentional rough colour. A sustained half-step clash can be expressive.

| Capstones | Keep | Add before or after release |
|---|---|---|
| C0, C1 | Short, attainable drum and riff pieces | A fresh one-bar start with no named track supplied, then silent counting before the loop returns |
| C2, C3 | Harmony, melodic writing and section contrast | A comparison with the backing muted and a second ending written from memory |
| C4, C5, C6 | Minor, blues and modal briefs with distinct harmonic jobs | A contrast take with a single changed pitch. Let the writer choose which mood to keep. |
| C7, CF-A | Multiple chromatic techniques and a complete song | One self-defined intention, one revision a listener can locate, and a final play-through with no visual guides |
| X1, X2, CF-T | Phrase cuts, layered bass and changes, form and arrangement | Mark sections copied independently, heard with help and revealed. Revisit one revealed phrase from a fresh start later. |
| JC1–JC4 | Guide tones, blues, contrafact and reharmonisation | Play a sparse version, sing an inner voice or point it out, and transfer one turnaround to a new key. |
| RC1, RC2 | Pocket, clave, layering and cross-rhythm | Drop out the timekeeper for a bar. Ask where the ensemble should re-enter. |
| AC1, AC2 | Same melody in contrasting versions, then a complete production | Compare at similar loudness. Name the most important difference in attack, space, register or density. |

## A cohesive path through the app

1. **Today** should choose one intention from the lesson, current project or a due retry. Say what the learner will hear and what they will leave with. Show the lesson path first for a novice. Keep free play, projects and practice available.
2. **Lesson** should preview the sound, isolate the part and invite a prediction before the code explanation. On error, separate “this pattern could not play” from “the third hit came early”. Give the next listening action and a direct way to replay the relevant bar. Keep visual supports optional on blind listening tasks.
3. **Listening room** should offer comparison, reconstruction and a fresh line with choices hidden. On return, use backing only first. A solution peek should lead to another guided attempt. Matching a fixed puzzle again demonstrates memory of that phrase. A varied phrase tests transfer. Keep these records separate.
4. **Studio** should accept the current task as an editable copy with the learner's tempo, metre, key and sound choices intact. Let the learner begin with one part or an empty line. Use the existing version comparison and cards to invite a deliberate change. A clean undo path makes experiments safer.
5. **Transcribe** should keep the source and the reconstruction aligned by bar. Offer slower playback, an isolated part and one-click return to the original speed. Ask where the mismatch begins before displaying pitches. For self-assessment, invite one concrete observation such as “my bass arrives a beat late in bar 2”.
6. **Album, goals and progress** can close the loop with one playable example. “I could hear the bass move down, so I changed bar 3” has more instructional value than a count of finished sessions. Keep calendar activity separate from demonstrated musical skills.
7. **Tutor** should keep the current graduated hints. A volunteer ear question is most useful before code is offered. After an assisted fix, ask for a different phrase with the same musical job and keep the tutor optional throughout.

## How to verify the changes

Use local fixtures and a disposable learner profile. The following checks complement the existing content and browser suites.

| Check | Evidence of success |
|---|---|
| A new learner with no microphone starts U01 | They hear the loop, place the backbeat, repeat it from an empty line and save it. A tap can count. A voice claim remains pending. |
| A learner deliberately leaves every optional stretch unused | A musically valid Make passes. No missing suggestion contributes a failure or an extra piece. |
| A learner passes a checkpoint with shared-skill questions | The result names only skills actually assessed. An unsuccessful attempt offers a working return for each missed skill, including those with no drill family. |
| A learner returns after a hint | Repeating the solution that day does not advance independent recall. A later fresh phrase can demonstrate the same skill independently. |
| A learner has a strong score and a low real drill level | The mixed review cannot satisfy mastery by itself. A graduated family still contributes appropriate freshness. |
| A learner completes L4 in a normal build | The next available exercise plays. No invitation leads to an entirely locked pool. |
| A learner opens a sketch in 3/4, 6/8 or 7/8 | The pulse, grouping, bar counter, transcription view and saved copy agree. The original remains recoverable. |
| A learner writes a second ending in Studio | They can hear both endings in context, explain a choice, save the preferred take and reopen that same version later. |

**Reproduction notes.** For the inventory, load `loadLessons()` excluding `sample`, `loadCheckpointFiles()` and `registries` from `content/index.ts`. For the simple-tone test, use `grade` from `content/validate/harness.ts` with the lesson's own Make, its tempo line and a single `mel: note("c4").s("piano")` line, substituting the local tonic in octave 4. For the starter comparison use the minimum Levenshtein distance over trimmed passing code fixtures. For the checkpoint audit, count gating items by `skillId` in the composed attempt and compare each ID with the declared `gated` set. Inspect secondary mappings and deliberately non-blocking tasks separately.

**Human follow-up.** Observe a beginner at the first editable loop, after U03, after U07 and after a break. Give a fresh example without identifying the tool to use. Record where they hesitate, which hints they need, whether they can hear their own change and whether they can reproduce it next time. Include quiet learners and an experienced musician new to Strudel. Their errors will help distinguish a musical misunderstanding from a syntax, audio or navigation problem. The most meaningful result is an independently made phrase the learner can recognise and vary by ear.

## Follow-up checks

15 December 2026 · Current working tree. These are checks on the musical material, playback and decisions Oak makes. A learner trial is still needed to measure what people retain.

| Question from the baseline | What changed and what I checked |
|---|---|
| Can a learner start a second draft? | Across all 185 lesson Makes, `practiceStarts` can offer just the tempo. In 168 starters it can also empty at least one named part while preserving its sound and the band. The two drafts keep separate code and assistance state. The remaining starters include arrangements where removing a line would change more than one part. |
| Can one repeated tonic still pass? | I repeated the sparse-piece test above on all 185 Makes. All returned a decision. Only U00.L02 passed, down from ten. Its rule checks the final note. A lone tonic satisfies that narrow rule, although the prompt asks for an edit to a supplied tune. Treat this as a first encounter with home. |
| Is a correct edit evidence of independent writing? | The same distance calculation finds 21 starters within one edit and 40 within two edits of an authored passing fixture. Keep short discoveries, then ask for a new phrase from a rest. A fixture measures one route through a check. It cannot say which route the learner took. |
| Does credit follow the work? | The mastery, checkpoint coverage and capstone evidence tests now distinguish direct practice from mixed review, an absent family level from level 1, and a distinct creative task from a repeated piece. Quiet mode keeps taps available. The voice check requires voice evidence. M06 has question and answer work in U07.L06 and U09.L01. M09 returns in a four-bar hook in U07.L10 and a blues exchange in U11.L08. |
| What can a learner do next? | Checkpoint recovery selects practice for the missed skill at an open level, or a specific lesson task when no set fits. In the normal release, L5 and L6 each have three original Oak studies. L8 has four, including one with unequal sections. Ladder tests keep pending historical editions locked and check that repeating one blues cannot count as two. Edition review remains human work. |

### Hearing one line through a band

In the reported swing trial the learner found all 36 melody entrances and 11 of the 36 exact pitches. They also found 14 of 15 bass pitch classes and 25 of 30 harmony targets. Bass pitch class ignores octave. Those marks answer different questions. The earlier, nearly exact D minor performance in 6/8 is encouraging. The two examples alone cannot separate an octave error, a missed interval and attention switching from trumpet to electric piano.

The Listening Room has grown to 40 writing studies with three takes each. For the first 90 takes I compared the actual Strudel events with and without a count-in. A percussion part that shared the count's label could disappear. The click now gets a free label. J4 places a real swung offbeat in each bar of the piano line against walking bass, ride and electric chords. The focused browser check heard the performance, observed three sampled solo attacks, a bar without new attacks and a return of the band. Instrument tails decay across the gap.

Try this sequence in **Write by ear → Practise one bar** on a single moving part.

1. **Keep the voice.** Listen to the band. Follow the sound of one player into the solo. Choose two notes and hum them in the gap or hear them inwardly. Is the second a repeat, a step or a leap? Keep listening for that pair when the band returns.
2. **Keep the time.** Write every entrance on one repeated note. Hear the band, the rhythm of your own line as taps, then both. Fix the drift before changing pitches. The taps come from your draft. Oak never fills it from the performance.
3. **Find a pitch, then its neighbour.** Try a starting pitch and its octave. Change just the next note while keeping the timing. Sing or imagine the distance again. On a personal recording, compare two plausible readings with the preceding and following beats. Reducing the bass still leaves any trumpet and keyboard notes in the same register.

### Next transfer trial

On another day, give the learner a previously unheard short mix. Change one variable at a time, beginning with the lead instrument. Keep the first full draft before any solo, slower playback, bar practice, hint, example or correction. Count entrances, correct pitch classes, register and adjacent interval direction separately when a score exists. Keep an untracked old draft marked unknown. Assistance is useful information for choosing the next exercise.

For a recording without an answer key, ask the learner to play two possible readings against the original, explain one audible reason to prefer a note and write a new reply with that same interval. Return to the recording after a break. Listen for whether the player can find the voice again and reproduce the phrase from an empty line. Mark unresolved notes as uncertain and leave the work unscored.

### Can the learner hear what the question asks?

The first swing comparison in U01.L09 used to name the changed card in the prose and play the two grooves for different lengths. Both now last two bars with the same kit, level and number of hits. The second hat lands halfway through the beat in A and two thirds through in B. A learner can compare the hats alone after answering. In J1.L02 and U05.L08 the replay now isolates the moving chords above a fixed bass. In U08.L03 it isolates the approaching bass note.

In the tutor-off trial the student heard the filter changing in A1.L06. They mistook a four-click lead-in for part of A2.L04 and missed a drum edit. With the count and bar numbers visible and the extra click removed, they heard kick–snare–kick–snare become kick–kick–snare–snare at full speed. They could still distinguish the bars at 75% after checking. They knew a swap was likely on the second attempt. Use a fresh recording to check transfer.

| What was checked | Result |
|---|---|
| Authored listening | The 329 code sources produced 12,985 events matching their written timing, duration, pitch, instrument, kit, sample and levels. Keeping 438 velocity markings lets soft strokes select their own samples. Four quiet hats at the end of the U09.L06 fade now survive playback. The threshold for grading stays unchanged. |
| Generated and written material | One draw per sounding family, level and category gave 954 comparisons with the corresponding Strudel events. All matched on timing, duration, pitch, sound, kit, sample, gain and tempo. The eight rhythm cards matched the engraving and the eight chord cards played both chords. This sample cannot cover every draw. |
| Short examples | Checked 468 Toolbox clips and 716 short lesson excerpts. Arrange and Form now reach the chorus. Band plays the backing under the learner's claps. U10.L06 keeps natural minor before harmonic minor on every pass. The 51 authored audio comparisons had distinct performances of equal duration. |
| Focused browser listening | The audio bus carried the Band between the claps and the filter sweep in the isolated pad. The scheduled hats preserved their swing. Changing speed during a single bar kept the next downbeat out of the selected passage. These are sound and timing checks. Only a fresh learner performance can show what someone heard and retained. |

### Transfer from the first edit to a new recording

15 December 2026 · Follow-up with the real lesson grader, drill generator and two student-agent reports. These are measurements of particular tasks. Neither agent can establish what a first-time musician will remember after a break.

**Editing and recall.** I removed the edit markers and raised only the starter tempo by one beat per minute on all 185 Makes. The only pass was the open introductory loop in U00.L01. The [first session](first-hour.md) showed why the small edits help. The learner could explain six sounds sharing four beats, yet writing a pitched line in Blank first produced six low strikes when they omitted `.scale()`. In 130 core lessons I found 77 opening listening prompts with a recall cue. Of 17 top-level dictations or transcription steps answered in code, only the U01.L09 drum task opened without a supplied part. Those counts exclude checkpoints, projects, the Listening Room and optional fresh drafts.

**A useful next test.** On the next visit after U02, play an unfamiliar two-bar riff. Start with just the tempo. Ask for the same rhythm on one pitch, then the melody, then an answer that keeps the rhythm and changes one interval. Save before giving a prompt, playing a model line or showing syntax. If the learner can hum the phrase and cannot type it, give just the shape of the missing Strudel call. Repeat with a different take. In U06.L09 S5 the prose asks for recall while the prompt and checklist supply I V vi iii. Treat that as arranging a known progression. Test recall on another loop before showing its numerals.

**Priorities from the musical checks**

| Task | Result at the time of the probe | Teaching decision |
|---|---|---|
| Hearing a bass through changing chords | For `fam.har.bass` I generated 240 seeds per category with all categories open. L2 diatonic roots produced 139 different answers. L3 inversions had three and L4 two-per-bar had two. At L4 the direction of the very first move predicted the entire eight-note answer on 240/240 distinct Strudel sources. | Include pairs with the same opening, bass sound and register but different later moves. Test the final two notes with no chord names shown. Recheck how many answers the opening alone predicts. |
| Matching bass degrees and register | In U06.L05 S4, U06.L09 S3, U08.L05 S2 and U17.L04 S5, adding seven scale degrees to every other bass note in a passing answer still scored 1.0. U17.L04 S3 rejected the same octave jumps on the tune. U08 explicitly accepts putting every fifth above its root. | Keep degree credit. Say what matched and offer a second listen to the first place the bass moved in another direction. On a new advanced take allow one octave shift for the whole line and compare the intervals. |
| Making an idea return | In the probe, two isolated notes in `mel: note("<c4 ~ ~ e4>").s("piano")` met the motif checks in U07.L02 and U07.L10. U04.L04 accepted `<c4 d4>` as a transposed riff with no internal interval to preserve. | Ask for a recognisable figure in the specific bars being compared. Keep space around a short idea. Try two notes separated by a rest as a positive case. |
| Lifting a whole arrangement | Deleting the melody from an otherwise correct U17.L02 or U17.L03 scored 1.0. In the lift, deleting only the bass or only the chords passed too. | The revised L02 and U17 checkpoint check the first chord and bass entrance of each returning bar and require a moving tune. L02 also compares the degrees. L03 listens for the moving parts and a closing E or E7 to Am. Feedback locates the problem part and bar. |

**Retest of short ideas.** A tempo edit or a single new pitch cannot demonstrate a transposed riff in U03.L10 or U04.L04. The first figure needs an audible move. U07.L02 and U07.L10 now check for at least two attacks in an idea before counting its return. A rest between them can be part of the figure. Headless checks include repeated pitches, syncopated entrances, isolated single notes and an opening that fails to return. In the 240-seed bass sample, level 3 produced 104 different answers and level 4 produced 192 after expanding the later choices. Practice still needs a fresh test on a new song.

For the U17 retest I changed each of the three parts separately in 12 passing answers across the two lessons and the checkpoint. Deleting it, muting it, substituting a kick or repeating middle C produced 144 rejections. Accepted versions included a late melody with two bars of rest, a different octave, broken chords above a hand-written bass, a longer song and G♯ in the bass resolving to A. These rules check the main changes. The learner still judges passing notes, balance and phrasing.

**Why a second draft needs evidence.** In [Shale Bay](student-walkthrough.md#shale-bay--trying-the-comparisons-without-hints), the student matched all 94 entrances and lengths, including 48 hats. Both drafts matched six of 19 melody pitches, seven of nine bass pitches and 11 of 18 keyboard pitches. Revision traded some correct notes for other correct notes. The original answer *Second Tide* showed more independent control over motif, timbre and cadence. For the next unfamiliar mix, ask the learner to mark one note they trust and one they are unsure of. Audition just one change between the surrounding beats and return to the full mix. Where Oak has a score, report lost and recovered notes separately. On a personal recording, leave both guesses playable and mark uncertainty.

**Retest on the same piece.** After hearing all eight bars of the isolated melody, the student improved from six to 17 exact pitches on *Shale Bay*, then matched the remaining two by comparing bar 6. Hearing each keyboard voice separately helped resolve the chords. Oak now suggests a whole-line replay for pitch differences in three or more bars when most attacks are in place. It keeps the chosen bar ready for a shorter comparison. The learner can also hear a bar where a previously correct note slipped, even if the total did not change. This is assisted revision on known music.

**Fresh material.** The short practice in Follow a melody asks for two independent drafts before supplying feedback. Each pair changes the instrument, register and one of three notes. In the second trial a leap up to E6 exposed a reference selector that stopped at B5. One agent matched the phrase after six or seven tries by narrowing down the written hints. The revised set introduces five smaller steps before the high-register leap. On a fresh trial the agent got both opening notes right in each take but missed both last notes. On an earlier trial the written syntax example happened to give the entire solo. We replaced it with a single repeated pitch. See [the student log](student-walkthrough.md) for what was independent, what needed help, and how the student used a line of their own in Studio.

### Hearing the bass in place

The listening player had used the first accepted solution as its recording. In U08.L05 that solution took the fifth above C while the authored bass went below it. In U17.L04 the full mix sounded identical to the solo. The player now starts with the authored recording and can isolate the part. Focused checks also confirmed the backing in U06.L05, U14.L02 and U17.L04’s melody task.

U06.L05, U06.L09 and U08.L05 keep credit for correct degrees and rhythm. After a pass, learners can hear the first different move at the same speed and with the same bass sound. In a browser check U08 played the learner’s C2–G2, then the recording’s C2–G1. Stopping the comparison left Continue available. A consistent shift needs no correction.

U17.L04 now asks for the intervals of the whole bass line, as it does for the tune. A focused browser trial played the ballad with keys and tenor, isolated the bass, rejected alternating octaves and offered the first missed bar without showing the answer. Moving the entire line up an octave passed both checks. Fixtures also covered moving it down and changing only the last note. These checks establish what the player and grader do. Hearing the register unaided in a fresh recording still needs a learner trial.

### What the ear can trust in a new drill

I compared generated pitches and onsets, the printed Strudel and the after-answer performances. The probes used 240 seeded trials per category with all choices open unless noted. They measure the exercises, so a learner trial with new material is still important.

| Task | What I heard or measured | Change and retest |
|---|---|---|
| U01–U13, name the clap | A silent strategy sorted the four choices and picked the first offbeat among the middle two. It got 1,422 of 2,400 draws across eighths, sixteenths, triplets and 6/8. | Choose four neighbouring counts before placing the clap. Any can now be right. The same strategy got 570 of 2,400, close to the 600 expected by chance. |
| R1–R2, compare grooves | The hard swing replay labelled eighths kept all sixteen hats. Several doubled on the next beat. The 4-against-3 question alone had a fifth button. In 79 of 240 polymeter comparisons a hat played both roles. | The replay sounds eight distinct hats per bar, checked against Strudel for all three swing ratios. The same four choices appear throughout level two. A rim or bell now plays against the reference hat. |
| U15–U16, find the visitor | The buttons gave away bar four on 93 of 240 V7/V trials. In those loops the replay stopped before the destination. | Every question offers bars two through four. A last-bar secondary dominant now leads into its intended chord on the repeat. The two-chord replay includes the landing. |
| U17, hear a new home | On a lift, octave wrapping displaced at least one bass note in 97 of 240 performances and keyboard notes in 109. The isolated tonic comparison reversed 147 of 240 ascending fifths. In 125 of 240 moves to each of the relative minor and the dominant, the excerpt stopped on the new V. | Every repeated voice now rises by the given interval. All 720 isolated comparisons moved in the stated direction. A visit can sound the same as a move through the first resolution. Listen for the last cadence, now present in every example, and locate the first foreign chord that belongs to a lasting change. |
| J1–J5, follow the harmony | All 117 ii–V pairs moved the lower guide tone. All 118 jazz blues put a perfect fifth in the bass against the passing diminished seventh. In 50 of 240 short cadences the bass moved the opposite way to the feedback. The eight-bar substitute missed its half-step arrival in 86 of 240 trials. | The ii–V line moved above 57 times and below 60 times. Every jazz blues now uses the diminished fifth there. All 240 short cadences followed the named interval. Long examples can ask about any of bars two to eight. All 240 substitutions fell by a half step, including on the repeat. Restoring the original dominant now keeps unrelated bars and shared guide tones fixed. |

When the next question asks which chord or how far home moved, the learner can now listen before seeing chord names, key labels and the explanation. The first grade stands. Picking an answer or choosing **Show the explanation** opens the analysis. Three targeted browser checks covered this order, private choices, keyboard playback and moving on. The related 351 automated checks passed across nine files.

### From a blank editor to a song

The hardest transition is keeping a musical thought in mind while writing its answer. Three probes used real Strudel and the first accepted Make for each lesson. The walkthrough is evidence of what one simulated learner could do. A passing arrangement and a convincing independent performance answer different questions.

1. **Hear what one edit changes.** In *Front Steps* the student set the sketch length to two bars and expected the notes to stretch. In an earlier Studio build, growing `mel: note("<c4 d4 e4 f4>")` from that length produced C D eight-bar alternation. Studio selected F in the reply. Changing that F altered zero notes but earned a changed-reply message. With eight ungrouped notes, editing the last note changed both bars 3 and 4. With `.slow(2)` only bar 4 changed. The new `studio/phrase-check.ts` compares the performed phrases, warns before losing bars 3 and 4, selects the D that actually plays and detects a shared edit. Ask a learner to predict which bars will change before choosing a note, then play the opening, reply and return in one pass. Repeat later with a different rhythm.

2. **Fade the support one part at a time.** The student in *Between Windows* wrote eight bars over their own transcription. They tried a stronger chord tone, heard the repeated G as static and kept A on its way to B. That named, reversible choice is strong evidence of musical judgment. It still leaves open whether the learner could build the backing from the pulse alone. The early Make retries offered a single part from memory in 11/11 U03, 11/11 U07 and 6/6 U08 reference answers, then just 1/7 in U09. The new `lib/practice-starts.ts` offers a part in 7/7 U09 and 4/4 U17. In U17.L02 it can locate both uses of `melChorus`. First remake one appearance while hearing the rest. On another day start with the tempo alone, invent a two-bar hook, bring it back over a new bass and explain which detail makes it recognisable. A measured pitch count by itself is weak evidence here. The two-note answer `n("<0 0 ~ 4 0 0 ~ 0>").scale("C4:major")` passed U07.L06 in its original setting. Deliberate repetition is a legitimate choice. Have the learner sing a more varied alternative, listen to both and decide.

3. **Hear the song after the first pair of sections.** Before the fix, putting `.mask("<1!16 0!24>")` on every line of the 40-bar C3 example left zero entrances in bars 17–40 and still scored 1.0 at 96 seconds. A last hit or snare loop passed too. The new C3 length line asks for a pitched sound in each half of every verse and chorus. Its existing opening check also recognises that a kick sample with MIDI data cannot stand in for the melody, bass or piano. The length row keeps the clock and names the missing bars on the roll. A sine held through bars 17–24 passes. Clip it to four bars and the row points to 21–24. Two players answering one another with a long rest between them also pass.

The same empty second verse passed C7 and CF-A, as did a silent post-bridge chorus in CF-A. Their length lines now check the sound in every verse, chorus and bridge. A groove can carry either piece. Sections shorter than four bars need only one sounding gesture. A four-bar intro with a bass entrance and three bars of rest, then a staggered outro, passed. The clock still covers the plan. The sound check uses fully evaluated windows only, with the existing 128-bar cap. It establishes a minimum of activity and cannot judge whether an extended return is compelling. Have the learner name one element kept and one changed, then compare the old and new transition without labels.

Other checks already rejected a missing second blues chorus in C5 and JC2, the missing closing vamp in C6 and an empty second or final A in JC3. C4 still allows a silent optional return. The ballad asks for a particular verse, cadence and resolved ending with no minimum length or second verse. Keep the space available and invite a listen at release. The focused run passed 314 tests across eleven files including `app/src/capstone/section-sound.test.ts`. The authored capstone checks for C3–C7, CF-A and JC2–3 reported no issues.

### Tuning an answer before the first full dictation

U00.L02 gives a beginner a home pitch over soft chords. U01 supplies a pulse and experience leaving a space. U02 adds letter names, the octave boundary at C, small steps and changes of instrument. A listener could still pass the original U02.L07 written check by walking down two white keys from a supplied E. They had been told the direction twice. That pattern offered little practice adjusting the last note when the direction was already right. In the student's sixth Follow a melody round both opening pairs were correct, yet one ending sounded like a repeat and the other leap came out too large.

**The revised U02.L07.** Match a comfortable sound, stop, then try starting on it. In Quiet, compare the second pitch through a gap and self-check the short calls. The echo instructions now withhold the direction. At S5 the learner recalls a call and writes a new three-note answer. The piano plays E4 D4 C4. A triangle wave plays E4 D4 B3. Both go down, both start on a given E, and beat four of each bar is empty. The learner can use one piano for both. Listen for the ending, try a nearby key, then keep the closer note. Entering the old one-bar solution now points to bar 2 beat 3. The target roll stays hidden for the revision and appears after two misses, a pass or a deliberate reveal. The Make keeps a bar open to imagine an ending of the learner's own.

**Transfer.** Practice opens **Follow a melody** directly. Transcribe also offers it inside the Oak recordings section. Its three notes now fill a bar of 3/4. The learner can test a pitch with **Hear reference**, save two guesses and compare the last jump on piano. In **Practice → Open listening room → Write by ear**, U02's *Three silver keys* puts four strikes into two bars with gaps. U03's *At the garden gate* compares leaps in G. U04's *Jump and turn* asks for a reversed answer with the rhythm kept. These choices matter because U03 frequently supplies the degrees to sing and U04 often asks for an interval name. Neither measures whether the learner can find a new starting note and tune a different ending from scratch.

All 34 lessons from U00 through U04 passed 442 source checks. The 82 focused tests included the six Strudel pitches, both instruments and rests, held notes, octave errors, the old repeated answer and a kick carrying pitch data. These were headless checks. They do not measure a human singer or unaided retention. Try a new pair on another day and log the first guess, any reference, the note changed and the reason. A tutorial pitch supplied in both bars makes this a guided exercise.

### Hearing the strings enter in U17.L02

The learner waited eight bars before adding strings to the last four bars of a twelve-bar Make. Oak repeated those four bars in the final chorus of the full song. The learner heard the contrast correctly. The old recap credited held chords to the verse and both choruses because a saved take owns even the spaces where it replaces Oak’s part. It recognised `arrange` with `silence` but missed a line starting with `<~!8 …>`.

The grid, history and recap now distinguish those quiet sections from the entrance. The comparison cues bar 45 and asks the listener to follow the held chords row. Another line on the same row can still supply notes. The check reads simple bar patterns, including repeated rests and binary masks, without running learner code. It skips uncertain timing and computed patterns, so complex arrangements may still need a listen.

Replaying the actual draft through the Strudel evaluator for all 60 bars produced the same 16 string events in preview and after saving, all in bars 45–52. Oak’s remaining pad plays in bars 29–36 and 53–60. A second version with `.mask("<0!8 1!4>")` gave the same entrance. All 88 focused tests passed across eight song files, including the accessible grid, comparison, and history. App and focused test type checks passed. These checks cover emitted events and the rendered controls. A fresh student listen can test whether the cue helps them explain the lift.

### What counts as a fresh performance

**Reading.** The first presentation of *Amazing Grace* in U07.L09 includes the Strudel. Keeping the relevant bars from it scored full marks for both the tune and the chords. It serves as guided practice in tracing a pickup, counting note lengths, finding the rest and reading chord names. The fresh G waltz asks two reading questions. U07.CP asks for a full new page in C with a pickup, pitches, lengths and chord stacks. Reserve a claim of independent reading for that attempt before any reveal.

In J4.L04, pasting the whole guided version into the final eight bars originally scored 100%. The walkthrough now uses another melody on the same changes, with a counted example, a swung pair and a breath in bar 4. The player reads a new opening on vibes, fixes the quality of two chords by following the chart, then finishes the head over the trio. Copying the walkthrough earned 76%. Joining its last six bars to the right opening earned 81%. Both fell short of 90%. The assessed tune remains the model for JC3. The four focused test files had 46 passes and one deferred check for the unavailable *I Got Rhythm* key. Both lessons passed their content checks.

**Hearing and arranging.** All three CF-T recordings use the same eight-bar A A B A map. One guessed map therefore fits all three. With correct backing, a looping C–D tune and a looping 1–3–5–3 tune each used to pass the arrangement. A four-note quote still matched a stock figure in *Five Foot Two*. The new checklist asks for five consecutive notes of the recording with some pitch movement. Trace their intervals and relative attack times on the top line. The learner can transpose the quotation, move the pickup or change instruments, swing, holds and surrounding material. Both stock lines failed on all three recordings. The ten focused files had 254 passes and one deferred check for the unavailable *Body and Soul* key.

One quotation cannot demonstrate an independent transcription. Store the first attempt separately from what was revealed or revised. Try an unfamiliar map such as the original *Turnstile*, whose five sections last 4, 8, 8, 8 and 4 bars. On a personal recording without a verified key, keep the first take, compare one short passage and describe the strongest remaining doubt. Invite a second listener if desired. Automated note accuracy needs an actual reference.

**A fresh reply.** In all 120 transitions across 40 writing studies, starting another take from blank cleared the answer, reply, first play and active help, and kept the previous match with its support history. After three takes the rotation repeats. Some recordings already did what their reply asked. The revised J1, J2, J4, J5, R3 and R2.58 prompts change a specific attack, approach, voicing or placement in every take. Headless Strudel checks played the paired scores against their backing for 18 current and 5 resumable versions. All 118 focused tests passed. These checks cover what sounds in the score and what the app credits. A useful follow-up is to have the learner find the changed note on an unfamiliar instrument a day later. The *Moonlit* trial in `docs/reviews/student-walkthrough.md` matched all 36 melody entries while only 11 pitches matched at first and 23 after a listening cue.

### What makes the bridge an answer

Four changes to the CF-A starter met every release requirement. A Mixolydian verse, a secondary dominant in the chorus, a borrowed bridge and a pushed chorus bass gave the learner a 56-bar instrumental. The optional third session also said “Tune heard” when I added a single C twice a bar throughout. That bypass missed the prompt to write an answer.

The revised practice compares the bridge with the nearest preceding verse or chorus that has at least two attacks. It accepts a change of pitch, placement or hold, including a one-note rhythm with long rests. An unchanged loop, two notes played simultaneously or a louder copy alone leave practice open. The checklist names the sections and bars for comparison. Releasing an instrumental remains possible. One changed note can be enough, so ask the writer which version they kept and where the return feels stronger.

The same starter exposed a useful listening decision. Changing Am to Fm in bars 37–38 leaves A2 beneath A♭4. The starter and hint now ask the listener to compare that rub with A♭2 or F2 and decide. Real Strudel events confirmed the three bass notes over the same Fm voicing. The choice remains the writer’s. All 135 focused tests across six files passed, including the rendered session and release checklists, and CF-A passed its content checks.

Other brief checks deliberately leave room for repetition. The C7 arrangement with C–E every bar and the prescribed final lift passed. So did JC3 with B♭–D repeated in each A over the reference backing and its contrasting bridge. The evidence supports a key change and guide-tone placement. To hear whether a learner can develop an idea, keep that short riff, draft a second ending for the last A and play both versions from the bridge. Ask which note made the return feel final. A repeated riff can be the right choice.
