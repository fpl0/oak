# First session with Oak

15 December 2026 · Simulated beginner · Quiet mode · Tutor off

I could reach a blank Strudel sketch, write a tune, hear it, save it and find it again. I also matched unfamiliar two-bar phrases by ear. Finding a short melody from Goals without bringing a recording was the biggest obstacle on the first pass. On retest I could choose a built-in tune, write an answer and link the sketch back to my goal. With four bars and a different meter, I needed more listening practice.

## What I tried

I started with an empty local profile in Chromium at 1366 × 840. I used the visible controls and listened to recordings of the browser’s Web Audio output. I did not inspect synthesis, analyse pitches, open solutions or seed progress. The examples below are my own attempts. I used the same local profile after restarts to revisit completed work. This was a simulated learner session. The timing trials used scripted keypresses, and the exercise results cannot establish human learning or latency.

| Task | What I could do independently | What I needed |
|---|---|---|
| Hello, Loop | I selected the boxed 4, changed it to 0 and played the edit. I wrote `5 ~ 2 0` for the second bar and saved Sketch 001. | The band made the last note hard to distinguish. Piano alone and the two ending previews let me hear it. |
| Sketch 001 | I changed 0 to 7, saved a second version by playing it, and switched to All tools and back without losing my edit. | The original feedback named both notes C. On retest Oak explained the octave and which ending rose into the first note. I heard exactly that. |
| A blank sketch | I wrote two bars with a gap in each and a rising then falling line. I found my named version under Studio and the sketch on Today. | I first typed inside the grey instruction comment and got silence. Omitting `.scale("C4:major")` then gave me six low strikes with no clear pitch change. I restored it from memory of Sketch 001. Initially I had to find Band and timing → Length to see both bars. All three points improved on retest. |
| Transcribe | On the three warm-ups I placed the second kick correctly first time with the original audio. | I could only see drum loops and importing my own recording as ways to start. |
| Heartbeat | I played the same pattern at 132, 70 and 160 BPM, added two hats, set 120 BPM and tried `bd*4`. I could explain why six sounds fit the same time as four. | The first attempt to leave space for the snare failed because Oak rejected `~`. Asking Oak for an ear draft produced the same error automatically. Both worked on retest. |

### Skipping stones

This was my first working melody in Oak’s Blank, with the supplied tempo line.

```js
setcpm(90/4)

mel: n("<[0 2 3 ~] [3 2 ~ 0]>").scale("C4:major").s("piano")
```

I changed the second bar to `[5 2 0 ~]` and named the version *Lift then leave room*. Starting higher made the fall more distinct. Bringing the last note forward left a breath between it and the same note starting the next loop. I heard both changes and reopened the named version.

## How much help did the listening tasks take?

I count an exercise as guided once Oak supplies a correction or a hint. I distinguish solo listening from the full band. The transcription editors supplied a named part with a rest. For the melody trials I wrote the pattern and scale myself. They tested recall and listening in a supplied context. The separate blank sketch tested starting without a part.

| Exercise | First attempt | Next attempt |
|---|---|---|
| Quick ear practice → Write by ear → Answer a melody | I switched to a fresh loop and started with a rest. I initially wrote a falling opening. Listening to my draft told me the first note was too high and the line should climb. | I corrected it before the first check. Oak accepted my transcription without hints. I kept the pitches in my reply, tried the gap on beat 2 and moved it to beat 3 so I would wait for the last note. The arrangement and my reason were available in Studio under Read note. |
| Listening room → Unit 1 | On The missing tick I placed the hats after beats 1, 3 and 4. | On Four small steps I wrote a fresh hat part in the full mix. Both passed on the first check without guidance. |
| Listening room → Unit 7 → A question on the keys | I needed correction. I misplaced a high note and started the answer a beat late. A slower solo and the separate bar comparison let me find the missing hit. | On take 2 I matched a new rhythm on the first check at the original speed. Solo was still active on the first listen. I brought the band back and played my version with it. Oak correctly recorded Solo. |
| Listening room → Unit 2 → Three silver keys | I needed one correction. The third strike was higher than I thought. | Take 2 passed on the first check in the full mix at the original speed. I moved my highest note from 5 to −2, reasoning that an octave spans seven steps here. The last note now fell below the first. I saved the reply and my explanation in Studio. |

## Retests after changes

- I revisited Find the Home Note from its first step. I heard the repeated C with space in between. I chose the second group in the comparison and Higher on the new line, both correct. The climb, repeated high C and descent on the roll explained 0 and 7. I replayed the quiet echo and continued without marking it. In the final task I tried both endings with the band, then used Solo Mel to hear the turn back clearly. I chose 0 and saved *Low C then spring up*.
- In a new blank sketch I found a clean line below the tempo. I reproduced my missing scale. Add C major scale explained the mapping, preserved my pattern and inserted the scale. The preview showed one bar until Play, then both bars and all six rows appeared in the Notes table and stayed after Stop.
- Heartbeat accepted the original `hats: s("hh ~ hh*2 hh")` at 112 BPM. Try writing by ear → Rest in hats now left the other drums audible. I moved the double tick after the clap, saved *Leave room for the snare* and found it in Studio. The timing tip now explains when to calibrate. My earlier before-and-after song comparison made my new drums easy to identify.
- Sketch 002 and *Low C then spring up* reopened with the focused tools and Select last note. Changing 7 to 0 played a lower C and the text explained why the next note now goes up.

## Problems on the first pass

1. **Find a melody from Goals.** With no recordings, Transcribe and vary a phrase → Open Transcribe gives a kick warm-up, a drum ladder and an import prompt. Open sketch leads to a blank editor. Tideline supplies a tune to edit. A custom goal step mapped to Practice opens the general practice page. Searching for “melody” there gave no results, while “melod” gave locked Melodic dictation. A direct route to a short piano or vibes challenge would help. Saving my answer from the Listening room also took me to an advanced arrangement with no visible link to the goal.
2. **Hear the ending quickly.** On Find the Home Note, the final task still needs a full play through to bar 4. Solo Mel made the difference unmistakable. The two quick piano previews from Sketch 001 would make comparison easier here.
3. **Choose by ear in Quiet mode.** The new step 5 still says Sing and offers “I heard it in my head.” A listening choice would test whether I kept the note in mind. The final task still shows a Voice goal.
4. **Try the next take independently.** After a guided take, Oak asked me to follow the full mix before using Solo, but the next take started with Solo already on.
5. **Interpret a timing retry.** In the Count to Four warm-up I missed the first trial. A simulated retry had 6 of 12 hits matched, 6 extra taps and a visibly growing early offset. The summary said “In time.” Explaining which part was steady and where it drifted would be more useful.
6. **Return to onboarding.** Opening Sketch 001 from the last onboarding page before pressing Done for today left Today saying “Setup in progress” at step 13 of 13. I had to revisit the final page.

## What changed on a return visit

I made a new *Transcribe and vary a phrase* goal called *Two bars at breakfast*. Try a two-bar melody opened the Listening room from Goals. I also reached it from Today and Transcribe with a second unlinked goal. Importing my own recording remained available. Opening it under a new goal first showed my old reply. After an update Oak identified the resumed take and offered Start a fresh take. The previous match now described the take I had actually finished.

On Three silver keys take 3 I replaced the rest with my own line in D major. I matched the vibes on my first check in the full band at 88 BPM. I kept the original rhythm in my answer. Trying 2 instead of 5 made a repeated note across the bar. I chose −2 instead so the melody dipped and bounced back up.

| Version | Pattern I wrote |
|---|---|
| Heard | `<[0 ~ ~ 5] [2 ~ 0 ~]>` |
| Answer | `<[0 ~ ~ -2] [2 ~ 0 ~]>` |
| Revision | `<[0 ~ ~ -2] [2 1 0 ~]>` |

I played both, wrote my reason, ticked the option to link this tune to my goal and saved. I could find Hear call, Hear reply and Select my reply above the editor in Studio. Select my reply highlighted just the pattern. Adding 1 made a little staircase back down to 0. Play saved version 2. My first explanation stayed under Read note on version 1. I finished one goal step, reopened the sketch from Goals and Today and heard the extra note. Follow course showed Parts and loops. At first Play was cut off by the bottom of my window. When I returned after the layout change I could see Play and the loop controls together.

- **Remember C.** On Find the Home Note I heard and chose Lower, Lower, Same, all correct. The second trial repeated the first comparison. Quiet mode used listening choices and a Listening goal. In the last step I changed the ending to 7, then 0, and Piano alone played the turn without the long wait. I heard high C lead down to G and low C lead up to G.
- **Tap the pulse.** A deliberately drifting series of 12 scripted taps at 497 ms spacing now showed all 12 matched, 106 ms early on average and a warning that I was getting earlier. At 478 ms it matched 7, flagged 5 extras and still caught the drift. The reported average of 111 ms late was confusing. Looking left to right, each tap in the graph was earlier than its corresponding beat.
- **Try without help.** After a Solo match, Try another take now started with the band. Opening a new take no longer carried my tip into it. If I wanted the opening note again I could ask for Show opening cue.

## Four bars in two different meters

I used the same profile and entered fresh drafts in the Listening room. I started every take with the full band at the original speed. A first check here can include my own revisions after comparing playback. I count the reference keys and the opening cue separately from a correction. These are near-term retries in a simulation. Longer-term recall remains untested.

| Study | First try | Fresh material |
|---|---|---|
| Across the harbour, 6/8 | I heard ten strikes but made the held notes too short. The listening tip taught me to count 1-la-li, 2-la-li and use `@3` for one big beat. Solo bar comparisons helped with three wrong pitches. I matched on check 5. | On take 2 I remembered `@3` but swapped the first two lengths and missed one low note. Solo and two corrections led to a match on check 3. My first check on take 3 got every pitch right after I used the reference piano. I had to shorten the last note to match on check 2. |
| One step left and Turn at the window, 3/4 | At first both comparisons were silent and reported a 4/4 tempo error. On retest I heard the third melody note arrive just before the bass in take B, and chose it unaided. | The rebuild gave me three gaps. I chose the longer first note in bar 2, the middle note of the second climb, and a rest on the last beat. I matched on check 1 in the full mix. |
| The orchard gate, 3/4 | I mistook a backing chord for an extra melody note. Solo let me hear the held note and a repeated note in the next bar. I matched on check 3 with two corrections. | Take 2 took one correction and a solo bar comparison. I had changed a held C to two notes. On take 3, `<[2 4 7] [5 3@2] [1 4 6] [7@2 ~]>` matched on the very first draft and check, without help. |
| A question on the keys, 4/4 | Returning to a different tune in F major, I tried take 3 with reference keys and opening cue closed. I could place two short notes on beat 2 and a rest on beat 3 in each bar. | I could not reliably separate those piano pitches from the rest of the band. I matched on check 3 with Solo and two corrections. |

**Answering in 6/8.** I heard two sways, with three short ticks in each. On the first take I moved a high note from bar 3 to the second-to-last tick of bar 2. That little burst of two short notes made me lean into the next kick. The gap it left made the following long note feel more settled. I heard both with a 3+3 count-in, saved the answer without linking it to my other goal, then heard the same answer and read my note in Studio.

On take 2 I erased the entire reply. First line still let me hear the question. I wrote four new bars from memory and played both. Practise one bar → Bar 3 → Compare with band let me hear backing, question and reply in sequence. I took out an extra echo of G and restored the opening so I could hear just one short note move. I saved this second answer with its own explanation.

```js
mel: n("<[2 4@2 2@3] [0@2 -2 ~ ~ ~] [1@3 ~ 2 -1] [0@3 ~ ~ ~]>").scale("G4:major").s("triangle").gain(.49)
```

**Using a reference.** On take 3 I tried writing from the full mix first. My draft survived a restart. I played G4 and B4, used the arrow keys and Enter to try adjacent notes, then played G4 and F♯4 against the end of bar 3 during separate full-band plays. Playback continued and my draft stayed intact. F♯ fit better, so I changed 0 to −1. I opened the cue only after my first check. Oak tracked the keys, cue, correction and bar listening. The keys help me compare pitches. When I use `n` with a scale, I still need to translate their letter names into numbers.

**Answering in 3/4.** In the waltz I heard a low note and two lighter chords, three evenly spaced beats. My answer was `<[0 2 4] [3@2 ~] [1 3 5] [7@2 ~]>`. I kept the three even strikes at the start, climbed to high C and left the keys alone on beat 3 in bars 2 and 4. I heard it after a three-beat count-in and saved both parts with my explanation.

**Finding that lesson.** Reading Lead Sheets was still closed on this profile. Preview started me at step 1. I used the opening example to work out the melody and chords, and the visible Skip option on optional steps. In the original step 6 quiz there were no chord symbols above the page. I inferred the chord from the stack. On retest a single legible lead sheet showed all four symbols. In step 7, Try writing by ear appeared near the top. I had to scroll past the brief and lesson notes to find Try this meter by ear. The preview says nothing is saved. The separate Listening room did let me save my own sketch explicitly.

## Finding the first pitch

I tried two new short melodies in G major with the opening cue closed. The prompts asked me to compare the size and direction of jumps, leaving the starting pitches up to me. I wrote a complete draft with the band before trying the keys. The new key display translated the last note I played into a scale step. For instance, I could now see exactly how to write F♯4 as −1 in G4 major.

- **At the garden gate, take 2.** I heard both groups of three guitar strikes and both rests unaided. The clean guitar was hard to match to a piano. I tried B, G and A for the first note. I needed two corrections and a bar comparison before I heard that it started just below G. My third check matched.
- **Jump and turn, take 3.** I heard two similar jumps down in the vibes. I wrote `<[4 0 ~ 2] [5 1 ~ 3]>`, then used Higher octave to try C5, D5 and E5. I played both parts in Solo and kept my draft unchanged. It matched on check 1. Oak recorded Solo and Reference keys.

The note name, step number and short example let me test pitches without touching my draft. When the part has a very different tone from the piano, I would like to try the same key with the part’s sound.

## From a blank to my own waltz

I created *Three in the Rain* from Oak’s Blank at 90 BPM. I wrote the piano in the default 4/4. It sounded slow for the three beats I wanted. In Band and timing I chose 3/4 and Keep 90 BPM. Oak changed the tempo line to `setcpm(90/3)` and kept the tune. I added `hh*3` for one hat per beat. Playing the two parts brought up Parts and loops. I added a bass line and left it unplayed while I looked for listening help.

I eventually found Ear practice in the panel labelled Tutor off. The first suggestion was *Where does the waltz rest?* at 94 quarters per minute. I picked loop 1 by the empty third beat. I tried Write by ear → Start with a rest. I had seen the starter, so this was a partially supported task. I got the second held note on the first check and wrote my own reply. I kept the long E, climbed to A and high C, then left the last beat free. Saving the exercise and my note made a separate copy. My unsaved bass was still in the Studio editor.

I played my three parts, then moved the rest in `<[4 2 [3 2]] [1 0 ~]>` to the end of bar 1. This let the hats tick through the space before the two quick notes and made the second bar sound like an answer. I named the revision *The hats get beat three*.

```js
setcpm(90/3)

mel: n("<[4 2 ~] [[3 2] 1 0]>").scale("C4:major").s("piano")
hats: s("hh*3").gain(.34)
bass: n("<[0 ~ ~] [4 ~ ~]>").scale("C3:major").s("piano").gain(.6)
```

Changing the meter to 6/8 with the practice panel open brought up *A step into the downbeat*. I chose the wrong loop at first. The reminder to count 1-la-li, 2-la-li and a 75% replay let me hear the pickup. I chose Keep bar length and the display read 60 dotted quarters/min. I changed the hats to six ticks, played bass on the first big beat and moved the short 3 one tick ahead of the second bar. I could hear it lead into the bass.

### Returning after the Studio shortcut was added

The Quick ear practice link beside Meter was obvious when I started a fresh 6/8 blank at 70. It opened a separate drawer. I could see my unfinished sketch behind it. The side panel said the exercise was local and at my sketch tempo.

The exercise supplied the note name D and the two long notes. I chose Start with a rest. I put D on beat 1 of bar 2. Oak pointed to “Bar 1 · 2 li”. With the 3+3 count-in, I moved D one tick earlier and matched. In the second loop I recognised D right on beat 1 of bar 2. I matched on my first check. The first loop kept my corrected line and its count-in when I came back. Closing the drawer kept my unplayed Studio draft. Opening the drawer again brought back the matched line.

I tried the same move on my own tune, *Two lanterns*. In the original I waited a tick before the peak of the phrase. In the revision I moved 5 onto the very end of bar 1, shortened it and left space before coming down. The peak came sooner and the vibes rang across the gap. I heard and saved both versions.

| Version | Pattern in D major |
|---|---|
| Before | `<[0@3 2 4 ~] [5@2 4 2@2 0]>` |
| After | `<[0@3 2 4 5] [~ ~ 4 2@2 0]>` |

Fresh sketches suggested suitable exercises at 90 quarters/min in 3/4, 96 quarters/min in 5/4, 70 dotted quarters/min in 6/8 and 138 eighths/min in 7/8. I checked the suggestions in 5/4 and 7/8 without attempting those exercises. When I changed the meter of a sketch with an existing practice draft from 6/8 to 5/4 or 7/8, the drawer returned to the old 6/8 exercise at its default 64. I would like to keep that draft and also see how to practise the new meter. On a first encounter with “2 li”, a count-in showing “1 la li | 2 la li” would help me find the last tick of the bar.

### Keeping a draft when the meter changes

After reloading I made another 6/8 practice draft at 70. I heard D on the last tick, put it there, and played my line with the 3+3 count. I left it unchecked. I closed the drawer and changed the sketch to 9/8. The next time I opened Quick ear practice, “At your previous tempo” explained why I was still seeing 6/8. I tried “Practise 9/8 (3+3+3) from your sketch”, completed the comparison and chose “Resume 6/8”. My exact line, count-in, tempo and ready-to-check state came back. It matched. This solved my earlier problem with switching meters on the same page. Leaving the page still starts over in the drawer, as the draft note warns.

## The same nine ticks in two ways

I tried the comparison pairs with Count me in off and the tutor off. I heard each loop once before choosing.

| Exercise | First listen | Support and replay |
|---|---|---|
| Quick ear practice · Nine in threes | Loop 2 had three evenly spaced vibes. In loop 1 the last strike arrived early. | On replay I heard three groups of three clicks before the vibes. I could follow the moving “1 la li” count. |
| Quick ear practice · Nine in uneven groups | Loop 1 had the longer gap after the snare. | Keep bar length made 210 eighths/min feel as fast as 70 dotted quarters/min. Count me in gave me three short groups and one long group. In loop 3 the hats were farther apart. |
| Listening room · Three waves | Take B divided each bar evenly. The middle note came too soon in A. | Full mix, no replay. |
| Listening room · A long way home | Take B left the widest gap after the last strike. In A I heard it after the first. | Full mix, no replay. The same bass and ticking hats under the same marimba made it easier to hear the change between these two exercises. |

The labels taught me which grouping to listen for. They didn't identify the correct loop. These exercises tested my ability to choose between examples of a named rhythm. I haven't yet identified an unlabelled meter from these examples. In Nine in threes, the line “The final note lands on 3 la” was visible before I played the prediction. I would hold it back until after the first listen.

**What I could write.** Quick ear practice supplied the drum sounds for uneven loop 2. I heard more room after the second hat, moved the rim one tick later and matched `s("bd ~ hh ~ hh ~ ~ rim ~")` on check 1. I also made a blank sketch called *Same nine*. I played the two groupings back to back with the same sound and saved the sketch. In the second bar the melody hurries, then waits. The hats stay steady.

```js
setcpm(70/3)

mel: n("<[0 ~ ~ 2 ~ ~ 4 ~ ~] [0 ~ 2 ~ 3 ~ 4 ~ ~]>").scale("D4:major").s("vibes").gain(.65)
hats: s("hh*9").gain(.24)
```

**What needed help.** I wrote both four-bar marimba parts from a rest, with the full band first. I kept my original timing in both. I didn't use the opening cue, piano, slower playback or Hint.

- In *One stone missing* the prompt told me to listen for the same missing accent twice. I heard it in bars 1 and 3. My first jump was too small. On the first bar replay I could hear the difference from my own line. I tried a larger jump and overshot it. Solo and the pitch corrections helped me match on check 5.
- In *The ferry bell* the prompt I saw specified “the very last tick”. I heard it in bar 2, so the timing was partly given. The full mix made it difficult to separate the low marimba from the bass. Hear this bar and My bar isolated the marimba for me. I corrected the opening of bar 2 and the B just below C in bar 3. I matched on check 3. The result included Solo even though I only used the isolated bar comparisons. I would read that as a record of what I heard. Both melodies used G, D, B in bar 3, so that part was already familiar.

## Comparing two pitches and revisiting my first draft

I tried three new takes with the tutor off. I played each whole draft before editing it. In this round a first draft is the first line I heard myself play, even if I changed it before my first check.

| Task | First draft in the full mix | What led to a match |
|---|---|---|
| *Lopsided echo*, take 1, D minor | The five ticks in every bar lined up. I had four wrong pitches in the last two bars. | I replayed the full mix once. Pitch feedback and two revisions led to a match on check 3. No keys, Solo or bar comparison before the match. |
| *At the garden gate*, take 3, G major | Right rhythm. Four wrong pitches in two bars. | Guitar pairs and Target then mine, three times in bar 1 and once in bar 2. Two revisions before checking. Check 1 matched. No correction, opening cue or hint. Oak recorded Solo, One bar at a time and Reference keys. |
| *Turn at the corner*, take 1, D minor | The new challenge cleared the pair. I heard 2+2+3 in all four bars. I wrote the opening jump in the wrong direction. | I replayed the mix and tried both higher and lower octaves. I went back to the original draft. After the first pitch correction I used Solo. I could finally hear A fall to F and D. Check 2 matched. I didn't use the reference keys until after matching. |

**Trying a starting note.** On the guitar task I played A4 on the piano and replayed it with Clean guitar. Matching the sharper attack helped. I deliberately pinned A4 first, then tried B4 and C5. The jump to G sounded wrong. I pinned A4 again and used Higher octave to try D5, then pinned D5 and returned to the lower octave. I could hear D5 fall to A4, a wider drop than B4 to A4 in the second bar. I could see the numbers I needed for `n`. The two-bar draft stayed intact. The last note of bar 1 needed a separate comparison. I had gone above the opening instead of staying below it.

| Guitar draft | What I played |
|---|---|
| First | `<[2 ~ 0 4] [4 1 0 ~]>` |
| After the pairs and bar comparisons | `<[4 ~ 1 5] [2 1 0 ~]>` |
| After one more bar comparison | `<[4 ~ 1 3] [2 1 0 ~]>` |

**What the replay taught me.** First draft then match kept the earliest played line despite those two edits before checking. In *Lopsided echo* I heard F, A, D followed by E, G, C. The whole climb started lower than I had written. Opening Compare the two lines of Strudel then confirmed F4 to E4. I originally couldn't choose a different changed bar. On a fresh build I reopened *Turn at the corner*, selected bar 4 and heard A4, F4, D5 followed by D4, F4, D4. The prompt stayed in place during playback. I could now isolate the ending.

**Using the keyboard.** Originally Use as starting note lost focus. I had to tab back through the sound controls before I could use the arrows. On retest with Vibraphone selected, Enter on Use d4 returned me to the D key. Three right arrows and Enter sounded D4 then F4. Clear starting note left me on F4.

**Writing independently after a guided transcription.** In my answer to *Turn at the corner* I kept the two short groups. The first long group turns up to G instead of falling to D. Two quick notes in bar 2 push ahead. I held back the final A until the last tick to leave a question. I played both parts with the band and saved them together with my explanation.

```js
mel: note("<[a4 ~ f4 ~ g4 ~ ~] [f4 ~ d4 ~ ~ e4 f4] [g4 ~ e4 ~ c4 ~ ~] [d4 ~ f4 ~ ~ ~ a4]>").s("vibes").gain(.58)
```

## Choosing a meter without the title

I used a separate development profile at R3.L02 next and held only the difficulty at level 6 for six fresh *Which meter?* trials. I had the five normal choices. The current question showed no answer or feedback while listening. The bass told me when to start a new bar. The quiet ticks let me count the gaps between higher notes.

I identified 5/8, 5/8, 6/8, 9/8 in threes, 7/8 and 9/8 in threes on the first listen. Oak recorded 6/6 first try. After answering trial 4 I used N to hear both nines. The drum accents made the change clear. The screen still named fingerbass and marimba and showed the first count while the second one played. Highlighting the active count would help me follow along. Uneven 9/8 didn't occur as a question in this set. I heard it only in the comparison. I had no misses to test the wrong-answer feedback.

### Comparing counts on a return visit

I revisited level 6 on the separate development profile. The first six were 6/8, 7/8, 7/8, 5/8, 5/8 and regular 9/8. I heard the first five correctly. The two 5/8 examples sounded alike. I mistook three equal groups in the last question for 7/8. I finished that set before replaying my miss. In the next set I stopped after two questions. I heard both 7/8 and uneven 9/8 correctly on the first play. In the latter I heard four higher notes over each change of bass, with more room after the last note.

I pressed N after the 6/8 and uneven 9/8 questions. I heard two threes become a two and a three. I also heard 2+2+2+3 become 3+3+3. This time the labels followed each count, named the kick, rim and hi-hat and returned to the original instruments afterwards. “Back to 1” explained why I heard a kick just before the pause as well as after it. Both comparisons were after correct answers.

## Finding a pulse in Bottlelight

I imported the unfamiliar WAV in Transcribe on the same isolated profile. I had no notes about the music and used no tempo or pitch analysis. On my first play I heard three evenly spaced higher notes between bass changes. Each main beat had a quiet tick halfway to the next. I chose 3/4 at about 84 quarter notes a minute. My evidence was the grouping of the six ticks. I could hear the bass from the very start, so I clicked just inside the left edge of the waveform and marked bar 1 there.

I simulated eight T taps at my estimated speed. Oak reported 83.1 BPM. The waveform showed an eighth bar starting, while the form and draft showed seven complete bars. Check bar 7 looped bars 6 and 7. I heard the beginning of another bass attack just before the loop restarted, and saw the bar line lagging behind the attack. It sounded as if the loop ended late.

Pause to adjust took the position where I happened to stop and proposed 86.1 BPM. I hadn't been trying to stop precisely on a beat. I adjusted the slider to 150 ms earlier than Oak's original estimate for bar 7 and accepted 84.1 BPM. Now the form and draft showed eight bars. Loop bars 1–2 sounded clean through two repeats.

I wanted one bar of clicks before the recording and a way to hear the beat against it. I couldn't find a count-in. The metronome below the code lit up, but I heard no click with Source or Hear recording. I wrote my own count and played Both.

```js
setcpm(84.1/3)

pulse: s("bd rim rim").gain(.65)
hats: s("hh*6").gain(.22)
```

With just `bd rim` against the six hats, the rim landed between the higher notes. With `bd rim rim` it landed on them. I removed my hats and listened through all eight bars. The three-beat pulse stayed with the recording. I heard one extra kick in the short tail after bar 8. I saved the pulse and my explanation as a timing study. I did not transcribe the whole melody or mark the project done.

**What would help next time**

- Put an optional count-in and a quiet click over Source next to Play and tap. Let me hear three pairs versus two threes over the same six ticks before I commit to a meter.
- Write out the groupings as in Which meter? I didn't recognise “9/8i”. Tell me whether to tap every tick or each big beat.
- In the later-bar check, distinguish stopping playback from choosing a new downbeat. Let me audition the proposed count with the recording before applying the new tempo.

### Returning to Bottlelight

I could now see Hear count over recording in the recording controls. I heard one bar of clicks alone and then the count over the first two bars. The 3/4 clicks followed the high notes. With Try a count → 6/8 the second accent fell in the gap between them. The first click landed on the bass either way. Asking me to listen for the other accents would help more than asking about the strongest click. The new meter labels show both versions of 9/8. The 6/8 instructions say which numbers to tap and how many ticks each covers.

Hear 3/4 again switched back. Stop cut the sound, and closing an uncommitted 6/8 preview and reopening restored 3/4. I added a hat line without saving. Actually applying 6/8 gave 56.1 dotted quarters/min, and applying 3/4 again gave 84.2, a tenth above my original 84.1. My hats and original tempo line survived both changes. I put the tempo back at 84.1. Pause to adjust on bar 8 started on the predicted beat even though I paused late. I could keep my tempo without a surprise suggestion.

## Following one note inside a chord

I used the two search terms below on the isolated advanced practice profile. Both led to Listen by ear beside the search results. The tutor was off. I listened with the band first.

**Inner voice.** I picked A in *Between two still notes* on first hearing. The middle piano note dropped slightly. In *Find the third* the choices supplied A or A♭. I heard the change in reverse and matched A♭ to A on check 1. Commas made all three notes sound together. In *Two shapes on F* I wrote the two chords in reverse order from a rest and matched on the first check with no help. I had just seen these notes in the rebuild, so this wasn't a test of finding a new set of pitches.

I tried bringing A down to A♭ halfway through bar 1, but that left bar 2 with nowhere to go. I waited until bar 2 for the minor sound and let A return on beat 3. F and C stayed still. I heard the sound brighten, saved both lines and my explanation in Studio and returned to Practice. Find the third was due Wednesday, Dec 16. Practise early opened a backing-only version with empty gaps. It asked me to tap the rhythm. For these sustained chords I wanted to be asked which way the middle note moved.

```js
keys: note("<[f3,a3,c4] [f3,[ab3 a3],c4]>").s("piano").gain(.6)
```

**Borrowed chord.** In *Same bass, different road* I picked B on first hearing by listening for the lower sound inside the repeated melody. The explanation connected E to E♭ and then D. With the choices in *A turn before home* I got all four missing pitches on the first check. The rebuild offered Wednesday, Dec 16 as the memory review.

*Two strings at the turn* sounded close to the rebuild. I reused those shapes and missed F by an octave in the first two bars. I compared the first bar alone with my version. The opening cue gave F3. The listening tip suggested following the changing note above or below the steady one. I used the clean guitar reference to hear F3 then D4, then F3 and D♭4. It matched on check 2. Oak correctly identified this as guided and explained that Solo included an isolated bar.

I first tried moving both guitar strings on the last beat of bar 3. In the revision I moved the lower string on beat 3 and held A a beat longer. I heard two separate strikes leading back to F and A. I saved both parts and my reason in Studio. Returning through the search and Write by ear reopened my reply. Practice still showed only the next review, *Find the third*. For both chord replies, the feedback pointed to a changed length on beat 1. I would also like it to point out where the next pitch enters.

```js
chords: note("<[f3,d4] [f3,db4] [[f3 e3],[a3@3 bb3]] [f3,a3]>").s("cleangtr").gain(.71)
```

## Growing my own music in Studio

**Last lantern.** I started from Oak’s Blank with Follow course and the tutor off. I took the opening from *Two lanterns* into 6/8 at 78 dotted quarters a minute. I played one bar, used Write two bars for the `.slow(2)` reminder, then wrote two bars myself. The notes rose, hesitated and came back down to one step above home.

```js
setcpm(78/2)
mel: n("0@3 2 4 5 ~ ~ 4 2@2 1").scale("D4:major").s("vibes").gain(.65).slow(2)
```

I knew I was looking for a way to make eight bars. I tried Sketch actions, All tools → Arrange sections and Starting point before reopening Write two bars. That revealed Grow to eight bars. Follow course had it too. Oak kept my music and selected the reply inside its quotes. I wrote `7 5 4 ~@3 2 4 5 4@2 ~` so it answered the long low note with three quick high notes and a gap. The next prompt sent me to the ending. I heard both four-bar previews and two full Play passes.

- My first ending `2 1 0 2 4 5 7@6` climbed up to a high D and rang on. With `2 4 5 4 2 1 0@3 ~@3` the last note came down to the opening low D and left an empty beat.
- Follow course added the chart and Final listen. Entering 8 in Bar offered a comparison of bars 7–8 against v4. I heard both versions and preferred 2 for the way the light seemed to go out. Oak revealed it was my revision and kept my choice and reason across reload. I recognised my own endings by sound. The labels were hidden until I chose.
- On the next build my solo sketch suggested trying a longer note or rest and comparing the endings in Final listen. That made more sense than leaving my only player out of the reply.

**Hopping stones.** I chose All tools in the new sketch dialog for 7/8 (2+2+3) then switched to Follow course. It kept the meter. I started from a tempo line and wrote these two parts. At 1280 × 800 the new Turn two bars into eight label was easy to spot, and after expanding all eight bars each part still fit on one line. The bass sounded three times per bar, underneath the quick high notes.

```js
setcpm(192/7)
stones: n("0 ~ 2 ~ 4 5 7 6 5 4 ~ 2@2 1").scale("D4:minor").s("piano").gain(.65).slow(2)
bass: note("d2@2 a2@2 d3@2 ~").s("piano").gain(.4)
```

I wrote a descending reply, then an ending that left the bass moving after the melody stopped. I could read the three names and the four pairs in `arrange`. I copied the opening as `stonesReturn`, rewrote its second bar, and replaced the third `[2, stonesCall]` with `[2, stonesReturn]` myself. I left the bass repeating its original part. Both versions played in full and saved.

```js
const stonesReply = n("7@2 5 4 2 ~ 0 2 4 5@2 4@2 ~").scale("D4:minor").s("piano").gain(.65).slow(2)
const stonesReturn = n("0 ~ 2 ~ 4 5 7 9@2 7 ~ 5 4 2").scale("D4:minor").s("piano").gain(.65).slow(2)
const stonesEnding = n("2 1 0 ~ 4 2 1 0@4 ~@3").scale("D4:minor").s("piano").gain(.65).slow(2)
stones: arrange([2, stonesCall], [2, stonesReply], [2, stonesReturn], [2, stonesEnding])
```

Final listen now said Blind comparison by bar and explained what to enter. Bar 6 gave bars 5–7 against v3. On the first play I switched near the end and heard just a sliver of the other passage before the choice became available. I replayed both in full and preferred 1, the changed return. I heard the same rhythm at first, then a higher note hanging for two ticks as if hesitating before another jump. A progress indicator or a replay-from-start option would help when switching.

The handwritten return initially removed Shape eight bars. After the fix I reopened v4, selected Return and heard the high variation followed by the ending with the original bass. The prompt suggested renaming `stonesReturn` to `stonesCall2` to keep the parts together. They already sounded together, so I wanted to know what renaming would do.

I opened v3 and tried Vary 5–6 separately. It selected all notes inside the quotes. Right arrow then Backspace let me replace just the last 1 with 7. The high bell was clear in Hear return and ending. The new `stonesCall2` came above `stonesCall` in the editor. I'd find it easier to follow the order if it appeared after `stonesReply`.

## A cold eight-bar transcription

I opened *Rowan Steps* in a separate empty profile seeded to ladder level 5. The prompt supplied E minor, 88 BPM and 2/4, two footsteps per bar and a cue about the offbeat and silence. The profile had no previous attempt at this study. I played Source once, no loop, at normal speed. The first rising figure came back halfway through. I heard a later start in bars 3 and 7 and a gap in bars 4 and 8. I tried all eight bars directly in the blank editor, without Add empty bars, opening a score, showing a phrase or asking a tutor.

```js
melody: n("<[0@2 2 4] [3 2 0@2] [~ -1 0 1] [2 ~] [0@2 2 4] [5 4 3@2] [~ 2 1 -1] [0 ~]>").scale("E4:minor").s("marimba")
```

The editor played this entire draft at the printed tempo. Check phrase 1 said the code did not run. It required a tempo line and said marimba unlocked in Genre Translation. The page also said Checked v1. I added `setcpm(88/2)` and changed the sound to piano. No pitches, durations or rests changed. The first scored checks gave 94% for bars 1–4 and 92% for bars 5–8. The study said Done.

Only after both checks did I switch to Both, then loop bars 7, 3 and 1 while alternating Source, Mine and Both. The timing sounded close. I was less certain about the last pitch of bar 7 and the top of the first bar. Listen back let me hear the context around those bars. I'd like to hear one remaining difference without reading the whole solution. The two percentages alone didn't tell me where to focus.

### Playing and changing the reply

With the piano draft I took Write a variation into Studio and made a three-step goal. The sketch kept my checked line, key, meter and length. Turning on Quiet after creating the goal left the singing instructions in place. I used listening and imagining the new phrase in place of singing. The goal steps are self-reported.

I looped the opening, kept its rhythm and wrote `[4@2 5 7] [9 7 5@2] [~ 4 2 1] [4 ~]` as bars 5–8. After hearing the whole piece I changed the last 4 to 0. I played it again and wrote the reason in Final listen. The line climbed higher on the reply, then stepped down to the opening E instead of leaping back up to B. I tapped the rhythm as `x.xx xxx. .xxx x...` with the keyboard. In the revised blind comparison I interrupted the first listen and heard the second. Oak asked me to play 1 all the way through before I could choose. I did and chose 1, the ending on E.

### Retrying the first draft

I opened a separate level 5 profile after the fix. The new instructions said any Oak instrument was welcome and that the recording set the tempo. My original one-line marimba draft passed both checks at 94% and 92%. I took it to Studio. Before editing I checked the code, heard the same notes, sound and rests over the same eight bars, and saw 88 BPM and 2/4. The marimba entry linked to Toolbox. It worked without the later lesson. I made a new descending reply `[7@2 4 2] [0 2 4@2] [~ 3 2 1] [0 ~]` and saved it by playing the piece. Listen to the source reopened my original transcription untouched.

### Hearing the remaining differences

The new Hear the first difference link had appeared after each check. It was gone when I returned, so I selected Let me listen before showing corrections and rechecked the same draft. I never opened Show corrections or either score.

- The link named bar 3 and looped the original sound. Compare on one sound played source then draft on the same plain tone. After two pairs I could hear that the source started lower. Changing the first sounding `-1` to `-3` took phrase 1 from 94% to 100%.
- Two pairs on bar 6 made its first note sound higher. I changed `5` to `6`. Phrase 2 went from 92% to 98%.
- Bar 8 was one held note. The looped sound alone rang out enough to fool me, but the paired tones made it clear the source lasted longer than my `[0 ~]`. I tried `[0]` and stayed at 98%. On two more pairs mine now lasted longer. `[0@3 ~]` left a short gap and reached 100%.

Locating one bar and matching the sound helped much more than alternating the original recording with my piano. The prompt about comparing the first note with the last made little sense for a single sustained note. In that case I'd want to count the ticks until the sound stops. At 1366 × 840 I sometimes had to scroll to the second comparison button after starting the source loop.

On the next build I reopened my original goal with Quiet on. Goals, the active Studio step, the source card and Start another variation now suggested tracing the phrase, imagining a reply or tapping its rhythm. Turning Quiet off restored the singing prompts and switching on again restored the quiet instructions. The Listen back question about hearing the first difference worked either way. The earlier saved version note and the option naming that version in Final listen retained “sing your own reply first”.

## Three parts from a blank editor

*Matchbox* was new to me. A separate level 6 profile supplied D minor, 96 BPM, 4/4, one chord per bar, 12 bars, a bass note at each downbeat and a higher return of the marimba idea. The tutor was off. I listened to the same full mix twice in three ten-second sections. Before a single check I saved independent guesses for all three lines in my test folder. Later melody checks used those original guesses for the untried bars, even as I edited the preceding lines.

- **Bass** scored 100% first time. I heard D go up, return, go up again, then two low steps near the end. I wrote `<d2 g2 d2 d2 g2 g2 d2 d2 bb1 a1 d2 a1>` as one long note per bar.
- **Changes** scored 0% twice. I tried triads as groups of notes and as symbols `<Dm Gm Dm Dm Gm Gm Dm Dm Bb A Dm A>`. All twelve boxes turned red. Without melody I could hear two gentle strikes above a bass note. The prompt about sevenths helped me try `chord("<Dm7 Gm7 Dm7 Dm7 Gm7 Gm7 Dm7 Dm7 Bb7 A7 Dm7 A7>").voicing()`. My block chords sounded fuller and passed at 100%. The check credited my harmony even though the source played the chords on separate beats.
- **Melody** was much harder. My first three checks were 44%, 39% and 48%. The same-tone comparisons helped me hear that I was starting too low. I didn't use Show line or the original score.

| Four-bar line | Checks through first pass | What helped |
| --- | --- | --- |
| 1 | 44 → 78 → 86 | Compared bars 1 and 2. Moved the first figure up to A, C, A, F, then lowered the next little run. |
| 2 | 39 → 75 → 71 → 72 → 85 | Hearing the late pickup before bar 5 helped me move the tune up again. I mistook the first sound in the bar 6 pair for a leftover sound. I used Show corrections once to locate three missing notes in bars 6–8, including downbeat notes I had missed against the bass. |
| 3 | 48 → 84 → 84 → 88 | I heard bars 8–9 together. At bar 9 G sounded lower and A higher than the source. I tried A♭ against B♭7. The example of a flat outside the scale helped with spelling. |

I worked further on two short notes at the very end. That took line 3 to 90%, then 97%. Reloading the updated app returned me straight to the last comparison without a submission. Another edit dropped me to 93%, so I restored the better draft.

### Hearing a seventh

On the first build the chart offered 7 for dominant chords but lacked m7. On the next build I heard all four pairs on C, then used the chart to change D7 to Dm7. The middle note came down while the high sound stayed put. The remaining bars, bass and melody were untouched, and the changes rechecked at 100%.

Same bass, different chord was harder than the example pairs. I missed Dm7 and A7 before requesting help. I heard the separate C♯, C, C♯ after the A7 miss. On the next bar, hearing the thirds before choosing helped me get Gm7 right. Two more full-chord trials, Dm7 and B♭7, were misses. I consistently chose A, including when guessing, so this is weak evidence of pitch discrimination. I could clearly tell the isolated pitches apart, but I couldn't reliably transfer that to the low, dense piano chords. I'd like to hear the moving note brought forward in the chord before trying a new bar unaided. “B moves that note up to B” confused the choice label with the pitch name.

### Hearing form before seeing the grid

I opened Turnstile in a fresh level 8 profile. Before reading the study details I knew only its title and its 1:13.8 run time. I listened through once in consecutive ten-second clips. I counted about 32 groups, with three bright guitar-like attacks against two bass strikes. I was unsure if those meant three or four beats. I heard a short opening, a longer rising run, a different middle, that longer run again, then the short opening returning. I wrote down 4 + 8 + 8 + 8 + 4 and ABCBA before viewing the waveform. The page gave the 4/4 meter, tempo of 104 and 32 bars. I cut before 5, 13, 21 and 29. The first map passed. I had no hint, replay or instrument isolation.

### Back to Matchbox

I tried five more full-chord draws and two shuffled retries. I missed Dm7. Bring out the third let me follow F into the darker-sounding piano chord and I got the same bar right on the retry. I missed A7. The isolated third, then the note over the chord, made C♯ and C easy to distinguish. I doubted the first thing I heard on Retry full chords, replayed it and got that one wrong. Both retries hid the result and asked for a fresh listen. Two later Dm7 draws on bars 7 and 11 were hits without aids, but I missed Gm7. This suggests recognition of a familiar sound. I still struggled to match the band's short attacks to the held piano voicing when the bass changed.

### Recap words by ear

I previewed the last step of U07.L04 and U07.L05 with the tutor off. I described each example to myself before showing the terms. In L04 I heard the piano rise twice and chose passing tone correctly. I mixed up both fresh bell-like examples. After the accompaniment was softened I missed two piano examples, heard the return clearly in Hear the high line alone and got a bell example right on one listen. All three of those draws happened to be neighbour tones.

I got suspension and appoggiatura right in L05, but four attacks versus three gave me a shortcut. After the examples changed I heard four attacks, an obvious new high sound on the third and a step down on the fourth. My first choice of appoggiatura was right. Words you met → the term → Hear example gave distinct pairs for both lessons.

I returned to Same bass when the band option arrived. On bar 3 I thought A sounded darker. Hearing the source, A and B on the band's instruments made the raised note in B much easier to recognize. A was right. I picked the brighter B on the next full piano comparison, bar 10 A7, correctly without help. I then heard that pair again with the band. Bar 7, Dm7, was B on piano alone, also right. Both harmonies were already familiar. The caption "Hear A and B in the band" could include the source so I know there will be three examples.

## Transcribe without a file

### Linen

I chose No file? Try an Oak recording → Short duet. I heard the recording twice with the tutor off and By ear closed. I counted four groups of four in 10.9 seconds. I marked the start on the left edge, chose 90 BPM, guessed C major and wrote this from memory.

```js
melody: note("<[c4 e4 g4@2] [a4 g4 f4@2] [d4@2 e4 d4] c4>").sound("piano")
bass: note("<[c2 g2 c3 ~] [f2 c3 f2 ~] [g2 d3 g2 ~] [c2 g2 c3 ~]>").sound("pizz")
```

I heard the melody running ahead of the recording towards the end. I slowed to 88 BPM and the two aligned. I saw bass notes on the roll but heard silence with both `pizz` and `guitar`. Changing to `piano` gave me sound. A later update warned me about both missing sounds. Use acgtr changed just that part and made it audible.

By ear accepted the count and key. Source then mine helped me hear a held note in place of a rest in bar 3. I changed `d4@2` to `d4 ~`. The next check located the end of bar 4. I shortened the last C by one beat. Solo showed me a bass sound on beat 4 that I had consistently missed. I filled that beat in bars 1–3, held the last note in bar 4 and used the same sound comparison to hear that the fourth bass note of bar 3 repeated G. Both parts matched across four bars. I never opened the written answers.

The waveform had four bar numbers but the form strip, roll and Studio copy counted only three even at zero offset. Explicitly choosing four bars fixed the Studio handoff. I heard the same bass under my own revised upper line. I kept bar 1 and the space in bar 3. Instead of the hanging D at the end of C–E–D, I kept C–D–C. Returning from the neighbour to C against C in the bass sounds settled after the higher section. I named v4 “High neighbour · D steps back to C over the last bass”.

### Clover

I heard twelve taps grouped in threes and chose 3/4 at 108. I saved v1 before checking. My first lead was D–A, B A F♯, E F♯ E, D–– over D A A, G D D, A E E, D A A. I got the count right. The key and opening pitches were wrong. I heard these prompts before comparing home notes. Looping the end and using the tuning note led me to choose G, five half steps up, rather than F, three up. I applied the preview and saved v2.

- Starts only confirmed the entire tune's rhythm. I heard two taps followed by three at the end of the bass. I replaced the first two attacks in my last bar with one longer sound.
- Jumps put the two tunes on the same first note. I heard a small skip where I had jumped a fifth and learned that I had put the bass an octave too high in bar 3.
- Notes and holds said my opening bass was too high and my opening melody too low. This helped me try a different first note for each. I chose F in the bass and A up to C for the high line. F major and the whole revised bass passed. The same sound comparisons helped me replace G–A–G with G–E–G and end the last F one beat sooner. Both parts matched in v3. No written answers opened.

### Red Clay

I heard sixteen quick slots with a heavy then light step every four slots. I set four bars of 2/4 at 76 and guessed A minor. My first draft had these notes.

```js
melody: note("<[a3 c4 e4@2] [a4@2 g4 e4] [d4@2 c4 d4] [a3@3 ~]>").sound("piano")
bass: note("<[a2 e3] [f2 c3] [d2 a2] [a2 e3]>").sound("acgtr")
```

I saved v1 and tried the new Hear major and Hear minor over the last bar and then the first. The opening skip already sounded minor. Hearing that half-step change made it easier to trust the mode. I was still unsure of the tonic. I moved my whole draft to D minor and saved v2 before checking. Starts only and the count passed. I tried E minor, then G minor with the help of the key feedback and Source then mine on separate parts. The clue about a raised note pulling upwards helped with F♯ in bar 3.

The two notes on beat 2 and its offbeat shared the wording “beat 2”. In bar 2 I needed to change the offbeat B♭ to C. In bar 3 I then assumed the same, tried moving the wrong note down and had to hear it back again. Both parts passed with the revision below and I heard it against the original. I never opened the written answers.

```js
melody: note("<[g4 bb4 d5@2] [eb5@2 d5 c5] [a4 ~ d4 f#4] [g4@3 ~]>").sound("piano")
bass: note("<[g2 d3] [c3 g3] [d2 a2] [g2 d3]>").sound("acgtr")
```

At 1366 × 840 the Check this part button was 1,354 pixels below the top of the editor. From that position I could see a big blank space on the left under Versions. The latest feedback, selected bar, Source then mine and a way to recheck would help alongside the editor.

### Two blind lesson previews

I played A1.L06 S6 and A2.L04 S5 once each before reading the choices. In the first I heard steady drums under a long, fuzzy chord whose brightness shifted. I chose the filter and passed. In the second I heard four opening strikes and two apparently identical drum patterns. Both ended with an open cymbal, so I chose As recorded and missed the change. On the revised recording with the competing rim pulse removed I saw Count-in, Bar 1 and Bar 2. After an incomplete capture I replayed at full speed. I could clearly follow kick, snare, kick, snare then kick, kick, snare, snare. I chose the middle two swapped and passed. Play at 75% after checking worked. I knew which swap had been in the old recording by then. That second attempt tested audibility.

### Finding my place again

I put my earlier misses back in Red Clay after updating the app. The count now named the “and” of 2. At 1366 × 840 Select in draft put my cursor on the exact `bb4` I needed to replace. The editor and Check this part were only 70 pixels apart vertically. At 1068 × 720 and 945 × 690 I could see the comparison and editor while replacing the first note of beat 2 in bar 3. At 820 × 690 I selected the last wrong note and typed the correction successfully, but the check was still over a screen away. Play source and Pause source next to Hear minor made pitch comparisons much easier to repeat.

### Half Light

I opened Full band with the tutor off, listened for 20 seconds, then replayed the two halves. I heard a chord every 2.5 seconds, a short high tick every half beat, low plucks and a higher line. I chose 96 BPM in 4/4, E minor and eight bars. This was my first version from blank before self-checks or isolation.

```js
melody: note("<[e4 g4 b4@2] [d5@3 b4] [c5 g4 [f#4 g4] e4] [a4@2 g4@2] [e4 g4 b4 [c5 b4]] [d5@3 c5] [a4@2 b4 g4] e4>").sound("marimba")
bass: note("<[e2@3 b2] [g2 d3] [a2 e3] [b2 f#3] [e2 b2] [c3 g2] [b2 f#3] [e2 b2]>").sound("acgtr")
chords: chord("<Em G Am Bm Em C B Em>").voicing().sound("piano")
hats: s("hh*8")
```

Mine sounded too busy in the top end, with the hats competing with the tune. I took those down to `.gain(.3)`. The first count and key checks passed. The first notes check found that I had written a note where the tune rested under the opening chord. Hear two beats played click then G against my E then G. Select in draft picked the E exactly and I typed `~`. On this build the editor and comparison worked side by side even at 820 × 690. At 734 × 630 Go to By ear returned me to the same part and problem after editing. I used the two-beat comparisons for bar 3, then Solo on bars 4–8. Removing my extra note in bar 5 meant all eight bars of the tune matched on Starts only by v2.

I used What matches so far? to decide what to revisit. It compared the saved take before checking with the current draft. The first 21/21 starts seemed odd until I noticed the separate two extra starts. “Starts found” might be clearer.

| Part | First version | What changed |
| --- | --- | --- |
| Melody | 10/21 exact pitches, 20/21 lengths | v2 had 20/21 pitches. I lowered the last note of bar 7 to D♯ and heard that the last E ended a beat earlier in the recording. The short comparison correctly covered beats 3 and 4 for that hold. |
| Bass | 12/15 starts, 4 extra, 9/15 pitches | Solo helped me find all the attacks and lengths. Comparing bars 3 and 4 helped me hear D and A in bar 3 and the C down to B in bar 4. |
| Chords | 8/9 starts, 6/18 pitches, 23 extra voices | I counted nine attacks and noticed the extra attack halfway through bar 4. I tried pairs of notes by hand, then listened to the lower and upper parts separately. |
| Drums | All 64 sounds and attacks matched | The check credited my first attempt. I still preferred the quieter hats over the original melody. |

The first handwritten chords matched 12/18 pitches, all starts and lengths, with no extra voices.

```js
chords: note("<[g3,b3] [b3,d4] [f#3,a3] [[e3,g3] [d#3,f#3]] [g3,b3] [e3,g3] [d#3,a3] [g3,b3]>").sound("piano")
```

I kept G3 across both chords in bar 4. With the upper voice isolated, I heard it move from E down to D instead of my E down to B. Select in draft picked the right B even inside the nested brackets. All four parts of v5 matched. I heard them with the recording and never opened the written answers.

```js
melody: note("<[~ g4 b4@2] [d5@3 b4] [a4 g4 [f#4 a4] g4] [f#4@2 e4@2] [~ g4 b4 [d5 b4]] [e5@3 d5] [b4@2 a4 d#4] [e4@3 ~]>").sound("marimba")
bass: note("<[e2@3 b2] [g2 d3] [d2@3 a2] [c3 b2] [e2@3 b2] [c3 g2] [b2@3 b2] e2>").sound("acgtr")
chords: note("<[g3,b3] [b3,d4] [f#3,d4] [[g3,e4] [g3,d4]] [g3,b3] [g3,e4] [a3,d#4] [g3,b3]>").sound("piano")
hats: s("hh*8").gain(.3)
```

I reported an empty progress panel after switching voices. In a fresh build I reopened my saved v3, expanded Write out my voicings and checked the result. The first chord became `[e3,b3,e4,g4,b4]`. The score was unchanged. One ⌘Z in the editor restored just the original chord line. Reopening v5 and checking again gave 18/18 exact chord pitches and no extra notes. The progress panel stayed open across the changes.

In Studio I wrote a reply starting B5 down to G5 from the first chord. Range helped me see the line move from D♯4–E5 to D5–E6. I kept the high point in bar 6. The first ending E5–G5–F♯5 felt unfinished. I softened the piano, bass and hats, then brought the F♯ back down to E over the bass. I heard both versions through and named v4 “Bell over glass · B to G, then F♯ comes home to E”.

```js
melody: note("<[b5@2 g5 ~] [d6 b5 [a5 b5] ~] [d6 a5 f#5@2] [g5 a5 g5 d5] [b5@2 g5 [e5 g5]] [e6 d6 c6 b5] [a5 ~ f#5 d#5] [e5 f#5 e5@2]>").sound("marimba")
```

Chord tones reported 14/16 then 15/16 strong-beat chord tones. I wanted to locate that one other sound and decide if I liked it. Focus one part picked hats after I typed the full draft. Putting my cursor on the melody first let me hear it on its own. Naming the active part in the button would make this easier to predict.

### Woodsmoke

I used Pick by title → Woodsmoke → New blank take. The high ticks sounded faster than in Half Light to me, even though the big pulse still felt the same. I heard the full 20 seconds, replayed both halves and repeated the opening. I saved this as v1 in 12/8 at 96 BPM in E minor before any help.

```js
melody: note("<[~@5 g4 e4@6] [~@2 b4 d5] [d5 b4 a4 g4] f#4 [~@5 g4 e4@3 g4@3] [~@3 a4] [b4 g4 f#4 e4] e4>").sound("marimba")
bass: note("<[e2 b2] [c3 g2] [g2 d3] [d2@3 a2] [e2 b2] [c3 a2] [b2 f#3] e2>").sound("acgtr").gain(.55)
chords: note("<[g3,b3] [g3,e4] [b3,d4] [f#3,d4] [g3,b3] [[g3,e4] [a3,c4]] [a3,d#4] [g3,b3]>").sound("piano").gain(.5)
hats: s("hh*12").gain(.22)
```

The pulse, bar length and key passed. I got 15/22 melody starts and 8/22 exact pitches, 13/15 bass starts and 10/15 pitches, all 9 chord starts and 16/18 pitches. Reusing the pairs of chord tones that I had worked out for Half Light helped. I could hear a change halfway through bar 6. The hats got 32/64 with 64 extra. Listening to Source then mine on drums made eight versus twelve ticks clear in a way that the full mix had not. I changed my count to 4/4 and the hats to `hh*8`.

I used Lower voice and Hear two beats on the chords in bars 4 and 6. Comparing the bass in bars 5–7 helped me hear a repeated B and an entrance that I had put one beat too early. Solo on the melody helped me hear the B on the opening beat and the little G pickup. Matching the two halves of bars 6 and 7 moved the B into bar 6 and left space to hold the D♯ through beat 4 of bar 7. The last two errors were notes held through a short rest. The two-beat comparison made the gap before that G clear. I got the same gap in bar 5 by listening for the repeated phrase. All eight bars of all four parts passed after these corrections. I kept written answers closed.

### Keeping a deliberate neighbour

I reopened Half Light · Variation v4 in the updated Studio. Its octave and ending prompt suited my piece. With playback stopped I opened the single outside note under Chord tones. Hear this bar let me hear B5–A5–B5 over G in bar 2. Select A5 in Strudel picked the right A. I replaced it with G5 and the indicator rose to 16/16, but I preferred the smaller step down to A and straight back to B. I undid the edit, then listened to the original melody alone. Focus melody now named the line at my cursor. The outside-note panel disappeared on reaching 16/16, taking Hear this bar with it, so I had started from the beginning to compare the replacement.

I used Try chords on the last bar and included the previous one. Em sounded darker and more final than C after bar 7. Use B replaced just the final chord with `[c3,e3,g3]`. The roll said C/E because I kept the original E bass. A reminder that the bass stays where it is would help here. I undid that change and tried G versus D on bar 2. The current saved v6 and my named v4 contain the same code. I kept the earlier harmony.

The skills I still find difficult are matching register when the instruments sound different, separating a high line's opening pitch from the home note, and hearing the difference between the size of a jump and a change of starting pitch. I can now compare one voice or two beats at a time and explain a change without seeing the written target. I haven't demonstrated a perfect first hearing of an unfamiliar full band. Repeated work in the same keys, with similar instruments and chord patterns, helps these results.

### Retest • hearing the same beat split two ways

I reopened Woodsmoke v2 and tried my earlier 12/8 count without applying it. With Hear 2 then 3 per beat, the same opening bar played twice. At 100% and 75% I heard the light clicks land on the hats in 4/4 and slip between them in 12/8. A little of the next chord came through at the cut on my first replay. Starting the fade a little earlier gave it a clean end. Try bar 2 instead repeated the next bar, keeping the pulse, the saved 4/4 grid and the Strudel draft.

On Clover's first two bars I could follow the same three big taps under both 3/4 and regular 9/8. The melody moved on the taps, so I would need a busier bar to choose confidently. Both songs were familiar retests, with written answers closed. A separate browser test also checked the alternative pass on bar 4, stopping and replaying at 75%, without losing unsaved code.

### Optional help beside a new sketch

In a fresh profile I started Three light steps in 3/4 at 90 BPM. Add three notes supplied C E G. Copy into bar 2 selected the new notes, where I wrote G D C. Hearing the repeated G made me want a gap.

I opened the tutor for this sketch. “How can I write an answering phrase?” filled the input and let me add my own question before sending. The local scripted reply explained scale degrees. I clicked degree 1 and heard a cadence and its home note. It gave me a reference for the last C, but the decision to change the rhythm was mine. This checks how a learner can use the panel. It cannot establish how a live tutor would address my question.

After reopening the updated panel I verified the accessibility text for the next message and the live reply, including “degree 1 is home”. I used Tutor settings to choose Off, returned to the unsaved second bar and played it. I preferred `~ [e4 d4] c4` to `~ d4 c4`. The pause makes room for the answer and the quick E D makes the last C feel longer. Play saved v5 with the tutor off. I checked the browser's accessibility output, without running a screen reader.

### Follow a melody • two band-first rounds, no tutor

At 820 × 760 I tried the band first. I wrote G5 F5 D5 for the vibraphone before trying reference pitches, then kept the guess. I matched the related solo G4 E4 C4 on the first attempt without a reference. Comparing both readings on piano made the larger first drop clear. Changing F5 to E5 matched. I answered in Studio with E5 [D5 B4] C5, tried a different ending and came back to the quick B resolving to C. On this first build, I had to supply the sound myself. The prompt to use vibes repaired my guess of vibraphone.

In round 2 both guesses were independent and low. The updated piano preview helped me hear that the two jumps in A5 F5 E5 fit the solo. I moved it through B5 G5 F♯5 and C♯6 A5 G♯5 to E6 C6 B5. The old reference stopped at B5. On a fresh build I could hear E6 and retained both first takes. Using Just this jump with C5, then E5, made the band's opening pitch clear. Melody then mine on piano let me hear that my first G was actually the second note. One revision from G4 E4 D4 to E5 G4 B4 matched. After matching, I tried moving the whole phrase up and down a tone to check the new direction cues. Both worked. I kept written answers closed.

I made a Studio piece from the imperfect band take before revising it. Select my reply picked the second phrase. I tried B4 F♯4 E4, then kept G4 [F♯4 D4] E4 so the opening G returned and the quick D curled back up to E. A second transfer with the corrected band take preserved the first sketch. Its title, Three beats · 2 2, was hard to distinguish from Three beats · 2. I answered the corrected phrase with B4 [G4 F♯4] E4, then left out that first B to give the call room to ring. I heard both replies and reopened the earlier sketch to verify its notes.

### From Today to a handwritten loop • empty profiles, tutor off

I began Hello, Loop in an unseeded profile, stopped the band and replaced the boxed 4 with 0. I heard C before the bass came home. Original and Yours on piano alone made the difference clear. I chose `0 2 ~ 0` for the second bar of Sketch 001. Studio kept it. There I tried the suggested high 7, compared the two piano endings and played the full band to save v2. Both 0 and 7 sounded like C, but only 7 fell into the opening G.

From Studio I chose New sketch and kept the blank tempo line. Using the numbered piano line and brackets from the lesson, I wrote my own two bars without the starter, tutor or hints.

```js
setcpm(90/4)
mel: n("<[0 2 ~ 5] [7 5 2 0]>").scale("C4:major").s("piano")
```

Play expanded the one-bar preview to two bars and saved v2. I made a mistake replacing a wrapped line. Oak pointed to the duplicated code on line 3 and kept the last working version. I fixed the line and saved `[7 5 ~ 7]` as the second bar in v3. A rest on beat three now echoed the first bar, while the jump back to low C marked the start of the loop.

On the first build Compare kept playing a nearly silent tail after the first 5.3 seconds of music. Switching at 2 seconds worked, switching at 6.6 did not. After reloading, Today played my latest sketch and its title reopened the right version. I retried the same 6.6-second switch after the fix. I heard v3’s high C, a fresh low C at the loop point and v2’s descending E to C over the next ending. Hear from start at 3.8 seconds and Stop worked. The seven “later lessons” flags on this beginner loop disappeared.

On a second empty profile I tried 7 during Hello, Loop. Play in Quiet mode skipped four setup pages, and I heard a piano C in Your first note. Back still pointed to Timing, which I had skipped. The finish screen still named Set Up & First Sing, while Today correctly offered Find the Home Note. I heard the repeated C and picked the second ending on my first try in that lesson.

### Growing Up through the gap • same beginner profile, tutor off

I used Turn two bars into eight on my handwritten v3. Oak copied the phrase into editable sections. I tried changing just the last 7 in the reply to 2, then wrote a new answer by hand. I heard the call rise to high C, a late answer walk down and the opening return. Vary 5–6 separately let me turn the return down to G without changing the opening. I played all eight bars of v4. Its last low C came right before the next low C, so I tried letting it arrive three beats earlier.

| Bars | My piano pattern in v5 | What I heard |
| --- | --- | --- |
| 1–2 | `<[0 2 ~ 5] [7 5 ~ 7]>` | The climb leaves a gap on beat three in both bars. |
| 3–4 | `<[~ 7 5 4] [2 ~ 1 2]>` | The reply waits a beat before coming down, then turns back up to E. |
| 5–6 | `<[0 2 ~ 5] [7 5 ~ 4]>` | The original gaps return. The last note now falls to G. |
| 7–8 | `<[5 4 ~ 2] [0 ~ ~ ~]>` | A, G and E lead to a low C with room to ring. |

I named v5 *Space after low C* and wrote why. In Final listen I marked bar 8 and heard both versions of bars 7–8 in full before choosing 1 for the space after the last note. That was v5. My version note, choice and reason all survived a reload. Listen without guides played the complete piece once.

At 820 × 760 I retried the edits with Select the whole pattern. It kept the quotes intact and selected all the music inside. I could see the buttons and editor together. I rewrote the reply as `<[~ 5 7 ~] [4 2 ~ 5]>` and filled the first gap of the return with G. I heard both changes in the two paired previews, with the original call and ending intact, then saved v6.

### When the code runs past the view

In another blank sketch I tried the supplied `mel: note("<c4 d4 e4 f4>").s("piano")` at Length 2. The roll showed C D. Play sounded C D E F. Grow warned me that bar 3 changed. Keep the pattern showed all four bars correctly, but the open Write two bars tip then said the notes shared one bar and suggested `.slow(2)`.

I tried Use only bars 1–2. The selected D was the last audible note. I changed it to G in the reply and heard C D, C G. Changing the written F to A in the ending made no audible difference. I eventually found the explanation by hovering over the faint underline in `arrange`. A visible reminder that each section plays only its first two bars would have helped. I wanted to keep all four bars and answer them. With whole patterns and an independent return, I wrote `<c4 d4>`, `<e4 f4>`, `<f4 e4>` and `<d4 c4>` into the four sections and heard all eight bars. The repeated F marked the turn from climbing to coming back down.

### Answer four bars • retest at 820 × 760, tutor off

I reopened the original C D E F in Four quiet steps. The new two-bar cutoff note explained exactly why the E and F would stay silent. Undo restored the short view and my original code. Redo restored the arrangement and the explanation. Keep the pattern now led straight to Answer four bars. I took the suggestion to reverse direction but went a step higher first. I heard C D E F in Hear call and G E D C in Hear reply. Undo and redo worked both on making the arrangement and on editing the answer. I saved v4 as *A step further*.

In a new blank sketch, *Landing lightly*, I wrote two parts at 120 BPM. Play found all four bars and offered Answer four bars.

```js
mel: note("<[e4 ~ g4 c5] [b4 a4 g4 ~] [d4 ~ f4 a4] [g4 ~ d4 ~]>").s("piano")
bass: note("<c3 c3 f2 g2>").s("piano")
```

I picked the tune to vary. Undo restored both original lines and 15 notes on the four-bar roll. Redo brought back 30 notes in eight bars. I answered with `<[c5 g4 ~ e4] [~ e4 g4 c5] [a4 ~ g4 f4] [e4 d4 c4 ~]>`. I heard the same opening, the new answer and the repeated bass in the previews and in the full v3.

I still wanted another bar after the last C over low G. Part to vary had disappeared. I worked out that `bassReply = bassCall` repeated the bass and replaced the right side by hand with `note("<c3 c3 f2 c3>").s("piano")`. The two Cs now settled together. I saved *Both come home* as v4. The Reply button still selected only the tune. A way to vary the bass separately would make a second edit easier for someone new to `const`.

### Returning to Landing lightly • part selector retest

I reopened v4 at 820 × 760. Part to vary → bass → Reply selected the last C in the bass answer. Switching parts left every note alone. I lowered C3 to C2, undid and redid the change, then heard the lower octave. Back in v3, Vary bass separately copied the linked bass and selected its last G. I wrote `[g2 c3]`. Two undos removed the edit then restored the link. Two redos brought them back. I heard the original call and the new bass landing on C with the tune in bar 8. Play saved v5.

### Sing It Back into Follow a melody • Quiet, tutor off

I tried steps 4–5 of U02.L07 in preview. I heard a rising pair and a three-note descent on the first listens. The quiet self-check recorded my judgment. The next step actually tested it. Given E4, I wrote D4 C4 from memory in the piano bar. After one listen to B · target I chose D4 B3 for the synth. I hesitated between B and C. My first check passed without hints. At 820 × 760 the target player began below the fold. Edit outlined code kept selecting my completed first pair, so I selected the second gap with the mouse.

Follow a melody round 1 repeated an earlier tune. I matched both parts from memory and counted it as review. My two later rounds began without references. I played and kept each line before checking. I left Show the three notes closed.

| Round | First takes, band then solo | What helped on revision |
| --- | --- | --- |
| 2 | E5 G4 B4 and E6 C6 B5. I relied on an earlier example and started too high twice. | The solo went through B5 B5 G5 and G5 G5 E5. Tuning G5 and hearing the piano comparisons helped me find G5 F♯5 E5. After tuning G4, the band matched on my next try with G4 F♯4 G4. |
| 3 | Guitar A4 C5 A4 and piano E5 G5 B5. The shapes were right. I started too high on guitar and too low on piano. | I heard F5 twice, waited a beat, then heard the solo. I tried F4 before the guitar. Both matched on my first revision with F5 G5 A5 and F4 G4 F4. |

Two reference notes and a pause made the opening pitch easier to recognise across instruments. Just this jump switched off when the missed pair changed after a revision. I expected the next pair and heard the whole phrase.

### Keyboard and tuning retest • same profile

I retried the known U02.L07 exercise by keyboard. Enter on Edit gap 1 and Space on Edit gap 2 selected exactly the intended notes. Shift+Tab from the code reached B · target above the editor. I deliberately repeated the first bar. Check gave me 5/6 and located the mismatch in bar 2, beat 3. Correct feedback now distinguishes the rests, call and answer. One retry advanced to step 6 before I could read the result. Two fresh correct checks stayed on step 5.

In round 4 I turned on a reference before each first listen. I could hear both openings were lower than my references. After A5, I wrote E5 C5 B4 for the vibraphone in the band, **0/3**. After E4, I wrote C4 B3 C4 for solo piano, **2/3**. I kept both first drafts before checking. Just this jump helped me hear that the piano went up to D4. For the band, I corrected one note at a time. Just this jump stayed checked through C5 C5 B4 and C5 D5 B4. I heard the reference and opening, then the first pair, then the last pair. C5 D5 E5 matched. I left the written answer closed. A nearby reference and the same instrument made comparing much easier.

### Finding the first note and checking Progress • Quiet, tutor off

Round 5, band first. Find the first note let me hear my pitch, beat one and both together. The arrow keys moved by half steps and Shift moved an octave. Neither the buttons nor the text gave away a note. I mistook a pitch that fit the backing for the tune. I also heard the vibraphone an octave too high. The original prompt asked me to hum in Quiet mode.

| First try | Exact pitches | Directions | What matched after listening help |
| --- | --- | --- | --- |
| 5 · piano with band, D5 E5 C♯5 | 0/3 | 1/2 | A5 F♯5 D5 |
| 5 · vibraphone alone, B5 A5 G5 | 0/3 | 2/2 | A4 F♯4 E4 |
| 6 · piano with band, C4 D4 E4 | 2/3 | 2/2 | C4 D4 F4 |
| 6 · vibraphone alone, E5 D5 E5 | 1/3 | 1/2 | C5 D5 E♭5 |

In round 5, comparing both lines an octave lower on piano and isolating the first jump helped me find A. In round 6 I heard each phrase once without references before keeping my guesses. I used the piano comparison, lowered the solo an octave, and matched both in two revisions each. All written solutions stayed closed.

Progress matched my six pairs. I had 9/12 directions and 3/12 jumps in each setting, with 7/18 pitches alone and 5/18 in the band. Reference trials gave 2/12, other trials 10/24. Six of those ten came from a familiar pair, so this comparison cannot tell me whether a reference helps. My ten revised lines went from 6/30 to 30/30. I nearly missed the card below Goals. I wanted to tell listening help apart from having seen the notes.

### Learning the size of a jump • Quiet, tutor off, 820 × 760

I reopened Follow a melody and reached My melody progress by keyboard. The table still matched all six pairs and the details correctly said I had used listening tools on ten lines and kept the written notes hidden. Replaying round 5, I could now choose Piano alone, then lower both notes an octave in Find the first note. I moved up from F5 until I heard one pitch at A5. The octave reminder was clear, my draft stayed intact and the Quiet prompt asked me to imagine the note.

In Free practice, “jump” initially found only an octave example. “Interval” led to Unit 4. In Call across the water I picked the wider leap in A. The explanation taught me that C to G spans seven half steps, a fifth, and C to F spans five, a fourth. In Echo on the vibes I heard the same top D over G then A. I matched both gaps on the first check. The suggested variation moved the second D to E. That gave me the pitches for Jump and turn, so I count this as supported. My draft `<[g4 d5 ~ b4] [a4 e5 ~ c5]>` had the right notes but the wrong gaps. The beat 3 correction helped me move the rests to beat 2.

On the next build “jump” led straight to Unit 4 and Warm up with two notes. The first build’s silent playback error was gone. C4 to C5 across two sounds matched at once. I mistook the bright vibraphone in Larger jumps for a rise to G4. Both on piano made the fall clear. G3 was too low. I stepped up twice to A3 and learned the fall was a minor third. Move to a new starting note gave me D4. I counted down C♯4, C4, B3 and played my pair. I matched before hearing the answer. A small optional keyboard would help with counting half steps.

| Follow a melody | First takes without references | Notes in the right place | Direction | Exact jumps |
| --- | --- | --- | --- | --- |
| 7 · before the warm-up worked | D5 A4 B4 in the band, D6 A5 G5 solo | 1/6 | 4/4 | 0/4 |
| 8 · after the warm-up | D5 F5 E5 in the band, B5 D6 B5 solo | 1/6 | 4/4 | 1/4 |

I recognised round 7 from an older profile only after comparing on piano. In round 8 the falling minor third in the solo matched the distance I had practised. I still missed the opening pitches. Hearing C6 an octave lower and comparing on piano helped me recognise the fourth up to F, then the third back to D. I matched C6 F6 D6 alone and C5 F5 C5 in the band on my first revision of each. I kept written solutions closed.

### Tuning before a fresh pair • Quiet, tutor off, 820 × 760

In the warm-up I mistook the rise from E4 to the guitar for a short step. Count on the piano let me try F♯4 and G4. Three half steps was too narrow on my first check. I listened to Both on piano, moved four keys right from G4 and pressed Enter on B4. The displayed seven half steps and the sound agreed. I matched the fifth on the second check.

On round 9 I chose A3 as home, then compared the opening vibes in the band with pitches an octave apart and moved past the closest one in both directions. F5 sounded high and D♯5 low. I settled on E5 and kept E5 G5 C5. For the solo I tried E4 as my reference and kept E4 C4 E4. I found both starts without seeing any answers. The solo matched at once. In the band I had 1/3 pitches, 0/2 directions and 0/2 exact jumps. Melody then mine on piano let me hear the falling fifth and its return. E5 A4 E5 matched on the first revision. Start both on C4 did not appear because both starts already matched. For a beginner I would demonstrate how to listen for one pitch between a too-high and a too-low example. A note that blends nicely with the bass can still be wrong.

In Studio I kept the original 3/4 call and band and used Select my reply to write `e5 [d5 c5] a4`. Loop bar 2 repeated just my answer. Hear call and Hear reply still played the intended bars. I turned the loop off, tried `~ [d5 c5] [b4 a4]` and then chose `~ [d5 c5] a4`. The gap brings out the bass under the ringing high E. With four quick notes I rushed the landing. Removing B lets A arrive on beat three with the bass. Play saved v4 and Save and explain my choice made v5, *Room to land*. After reload the call, reply and my reason were intact. “Band None” was puzzling over audible accompaniment. With bar 2 looping the banner still promised Play would give me both bars.

### Room to land and A1 • Quiet, tutor off, 820 × 760

I reopened *Room to land*. “Extra band” and “The backing is in your Strudel code” made sense together. Play repeated only bar 2 as advertised. Hear both played the whole call and reply once and kept my loop.

I picked the buzzier take A in Open the filter. Its explanation taught me `.lpf(2100)` and `.lpf(320)`. I tried one value per beat inside quotes. Searching “filter” later listed .lpf fifth among similar tool names. Toolbox played a dark bass and showed a single cutoff. A short example of alternating cutoffs would help someone who starts directly in Write by ear.

| Cut through the bass from blank | First draft in the full mix | Changes and first match |
| --- | --- | --- |
| Take 2 | E3 A2 C3 A2 with 2100 320 2100 320 | Sawtooth keys, a solo bar comparison and slower replay led to C4 E4 D4 A3 before checking. Oak asked for a brighter first note. I raised both bright beats to 3100. Compare this jump helped me lower the last pitch to G3. |
| Take 3 on the new build | A3 C4 E4 C4 with 320 2100 2100 320 | First check flagged the low opening pitch. Comparing first notes and hearing the synth alone gave me E4 C4 G4 C4 with 320 320 2100 320. I recognised A3 in the comparison of the last jump and matched E4 C4 G4 A3. |

Both matches were guided. I kept written solutions closed. On take 2, Try this variation recognised my brighter C4 and G3. I kept that reply and wrote another using `c4 e4 [d4 c4] a3` and `.lpf("320 3100 [1400 720] 320")`. Play both picked out my darker first beat. I wanted the E to buzz over the snare and the fast D and C to fade toward A, leaving room for the bass. Switching between replies preserved each prompt and explanation. Studio played my chosen reply with the band and kept my reason.

The older test profile initially failed to save the review. After migration 28, Try again worked in the same tab. On reload both replies remained and the review read Wed, Dec 16. In take 3, brightening C4 and A3 gave “First change” at beat 2 as expected. I could now hear the bass under Original bar and Reply bar, then hear just the synth in Solo. I had to scroll after Play both to notice that feedback below the editor.
