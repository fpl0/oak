# Learning to write and transcribe in Oak

15 December 2026 · Simulated student walkthrough

The question for this trial was whether I could take what I heard, write it as Strudel, change it deliberately and use the result in a song.

I used an isolated local copy of Oak in Chromium with temporary progress. I jumped between units, read the learner prompts and used the on-screen controls. When working by ear, I listened to recordings from the browser's audio output. I used the musical clues and feedback available to a learner. I did not extract pitches from the signal or look up answers while solving an exercise. I scheduled key presses using the displayed tempo or my estimate from listening. For singing I used the microphone-free options.

I am an AI with prior musical knowledge. I simulated a new learner's choices using the material on screen. This exercise cannot measure a beginner's sense of pulse, vocal accuracy, long-term retention or comfort. The reported scores are for my attempts. Earlier progress in each trial came from test data.

## What I tried

### First beat · U01.L01

I completed all eight steps. I tapped eight pulses, compared tempos, changed the number of hits in a bar and deliberately entered 60 where the exercise wanted 120. The feedback let me find and fix the tempo with **Try again**. After spelling out four kicks I made **Half a step**, passed four checks, saved it into *Count me in* and reopened it in Studio.

```js
setcpm(101/4)

drums: s("bd cp bd rim*2")
hats: s("hh*8")
```

I could hear the little double hit at the end of the bar in Studio. The song and the pattern needed clearer names for their lengths. I had written a one-bar pattern that could repeat for four bars. The original task, checklist and surrounding text described different lengths.

### A short melody · U03.L10, step 2

I heard three notes stepping down and entered **3, 2, 1** (mi, re, do). Oak accepted the first attempt. I sampled this exercise alone.

### A bass part with room for the kick · U08.L06

I completed six steps. Listening to the two examples let me identify the shorter bass and then count two shared attacks. I moved my bass away from the kick, tested a short release and saved **Together apart** into *Ground floor*. Both required and optional criteria passed.

```js
setcpm(96/4)

kick: s("bd ~ ~ bd bd ~ ~ ~")
snare: s("~ sd ~ sd")
bass: n("<0 4 5 3>").struct("~ x ~ ~ ~ x x ~").scale("C2:major").s("ebass").lpf(600).clip(.7)
```

In the original run, the step asking me to add `.clip()` sent my cursor to the start of the file when I chose **Edit outlined code**. Moving to the end of the bass line and trying a value, `.clip(.45)`, got me through the exercise. I chose a slightly longer note for the song.

### A melody with a pickup · U10.L09

I completed five steps. The first time I wrote the melody I matched five of eight notes. I could hear the difference between the single note leading into the beat and the full bar of four. Originally, selecting **1** to fix the first full bar replayed the pickup. Comparing the next loop and my draft raised my result to seven of eight. Oak let me continue. I chose to fix the remaining note, played my revision back against the source, then matched pitch, rhythm and contour.

I took the listening option for singing and entered the second phrase from the staff. I joined the phrases in **After the last word**. A quiet Rhodes line answers the melody in the space near the end. The five-bar ballad passed all four checks and I played it in Studio.

```js
vox: n("<~ ~ [~ ~ ~ 2] ~ [~ 4 2 0]>").scale("A4:harmonic:minor").s("rhodes").gain(.55)
```

### Moving the same idea between keys · U16.L01

I completed seven steps. First I listened for the note that fell in the second ending. I predicted how F became F minor in C major, found the corresponding change in G and entered the Roman numerals in D. **Not sure yet** let me acknowledge uncertainty during the singing step and continue.

For **Window in November** I wrote an eight-bar verse with syncopated piano chords, bass and a guitar line. I tried the borrowed F minor twice. The second time, the guitar moves from A to A♭ while retaining the high C. All three checks passed. I heard the verse with the band's drums and saved it into both verses of *Borrowed light*.

```js
setcpm(88/4)

const changes = "<C Am F Fm C F Fm C>"

chords: chord(changes).voicing().struct("x ~ ~ x ~ x ~ ~").s("piano").gain(.65)
bass: chord(changes).rootNotes(2).s("ebass").gain(.7)
mel: n("<[2 ~ 4 2] [0@2 ~ 2] [3 5@3] [5b@2 3 5b] [4@2 2 4] [5 7 ~ 5] [5b ~ 7 5b] [4@3 ~]>").scale("C4:major").s("cleangtr").delay(.16)
```

In Studio I tried **Erase and listen**. **Start** muted the first part but the transport stayed stopped. I scrolled back to **Play** to hear the comparison. I missed the chords and guitar, but the bass felt less essential. Choosing **Shorter notes** added `.legato(0.5)` to the bass. I played it, reloaded and found the edited sketch saved as version 2.

### A fresh drum loop · Transcribe

I got all three warm-ups on the first attempt. I heard the second kick on the “and” of 3, then on beat 3, then on the “and” of 2. I used **Slow drums** on the third loop.

I started a new four-bar Level 1 item at 91 BPM, played the whole recording, looped each bar at half speed and wrote the kick, snare and hi-hat parts. I heard a change in the last bar and tried a short snare roll. My first take scored **95%**.

```js
setcpm(91/4)

kick: s("<[bd ~ ~ bd bd ~ ~ ~] [bd ~ ~ bd bd ~ ~ ~] [bd ~ ~ bd bd ~ ~ ~] [bd ~ ~ bd bd [bd bd] ~ ~]>")
snare: s("<[~ sd ~ sd] [~ sd ~ sd] [~ sd ~ sd] [~ sd ~ sd*4]>")
hats: s("[hh hh ~ hh]*4")
```

After the pass, Oak showed that the source contained 89 drum hits. That gave me a clue about the hats I had left out. Changing the last line to `hats: s("hh*16")` earned **100% in practice**. The first score is the evidence from unaided listening. I used the disclosed hit count for the revision.

The sound description led me to expect a slightly detuned singer. I heard drums, and the post-pass summary reported zero pitched notes. A description of the percussion and the recording quality would have helped me listen for the right things.

## When I wanted a tutor

These are observations from the first tutor walkthrough. I used Oak's scripted test tutor with synthetic work only. I could check the choices offered, draft and send behavior, displayed sharing controls and effect on hint counts. No model received a request, so the quality of a live tutor's explanations remains untested.

| Moment | What happened | Help that would fit |
|---|---|---|
| I tried C7 in the wrong place while practising the change to minor in U16.L01 | The prompt about bar 3 was specific. Pressing **Nudge from Claude** twice opened two hints, even though its label stayed the same. **Explain my mistake** raised the tutor count to 3 while the lesson still showed 2. | Show the next hint number before I choose it. Let me ask a question without spending a hint. Before naming the chord, ask me to compare the middle note of bars 2 and 3. |
| I had seven of eight notes in U10.L09 | Earlier feedback pointed to bar 1, but the suggestions after a partial pass asked why it worked or what to try next. | Offer to help me hear the remaining difference in bar 1. Suggest one listening action, such as singing the contour over my draft, before revealing any pitches. Keep **Continue** available. |
| My verse met every check | **Ask Claude** immediately sent “I'm stuck on this step.” I wanted a second opinion on my music. | Open an editable question. For example, “How could I vary the second phrase while keeping the same character?” Let me check what will be shared before I send it. |
| I reopened the verse in Studio | Opening the panel let me remove my code and type my own question. One suggestion offered a bass line even though I already had one. | Ask what I would miss if I muted a part. Link to the existing comparison or **Erase and listen**. Leave each edit to me. |
| I had transcribed a drum loop | The review identified the version and explained that comments would leave my grade alone. One suggested question asked whether a chord fit the bass. | Suggest a comparison of the last bar with the first three. Ask which drum changes and where the fill begins. |

The sharing controls matter during revision. In U10.L09 I excluded **Your code**, edited my first attempt and checked it. The control changed to **Your code by ear** and showed my draft as included again. I reproduced this twice. The learner's choice should survive edits, grading and retries. The sketch panel already remembered my exclusion when closed and reopened.

## What I verified after changes

I repeated the following checks after the corresponding fixes. The tutor findings above describe the initial trial.

- **Bass edit** now places the cursor at the end of the line. The first keystroke lands in the intended place.
- **Dictation** separates the pickup from bar 1. Both the failed take and the seven-of-eight pass offer a replay of the first full bar. The pass tells me I can polish it and leaves **Continue** enabled.
- **Sketch length and tempo** now followed my new saves. Initially both sketches reopened with four bars. After restarting the test servers and saving again, the U16 verse showed eight bars at 88 BPM in Studio. The U10 ballad showed five bars at 76 BPM in A harmonic minor. The roll ran from pickup bar 0 through bar 4. At 14.5 seconds the playhead was on the final A in bar 4.

The first two checks are covered by [the student browser tests](../app/src/lesson/e2e/student.pw.ts). Both passed in Chromium. I checked the Studio saves manually in the browser.

## Writing a phrase by ear in the Listening room

I tried the new **Write by ear** activity in a separate test profile. I opened it from **Practice**, chose my own unit and listened to the browser's audio. I used the editor, replay and checks on screen. I kept the source code hidden and did not ask for a solution.

### One step into D · Unit 10, take 1

I heard two bars of guitar with a band, then played the guitar alone at three-quarter speed. The task gave me the first note, D5. I heard a gap on beat 2 in each bar and a different note just before the return to D. My first take matched the rhythm but missed two pitches. The check pointed to beat 3 in bar 1 and told me my note was lower. Comparing the recordings again helped me correct that note and the one after it. Oak accepted my second take and labelled it guided.

I tried both endings with C natural, then both with C sharp. The raised C felt closer to D. For my reply I kept that note, filled the first gap with two short notes, jumped higher and brought the tune back to D at the end. I listened to the four bars in sequence.

```js
setcpm(84/4)

gtr: arrange(
  [2, note("<[d5 ~ f5 c5] [a4 ~ e5 cs5]>").s("acgtr").gain(.75).room(.15)],
  [2, note("<[d5 [e5 f5] a5 cs5] [a4 ~ [e5 cs5] d5]>").s("acgtr").gain(.69).room(.18)]
)
```

**Save both in Studio** put the two lines in order with the accompaniment. I heard both in *One step into D · My answer*, with the expected D minor key, 84 BPM and four bars. I chose the optional three-step goal, listened to the transition and marked the first step done. After reloading, both lines and my place in the goal were intact.

Two details made the exercise harder to interpret. **My reply** stopped before returning to D, so I had to supply that last D myself to compare the pull of C and C♯. A direct invitation to sing the starting D after the last note would help. In Studio, the roll displayed 55 notes but called each two-bar section **Rest**. The first phrase and reply were both audible.

### Two at the piano · Unit 5, take 1

I wanted to know whether I could recognise a chord change without a hint. I heard one pair of notes per bar. The lower note stayed on D. With the piano soloed I played three drafts against the source. G was too high for the second upper note. A made the gap wider still. When I tried F♯ the change sounded right. I submitted that version and Oak accepted it on the **first check**.

The reply asked me to add the missing note to each triad. Both needed A. I put it under the D and brought out the moving note on its own at the end of each bar.

```js
setcpm(80/4)

chords: arrange(
  [2, note("<[d4,f4] [d4,fs4]>").s("piano").gain(.55).room(.16)],
  [2, note("<[[a3,d4,f4] ~ [d4,f4] f4] [[a3,d4,fs4] ~ [d4,fs4] fs4]>").s("piano").gain(.55).room(.16)]
)
```

I brought the band back, listened to both lines, saved without the optional goal and played *Two at the piano · My answer* in Studio. The four bars at 80 BPM sounded the same as in the Listening room. The roll named both sections **Rest** again, even though it showed 50 notes and the chord labels correctly moved from D minor to D major.

I could try several ideas before asking Oak to grade one. That freedom helped me find the second note. One question in the reply prompt was confusing. It asked which added note made the change easiest to hear. The note I added was the same in both chords. A clearer question would be “Now that both chords contain A, can you still hear which note moved?”

I also revisited **Select the rest** after a fix. In the first guitar trial the button highlighted the tilde but typing did nothing, so I clicked inside the editor. After restarting the test frontend, the piano trial let me type directly over the selected tilde.

## Writing capstones from scratch

In my first two capstone trials I chose **From scratch**. I used the briefs and first-bar guides, listened to my music and revised it without opening Oak's example. Each editor began with a tempo. I used **Add an empty part** to get the first line of Strudel.

### Skips a Step · C0 Intro

I listened to four bars of pulse at 100 BPM. I wanted the kick to jump in just ahead of beat 3. The first empty part selected a rest, so typing `bd` was enough to hear my first sound. I filled in the kicks, added a snare on beats 2 and 4 and wrote eight hi-hat taps. My one-bar loop met **four of six** requirements. The missing pieces were length and a closing fill.

I sped it up to 108 BPM, softened the hats and wrote four bars. The kick now anticipates the third bar, and the snare trades hits with the rim at the end.

```js
setcpm(108/4)

kick: s("<[bd ~ ~ bd bd ~ ~ ~] [bd ~ ~ ~ bd ~ ~ bd] [bd ~ ~ bd bd ~ ~ ~] [bd ~ ~ ~ bd ~ ~ ~]>")
snare: s("<[~ sd ~ sd] [~ sd ~ sd] [~ sd ~ sd] [~ sd [sd rim] [sd sd rim sd]]>")
hats: s("hh*8").gain(.65)
```

I listened to the fill and its return to the opening beat. The check passed **six of six** on draft 5. After reloading, I found the same code, tempo and passing check. I recorded the performance, released it to the temporary local album *Night Bus* and reopened track 1. I heard the same four bars from its saved code. The track showed release version 1 and my liner note.

The pulse made it easy to start. A different sound on beat 1 would have helped me count the bars. In this trial, after I added the snare the first-bar guide still told me to add one. The feedback also referred to a single choice inside angle brackets before I had typed any. At that point I wanted to know how to turn one repeating bar into four and change just the last one.

### Answer on Three · C1 First Loop

I chose Jazz-soul, heard a pulse at 96 BPM and put a low D on beat 1. I left space on beat 2 for the piano. I wanted to hear the same opening twice, then let the answer arrive earlier the second time.

I hit three snags on the way.

- While I had just a bass note, the snare check said “right in 0 of 64 bars”. The brief asked for four bars. I needed to know which beats to fill in the bar I was writing.
- I tried commas to combine three drums inside one `s()`. Oak told me `stack` was locked. I had never typed that word. I recovered by giving the kick, snare and hats their own lines as in C0. Naming the comma and suggesting separate lines would help.
- My first playable version met **seven of eight** checks. The bass already lasted four bars, but the piano repeated one unchanged bar. Here the feedback was useful. It asked me to keep some of the first bar and change the second.

I kept D followed by F♯ on beat 2 of both bars. In the first bar the piano jumps to A on beat 4. In the second it comes down through E to D on beat 3, then leaves beat 4 empty. I softened the snare so I could hear the piano entry and tried the new low-pass filter on the bass.

```js
setcpm(96/4)

bass: note("<[d2 ~ a1 ~] [d2 ~ ~ a1] [g1 ~ d2 ~] [a1 ~ ~ d2]>").s("ebass").lpf(650)
kick: s("bd ~ bd ~")
snare: s("~ sd ~ sd").gain(.48)
hats: s("hh*8").gain(.45)
mel: note("<[~ [d4 fs4] ~ a4] [~ [d4 fs4] [e4 d4] ~]>").s("piano")
```

I heard the change in both halves of the loop. The check passed **eight of eight** on draft 6. I reloaded, recorded, released and reopened the track. The saved code played the same four bars at 96 BPM, in D major. Both capstones needed an extra press of **Play** after **Play it live** opened the saved code.

### Returning to the album

The original C0 and C1 trials used separate test profiles. I then repeated the transition with onboarding complete and the first two checkpoints already passed. Before the fix, releasing C0 directly left an open session. **Resume session** sent me through a warm-up and back to the released track with no way to continue to the Coda.

After the fix, a fresh C0 release ended the session. Today named C1 as next. I advanced Oak's test clock by one day, began C1, saved a bass note and used **Resume session** to return straight to that draft. I also reopened a profile that was stuck before the fix. **Resume session** took me to the Coda for *Skips a Step*, still version 1, without asking me to record it again.

### Room to Land · C2 Four-Chord Song

I tested the two scheduled days in one isolated profile, starting with C2 open. I went through the warm-ups, started from scratch after seeing Oak's chord example and rotated the loop to begin on Am. I wanted the jump to G in bar 7 to break the repetition before the final C. I heard all eight bars, then checked the chords. I had met all three requirements for the first day. In that build, “3 of 7” and “Try again” left me wondering if I could finish. **Finish session 1 of 2** led to the Coda and named melody as the next task.

I advanced the test clock a day and started from Today. After my warm-up, Oak played my saved draft from the top. I added a rising three-note tune, delaying the middle note until the & of beat 2. I moved it to fit each chord and reversed the direction at the end. Draft 3 met **seven of seven**. I could still hear the piano crowding the tune. I softened the piano, snare and hats and took the snare and second kick out of the last bar.

```js
setcpm(96/4)

chords: chord("<Am F C G Am F G C>").voicing().s("piano").gain(.4)
bass: note("<[a1 ~ [~ e2] ~] [f1 ~ [~ c2] ~] [c2 ~ [~ g1] ~] [g1 ~ d2 ~] [a1 ~ [~ e2] ~] [f1 ~ [~ c2] ~] [g1 ~ d2 g1] [c2 ~ ~ ~]>").s("ebass").lpf(740)
kick: s("<[bd ~ [~ bd] ~] [bd ~ [~ bd] ~] [bd ~ [~ bd] ~] [bd ~ [~ bd] ~] [bd ~ [~ bd] ~] [bd ~ [~ bd] ~] [bd ~ [~ bd] ~] [bd ~ ~ ~]>").gain(.55)
snare: s("<[~ sd ~ sd] [~ sd ~ sd] [~ sd ~ sd] [~ sd ~ sd] [~ sd ~ sd] [~ sd ~ sd] [~ sd ~ sd] ~>").gain(.26)
hats: s("~ hh ~ hh ~ hh ~ [hh hh]").gain(.21)
mel: note("<[c5 [~ d5] e5 ~] [a4 [~ b4] c5 ~] [e4 [~ f4] g4 ~] [g4 [~ a4] b4 d5] [c5 [~ d5] e5 ~] [a4 [~ b4] c5 ~] [b4 [~ c5] d5 g5] [e5 d5 c5 ~]>").s("triangle").gain(.5)
```

I listened again and checked draft 4. It passed **seven of seven**. I recorded the performance and released *Room to Land* as Side A, track 3, version 1. The Coda named X1 Folk Transcription as next. When I returned to the Coda after the Studio link changed, **Try it** opened the new Four-chord pop kit in a saved sketch. I played it straight away.

### Five Foot Two · Night Bus · CF-T Standard Transcription

I chose *Five Foot Two, Eyes of Blue* in a new profile with the Core transcription finale open. I knew the standard in general and had no score for Oak's particular arrangement. I used the recording, the given key and tempo, my drafts and Oak's feedback. I left **Reveal** and the tutor alone.

I listened to all 40 seconds, cut at bars 9, 17 and 25 and named the four sections AABA. I slowed the opening to half speed, listened for the root and fifth, wrote two bass notes per bar and compared them with **Both**. The first A passed at 91% and the other three sections at 100%. I could hear a different ending at bar 8 from bar 16. I split the first A into a separate bass pattern and changed the turnaround. The screen still showed my previous 91% with no way to check that section again.

The changes chart left the starter's empty chord lines alone. I wrote the changes in Strudel by hand, following the bass and comparing the chords at 60% and full speed. All four checks passed at 100%. Oak accepted a held chord per bar. I later changed the rhythm to short piano answers on beats 2 and 4.

The guitar covered notes of the tune, especially on beats 2 and 4. My first attempt at the opening scored 60%. I used quarter and half speed, looped individual bars and acted on the hints. After five tries I reached 91%. The same melody scored 81% in the second A and 87% in the last. I wrote separate versions of the line to keep my corrections local. The second A passed at 100% and the last at 96%. My bridge went from 52% to 64%, 81% and finally 92%. These were guided revisions. The most useful hints named a single missing attack. A hint pairing a note in bar 14 with one in bar 16 was hard to act on.

For my arrangement I imagined a bus gathering speed. Two hi-hat taps start the count. The bass comes in, the melody changes to a triangle wave, and the drums become busier with each return of the tune. I added two bars at the front and a single hit at the end. I listened through all 35 bars. The three checks passed on version 19. **Loop bar 1** then compared the recording's tune with my two hats. I needed a way to align the opening of the tune with bar 3 of my version.

I released *Five Foot Two · Night Bus* as version 1. The 45.24-second recording kept my intro, the contrasting drum pattern in the bridge and the last held note. The liner notes still described 32 bars and an ending on the dominant in bar 8. Those numbers fit the source. In my arrangement I heard that change in bar 10.

**Revisiting the same performance after changes.** I used my earlier answers and saved drafts to test the controls. I already knew the music.

- **Bass.** My earlier 91% pass now offered **Loop bar 8**. I pressed Play, switched from **Full mix** to **Bass only** and compared the two attacks with **Mine**. **Show what differs** named beats 1 and 3. I separated the first A, changed its last two notes and listened to **Both**. This time I could check the result. All four sections reached 100% in version 5. I tried raising the last two notes by one scale step. After a reload, Oak still showed my best score of 100% alongside the new 91% for version 6.
- **Changes.** I entered the chords in the chart, starting with the empty lines in version 5. **Separate bars 1–8** let me change the turnaround in the first A to G7 without changing the later endings. I played the chart and all four sections scored 100% on version 9.
- **Melody.** **Loop bar 12** selected the problem bar. I pressed Play and switched from the full band to **Melody only** to pick out the piano. Separating bars 9–16 and 25–32 gave me `melA2` and `melA3`. I could now change two endings independently. The second A went from 81% to 100% and the last A from 87% to 96%. **Check again** on version 14 confirmed 91%, 100%, 92% and 96% in order.
- **Arrangement.** I reopened version 19. **Mine** and **Both** lined up source bar 1 with my bar 3. I chose bar 1 manually, heard the two taps and used **Reset to bar 3**. I left source bar 32 looping against my bar 34 and recorded the piece. I checked the saved stereo WAV at the start, bridge and end. The intro and final hit both survived in the 45.24-second recording. The album now distinguished the 32-bar source from my 35 bars. My own sentence left little room for theory in the liner notes. With that sentence blank, the preview named the half cadence at bar 10 and the imperfect authentic cadence at bar 18.

### The Last Ferry · CF-A Core Finale

I opened a separate profile with the last Core single unlocked. I chose Jazz-soul and **From scratch**. The earlier tracks in this profile came from the test setup. I advanced Oak's test clock between the four sessions.

1. **Form and groove.** I heard the pulse at 100 BPM. **Add an empty part** gave me four rests on a kick line. I drew on earlier work with `const` and `arrange()` to set out an intro, two verse–chorus pairs, a bridge, a last chorus and an outro. I pushed the second kick onto the & of beat 3 in the verse, doubled the hats in the chorus and dropped them in the bridge. I played the full drum arrangement. Version 4 met both goals at 56 bars, or 2 minutes 14 seconds.
2. **Harmony.** My first draft used `Cmaj7`. Oak suggested `C^7`, which worked. Version 6 passed the harmony check with a secondary dominant, a borrowed chord, syncopated bass and modal colour. The card gave useful examples and told me where each device first appeared. My bridge moved from C major to E♭ major for eight bars, with two B♭7 to E♭ resolutions. The card still said “Modulation · Not yet”.
3. **Melody and bridge.** Before I wrote any melody, I checked the unchanged harmony draft. Oak said the session was ready while asking me to add a tune. I wrote a three-note hook that waits until the & of 2 to begin. In the lower bridge the snare hid some notes. I moved them half a beat later, turned the drums down and listened again. Version 8 met both goals. The hook suggestion evaluated just 16 bars. My chorus returns at bars 29 and 45.
4. **Arrange and master.** I acted on the suggestion to make one moment happen just once. Six handclaps close the final chorus. Writing the fill as 51 silent bars, a bar of claps and four silent bars broke the form checks. I followed the message about matching section lengths, then guessed how to name my variation. `fillLastChorus` failed and `fillChorus3` worked. I soloed each part and lowered the claps from .26 to .16 after hearing them with the tune. I added a little room to piano, melody and snare. The meter showed an average of −19.4 dB and a peak of −2.6 dB before the limiter. Version 13 met all four requirements.

Here is how I made the hook come back and then fall away. Each of the last three phrases leaves another player out.

```js
const melodyChorus = note("<[~ [~ e5] d5 c5] [d5 ~ bb4 ~] [a4 [~ c5] a4 g4] [e4 ~ g4 ~] [~ [~ e5] d5 c5] [fs4 [~ a4] c5 ~] [b4 a4 g4 [f4 e4]] [e4 ~ c4 ~]>")
const melodyOutro = note("<[~ [~ e5] d5 c5] [~ [~ eb5] c5 ~] [~ [~ e5] ~ ~] c5>")
```

I left the reference step unchecked. The seeded *Chromatic Colour* played a sustained test tone, and **Then your chorus 3** selected a loop but gave me silence until I pressed Play. The liner notes still claimed I had mastered against that track.

The first recording began with my last chorus. The one-off claps came round twice in 38 seconds. I stopped the recording and found the last chorus still looped from mastering. I turned the loop off and recorded again. I released *The Last Ferry* as Side A, track 12, version 1. In the saved recording I heard the quiet piano intro, the handclaps near the end and a single high C after the band dropped out.

I wrote the parts without opening Oak's example or asking the tutor. I relied on knowing how to write an arrangement, and I needed the devices card and the mastering instructions. A short example of how to vary just one occurrence of a section would have saved two attempts.

**Revisiting the single.** I reopened a copy of the draft from just before release. With the new checks, the same music earned five of six devices, including the modulation in bars 37–44. Oak recognised the returning hook. Stopping playback in the workbench also reset the welcome card. When I edited the code, that card disappeared. **Then your chorus 3** now took me straight from the reference to my own playing. I left the reference step unchecked and the liner notes made no claim about it.

I tried recording with bars 45–52 looped, hats soloed, speed at 85% and the metronome on. The new take included the whole band at 100 BPM, but the clicks made it into the saved recording. After the second fix I repeated the release with those same practice settings. I listened to the opening, bridge, last fill and ending in the 135.9-second stereo WAV. The full arrangement was intact and I heard no clicks.

## Listening without a lesson prompt

### Keeping a count

In the first scheduled rhythm warm-up I heard silence before the claps and scored **one of four**. After the audio change I could hear four clicks first. In a fresh set I deliberately entered four plain beats. Oak told me I had missed the & of 1. **Compare my hits** played my four taps, then the answer with three extra taps. I corrected the pattern on retry, then got the next three trials right by ear. The set kept my first score of **three of four**. The optional tutor question asked how to sing the missed count against the beat. I left it unsent.

In **Echo the rhythm**, I heard a bar of clicks, the call, then a bar of clicks for my reply. I waited through the first attempt so I could listen. On retry my scheduled taps matched five of six. The lower marks in the timing plot drifted to the right. I shortened the time between taps and got six of six. This checks the timing feedback. A human learner still needs to test the physical act of tapping.

### Hearing a progression and a tune

I tried one trial each in **Chord dictation** level 1 and **Melodic dictation** level 5. In D major the piano gave me the key. After hearing the four chords I used **Bass alone** to confirm 1, 4, 5, 1, selected four major chords and entered I, IV, V, I. The chord check passed.

The two-bar melody in E major was harder. I began too low and guessed the wrong octave for the final note. The two **A/B** controls let me compare one bar at a time. I used all three replays and listened to **Play mine** before checking. Oak accepted my first submission.

```js
n("<[2 3 6 [5 4]] [3 5 7@2]>").scale("E4:major").s("piano")
```

### Towpath · Transcription ladder level 5

I chose an untouched Oak study in a temporary profile with level 5 open. I listened to all eight bars, entered the first four into the repeating C starter and played **Both**. The different endings helped me hear what to write. I looped bars 5–8 and listened to my notes with the source.

Both phrases passed **100%** on the first check. I reloaded and found my code with both passes intact. At that point I wanted to take the opening to Studio and write a different ending.

### Last Tram · Transcription ladder level 6

I chose an untouched 12-bar shuffle. I listened to the bass, wrote the roots in Strudel and checked them. The playback switched to the guitar and bass. I used the chord chart, listened to what I had entered and wrote it into my code. Both stages scored **100%**.

The full mix was harder. I slowed the source and looped one bar at a time. In the build I tried, the prompt asked for scale degrees but Oak told me my flattened degrees were locked until a later lesson. I rewrote the melody with letter names and octaves in `note()`. The first two lines each passed at **89%**. I got **73%**, then **84%**, then **86%** on the last line after using the bar and beat feedback. All three stages remained complete after I reloaded.

### Blue Stair · Transcription ladder level 8

I started an untouched 32-bar jazz waltz. I listened to the full 48 seconds before placing the cuts and naming the sections. The form passed on the first check. I listened again with the bass isolated and used the on-screen feedback to correct two bars in one section. All four bass checks reached **100%**.

The chord checks passed at **87%, 100%, 100% and 100%**. In the version I tried, the chart could carry the selected cell into the next section. One attempt scored 13% because the progression started in the wrong cell. I selected each bar explicitly and corrected the chord qualities. When I returned to a section, I could edit its existing chords.

In the full mix I struggled to pick out melody notes that started with the guitar. I used half speed, listened to individual sections, compared my draft with the source and revised notes using Oak's beat and pitch hints. The four melody checks passed at **92%, 92%, 92% and 95%**. The first attempts on the three distinct sections had been 68%, 64% and 75%. These were guided revisions. I could still hear differences after passing.

The transcription reopened at version 24. **Write in Studio** copied it into *Blue Stair · Variation*, with the meter, tempo and length intact. My first edit changed the melody twice because the two statements shared a line. I restored the opening, put my new descending idea in a separate `melReturn` pattern and changed just its later entry in `arrange()`. On playback I heard the opening as before, then heard the new answer with a rest on the downbeat. Studio saved version 3. My checked transcription stayed separate.

## Choosing how much help to use

I repeated the tutor trial with scripted replies and temporary profiles. I could verify the controls and local audio. The canned replies sometimes referred to instruments I had never used. They cannot establish what a live tutor would say.

- In U03.L10 I deliberately copied a falling tune one step too high. **Ask Claude** opened a panel without sending anything. Leaving my answer out stayed selected after edits and another check. My own question used zero hints. **Explain my mistake** opened hint 1 and the local pointer opened hint 2. Both counters agreed.
- **Ear practice** let me compare short sounds without spending a hint. In *Answer a melody* I deliberately picked the repeated phrase. Oak asked me to trace the two groups of notes through the rest. I chose the other reply and heard the prediction at 75% speed. In *Straight and swung pairs* I could hear the hi-hat land later while the drum kept the beat. I predicted the third timing before I played it.
- I chose **Settings → Tutor → Tutor provider → Off**. I could still use the local loops and the ordinary lesson nudge. In a fresh U03.L10 attempt, Oak told me I had the pattern of steps right and asked me to reconsider the starting note. I corrected the line and passed. I also revisited the completed lesson at step 2, chose **Try a new one**, then entered an ascending answer one step high. In that review, “Listen to both” appeared beside each correction but **Alone** and **In context** played the target. I wanted to hear my answer next to it.

I reopened a copy of my *Towpath* transcription. The scripted review left a note I could remove. In the build I tried, the removed note was still visible until I reloaded. I enabled the optional three-step goal and chose **Write in Studio**. The suggested question about an answering phrase became an editable draft. I left it unsent.

I looped the first four bars, imagined my reply and wrote it in the second four. I kept the rhythm and made the melody descend toward home. I listened to the whole sketch and saved version 3 as *High answer, stepping back to C*. Oak showed **Goal reached**. I treated the singing and memory steps as mental rehearsal. That result records my self-assessment and says nothing about vocal accuracy.

## An unfamiliar local recording

I made a short original waltz, *River steps*, for this test. A generator chose the key, tempo and notes. I knew the meter, the broad harmonic plan, the rhythm and the eight-bar form. I kept the generated score closed until I had saved both my transcription and a new piece. I used the browser audio to judge pitches, without frequency measurements.

I imported the recording into **Transcribe**. I estimated the pulse from its duration, sent timed taps, set 106 BPM in 3/4 and checked the alignment at bar 8. I called bars 1–4 *Question* and bars 5–8 *Reply*. I looped each section and tried different starting notes in **Mine** and **Both**. This was my best guess.

```js
setcpm(106/3)

melody: note("<[a4 b4 d5] [e5@2 g4] [fs4 g4 e4] e4 [a4 b4 d5] [d5@2 b4] [a4 b4 e4] d4>").s("sine").gain(.95)
bass: note("<[d2 ~ ~] [g2 ~ ~] [e2 ~ ~] [a2 ~ ~] [d2 ~ ~] [b2 ~ ~] [a2 ~ ~] [d2 ~ ~]>").s("triangle").gain(.7)
```

I marked sections and timing **Yes**, melodic shape and phrase endings **Partly**, and bass **Not yet**. I left chords open. My note said to compare the long note at bar 8 before trusting D and to recheck the bass at bar 6. All five choices, the note, the named sections and the second loop survived a reload. The first build showed just four bars on the roll. After the change, **Match recording** showed all 26 notes in eight bars.

I could leave the transcription unfinished and start a variation. In **Write in Studio** I chose the three-step goal and looped my opening. I kept the rising A–B–D but came in half a beat late. I added piano on beats 2 and 3. After hearing all eight bars I softened the piano and rewrote bar 7 to lead down to D through two pairs of eighth notes.

```js
setcpm(106/3)

melody: note("<[[~ a4] b4 d5] [e5@2 g4] [g4 a4 [g4 fs4]] e4 [[~ a4] b4 d5] [fs5 [e5 d5] b4] [cs5 [b4 a4] [fs4 e4]] d4>").s("sine").gain(.95)
bass: note("<[d2 ~ ~] [g2 ~ ~] [e2 ~ ~] [a2 ~ ~] [d2 ~ ~] [b2 ~ ~] [a2 ~ ~] [d2 ~ ~]>").s("triangle").gain(.7)
waltz: note("<[~ fs3 a3] [~ b3 d4] [~ g3 b3] [~ cs4 e4] [~ fs3 a3] [~ d4 fs4] [~ cs4 e4] [~ a3 fs3]>").s("piano").gain(.28)
```

I named version 4 *Late by Half a Beat*. **Listen to the source** returned to transcription v1, with the note and checklist intact. I found my variation again through Studio. All eight bars reopened at 106 BPM in D major.

Then I checked the score. **I missed the key.** The recording was in A major at 106 BPM. None of my 18 written melody pitches matched exactly. Moving the draft up a fifth would match 16 of 18, including both phrase endings, and six of the eight bass notes. I had heard the opening shape well enough to make a new tune, but I still needed a way to match a single sustained pitch and try a different key. This was a useful failure. A saved version and a finished goal could easily hide it.

**Trying the pitch tools after seeing the score.** I turned off the four-bar loop so I could drag a smaller one around the last note. In **Match the recording’s key** I tried A♭4, then stepped up to A4. I chose **Use A as home** and moved **Draft pitch** up seven half steps. **Hear both** let me compare each phrase. Bar 3 still stood out. **Apply to draft** moved the melody and bass together. **Undo pitch edit** restored my earlier code. I applied the change again and saved version 2.

With the score in hand I corrected bar 3 to `[cs5 b4 a4]` and the bass at bars 2 and 3. I listened to both phrases again and saved version 3. I marked the five things I had checked, left chords open and wrote what still needed listening. **Mark as done** recorded my own judgement. **Continue in Studio** reopened *Late by Half a Beat* v4 in D. **Listen to the source** returned to v3 in A with my note, five choices and completion intact. This was guided correction. I would need another unfamiliar recording to test pitch matching independently.

## A second unfamiliar recording · In the shade

Another agent gave me an original recording with only its title. I heard the audio before opening Oak and had no information about its meter, key, form, notes or accompaniment. I used the listening and editing tools available in Oak. I kept the score closed. The earlier waltz and pitch trial gave me practice with the controls.

### From the recording to a saved draft

I heard a high note drop into a lower phrase. The same opening returned with a different answer. I guessed D minor, two four-bar phrases and 6/8. I looped the sustained final note and tried D5, D♭5, E♭5 and D5 with the tuning note. D5 blended. **Use D as home** set the tonic and I chose minor.

I marked the first attack as bar 1 and sent timed taps at my estimate of the dotted-quarter beat. Oak reported 83.1 BPM. **Check bar 8** let me count in from bar 7. I clicked the last strong attack on the waveform. Oak reported that it was 112 ms early and offered **Use 84 BPM**. The beat grid now lined up at both ends.

I named bars 1–4 *Fall and wait* and 5–8 *Fall and return*. At 75% speed I could hear the gap in the middle of bars 2 and 6. The waveform stopped accepting new drags across the named sections. I used the A and B controls to loop bars 3–4. After the fix I could drag inside a named section and isolate a single attack.

I tried hearing the bass by raising playback an octave. The higher melody still distracted me. I listened to the exposed low pulse in each gap and tried the root and fifth against the recording. The short chords sounded like they came one eighth after each low pulse.

My first version ended bar 4 on F. **Try another reading** let me keep that version and test E. With both parts playing, F sounded rough and E rang as one voice. I saved the edit as v2 and wrote down the difference. The comparison prompt asked me about a kick. I heard no drums in this recording.

I changed the fourth chord to A minor, adjusted the register of the bass and listened to both phrases at full speed. I saved this as **v3** before receiving any feedback on my attempt.

```js
setcpm(84/2)

melody: note("<[d5 a4 f4 g4@2 a4] [f4@3 ~ f4 e4] [f4@2 a4 c5@2 bb4] [a4 e4] [d5 a4 f4 g4@2 a4] [f4@3 ~ g4 a4] [bb4@2 g4 a4@2 c5] d5>").s("sine").gain(.74)
bass: note("<[d2 a2] [bb2 f2] [f2 c3] [a2 e2] [d2 a2] [bb2 f2] [g2 a2] d2>").s("sine").gain(.65)
chords: note("<[~ [f3,a3,d4] ~ ~ [f3,a3,d4] ~] [~ [f3,bb3,d4] ~ ~ [f3,bb3,d4] ~] [~ [f3,a3,c4] ~ ~ [f3,a3,c4] ~] [~ [e3,a3,c4] ~ ~ [e3,a3,c4] ~] [~ [f3,a3,d4] ~ ~ [f3,a3,d4] ~] [~ [f3,bb3,d4] ~ ~ [f3,bb3,d4] ~] [~ [g3,bb3,d4] ~ ~ [e3,a3,c4] ~] [f3,a3,d4]>").s("sine").gain(.44)
```

I marked the sections, melodic shape, timing and endings **Yes**. I marked bass and chords **Partly** and wrote down my doubts about bars 2, 4 and 6. **6 of 6** counted the judgements I had made. It said nothing about their accuracy.

After I saved v3, the agent who made the recording compared it with the score. All 87 note events matched in timing and duration. Every bass pitch matched. Two melody pitches and three chord strikes differed, allowing for different chord voicings. The test shows what I could do with a known set of controls and prior musical knowledge. It does not show how quickly a first-time musician would hear those differences.

### Writing an answer · After the Downbeat

I took v3 into Studio with the three-step goal. I looped the opening two bars and mentally rehearsed the falling D–A–F. I kept the 6/8 sway and turned the fall into an F–A–D climb that begins an eighth late. The bass anticipates the second beat. I added a kick, snare and light hats.

After playing all eight bars, I brought the melody forward, turned the kick and piano down and left the snare and hats out of bars 4 and 8. I changed the second chord in bar 7 to A major. The C♯ pulls the last high D into focus before the melody falls another octave.

```js
setcpm(84/2)

melody: note("<[~ f4 a4 d5@2 c5] [bb4@2 a4 f4@2 ~] [~ a4 c5 f5@2 e5] [c5@2 a4 e4@2 ~] [~ f4 a4 d5@2 f5] [d5 c5 a4 bb4@2 a4] [g4@2 bb4 a4@2 cs5] [d5@3 a4 f4 d4]>").s("triangle").gain(.58).room(.2)
bass: note("<[d2 ~ a2 ~ d3 ~] [bb1 ~ f2 ~ a2 ~] [f2 ~ c3 ~ a2 ~] [a1 ~ e2 ~ e2 ~] [d2 ~ a2 ~ d3 ~] [bb1 ~ f2 ~ a2 ~] [g2 ~ d3 a2 ~ e2] [d2@4 ~ ~]>").s("ebass").gain(.62)
piano: note("<[~ [f3,a3,d4] ~ ~ [f3,a3,d4] ~] [~ [f3,bb3,d4] ~ ~ [f3,bb3,d4] ~] [~ [f3,a3,c4] ~ ~ [f3,a3,c4] ~] [~ [e3,a3,c4] ~ ~ [e3,a3,c4] ~] [~ [f3,a3,d4] ~ ~ [f3,a3,d4] ~] [~ [f3,bb3,d4] ~ ~ [f3,bb3,d4] ~] [~ [g3,bb3,d4] ~ ~ [e3,a3,cs4] ~] [f3,a3,d4]>").s("piano").gain(.28)
kick: s("<[bd ~ ~ ~ ~ bd] [bd ~ ~ ~ ~ ~] [bd ~ ~ ~ ~ bd] [bd ~ ~ ~ ~ ~] [bd ~ ~ ~ ~ bd] [bd ~ ~ ~ ~ ~] [bd ~ ~ bd ~ ~] [bd ~ ~ ~ ~ ~]>").gain(.48)
snare: s("<[~ ~ ~ sd ~ ~] [~ ~ ~ sd ~ ~] [~ ~ ~ sd ~ ~] ~ [~ ~ ~ sd ~ ~] [~ ~ ~ sd ~ ~] [~ ~ ~ sd ~ ~] ~>").gain(.18)
hats: s("<[hh ~ hh hh ~ hh] [hh ~ hh hh ~ hh] [hh ~ hh hh ~ [hh hh]] ~ [hh ~ hh hh ~ hh] [hh ~ hh hh ~ hh] [hh ~ hh hh ~ [hh hh]] ~>").gain(.16)
```

I played the revised piece, stopped and mentally traced the new hook. I finished the three steps and named version 4 *Climb into the second beat*. **Listen to the source** returned to transcription v3 with both section names, the loop on bars 5–8, my note and all six judgements. **Continue in Studio** showed *After the Downbeat* v4. The memory and singing steps were self-assessments. I did not perform a human vocal test.

### A guided second listen · In the shade

I reopened a copy of the recording and v3. I knew how many differences to look for. The agent who wrote the piece asked me to follow the note pulling into the final home note, listen for it in the chords before each return and check the pickup in bar 2. I still had no score. I traced the pitches mentally and used the audio from Oak.

**Low end** made the D–A, B♭–F and G–A pulses easy to follow. I had guessed these correctly in v3. **Above the bass** brought out the little climb after the gap. I moved a two-beat loop with **Earlier** and **Later**, slowed it to 75% and returned to **Full sound** to compare each idea against the recording.

| Saved draft | What I changed | What I heard |
| --- | --- | --- |
| v4 | Bar 2 became `[f4@3 ~ d4 e4]`. | D climbs to E and then F across the bar line. My first F dropped to E. |
| v5 | I tried `[bb4@2 g4 a4@2 cs5]` in bar 7 and raised the C in the last chord of that bar. | Keeping the first beat of bar 8 in the loop let me hear the half step into D. My very short loop in the first trial had left that arrival out. |
| v6 | I changed both chord strikes in bar 4 to `[e3,a3,cs4]`. | A major led back to D minor. I added a beat on either side to hear the return, then compared both complete phrases at full speed. |

Two details initially made the short loop hard to use. It started one beat early after reopening bars 5–8, and comparisons still used the long loop. After the fixes I heard bar 5 on its first beat. **Stop and return** gave me the longer loop back. **Keep these beats** kept just the end of bar 7 and start of bar 8, including after a reload.

**Restore original** reopened v3 as an undoable edit. **Open edit** brought back v4. After I saved v6 and reloaded, **Earlier comparisons** let me hear the pickup again before showing my two versions, note and choice. My latest code stayed intact. The notes on individual comparisons belong to the browser. The project saves the versions separately.

**Guided result.** The agent who supplied the recording compared v6 with the rendered score. All 27 melody pitches, all 15 bass pitches and all 87 note starts and durations matched. The 45 chord notes matched by pitch class. I placed 29 of those notes in the original octave. This took the hint, the earlier trial and several comparisons. I would need a new recording to test what I could now do alone.

## Writing a piece with the tutor off · Bicycle Bells

I turned the tutor off in a fresh test profile with late-course progress. My idea was a bike waiting at the lights, ringing twice, picking up speed and coasting to a stop. I pinned a four-step project to Today. My steps were to make space between the kick and bass, write the two rings and an answer, come back to give it an ending, and play the result on my album.

I started in a blank Studio sketch at 112 BPM in 4/4. The kick hit beat one and the bass entered half a beat later. I made the two rings E6 and A5 on the offbeats, then answered an octave lower with a triangle sound. The F♯ against D gave the answer the colour of A Dorian. I saved the four bars as *Red light · two bells*.

I advanced the test clock a day. I heard the sketch on Today before seeing the code. I could pick out the two rings immediately. The lower answer got buried under the snare, and the loop gave me no sense of arriving anywhere. The pinned project took me back to the right version. This tested the return path. The short interval between attempts tells us little about remembering a tune overnight.

I used `arrange` to make three four-bar sections. Here is the full bell part.

```js
setcpm(112/4)
const bellA = note("<[~ e6 ~ a5 ~ ~ ~ ~] ~ [~ e6 ~ a5 ~ ~ c6 b5] ~>")
const bellB = note("<~ [~ b5 ~ g5 ~ ~ ~ ~] ~ [~ ~ ~ ~ b5 d6 ~ ~]>")
const bellEnd = note("<[~ e6 ~ a5 ~ ~ ~ ~] ~ [~ d6 ~ g5 ~ ~ b5 ~] [a5@3 ~]>")
bell: arrange([4, bellA], [4, bellB], [4, bellEnd]).s("piano").gain(.57).room(.42)
```

In the middle I packed in more hats and bass notes. I heard the bike accelerate at a steady tempo. In bar 8 I left space for two piano taps before the first tune returned. Listening to the final four bars as a loop, I disliked the abrupt cutoff of the synth. I took it out of the last bar, softened the snare, held A minor and the high A for three beats and let the piano ring into the rest. The two rings still came through in **Small speaker**. I kept this version as *Green light · ring and coast*. I liked the way the ending grew out of the same two notes that started the ride.

**Make a B-side** played the full 12 bars with a count-in even though I had been looping the ending. I heard all 12 bars again in the recorded stereo WAV without the count-in. Album playback reached the end at 27.18 seconds and my liner notes survived reopening. The separate WAV export lasted 37.51 seconds, including a much longer faint tail. I checked the final step in Goals and saw **Goal reached** and four of four on Today.

Three things made me hesitate in this build.

- A new project could link an existing sketch. To start from nothing I had to visit Studio, create the sketch and edit the project to link it. My key setting disappeared when I left the blank sketch despite seeing **Saved v1**. It stayed after my first code edit.
- After saving the B-side, the Album play button was disabled. Hovering explained that the version needed recording. I needed a pointer to find **Record this version**. It was below the entire code editor after **Play it live**, about 1,900 pixels down in a 1,280 × 800 window.
- **Open Album** took me to the right place for the fourth step. To tick it off I had to find my way back to Goals.

## Learning pitch in Quiet mode · Unit 2

I turned the tutor off and used profiles with no microphone. I started **High & Low** after the last rhythm lesson, continued into **The White Keys**, then used fresh progress to reach **Sing It Back** and the **Pitch checkpoint**. I did not rehearse the checkpoint. I already knew how to read a treble staff and recognise synth sounds, and skipped the intervening teaching on those topics.

### Two ways of seeing a piano note

I first chose “same note” for two Cs. Hearing the pair and seeing the code, piano key and horizontal bar light up together made the difference clear. The letter stayed the same and the number changed the height. I heard a climb and a fall in `c3 c4 c5 c4`. After changing the first note to C4 I heard two heights. Entering two got “Not quite”. **Restore starter** let me replay the original three heights. The question was about the original line while I was listening to my edit.

When I left a number out of `c3 ~ c c4`, Oak accepted the sound and suggested C4 for the bare C. That suggestion would have changed the answer. I practised again with `c3 ~ c3 c4`. I then heard six pairs without looking at the keys. I picked down, up, same, down, up, same. Each passed. The task asked for six pairs, but **Continue** appeared after one. I used **Try a new one** five times.

In the next lesson I heard the five-key phrase return to its starting pitch. **Show Strudel** confirmed it began and ended on C4. **Find the e** showed the four notes on the roll. Clicking E4 highlighted the right word in the code and gave me “E4 · mel · bar 1, beat 2”. The task still said there was no music to point at. **Check** stayed disabled before and after Play. **Continue** marked the step done.

I pressed the computer key E to play E4. I heard nothing until I pressed Tab to reach a piano. Then E played D♯4. Counting white keys from C and clicking the second one to its right got me E4. The next exercise asked for letters and octaves, but the target roll labelled notes by degree. Opening **Notes table** let me find the letter names.

I saved a one-bar climb and fall to test whether a rest and a second bar were optional. They were. I came back to the task and wrote *Reach and fall* and *Reach again*. The first part climbs through three Cs. The second keeps the gap before the high note and doubles the last beat. In the band I could hear the answer shift up when the chord changed.

```js
// Section A
mel: note("<[c3 c4 ~ c5] [~ c5 c4 c3] [c3 [c4 c4] ~ c5] [c4 ~ c3 ~]>").s("piano")
```

```js
// Section B
mel: note("<[c4 e4 ~ [g4 g4]] [~ e4 d4 c4] [f4 a4 ~ [c5 c5]] [~ a4 g4 f4]>").s("piano")
```

### Sing It Back

I skipped **Match one note**. Quiet mode asked me to play a note but gave me no Play button. **Try a new one** was silent. The later **Echo the call** did play both phrases. I used **Not sure yet** for the three-note descent and traced it again mentally. I wrote the last note one white key too low. Oak located the pitch error on beat 3. Comparing with the target helped me change B3 to C4. I saved *Answer with air*, `<[e4 [d4 c4] e4 ~] [~ ~ ~ ~]>`, and heard the band leave room for my reply. The lesson summary claimed I could match a note with my voice. My trial provided no evidence for that claim.

### Pitch checkpoint · first attempt

I answered nine items out of twelve and scored **60% on the counted items**. Three questions asked me to name a highlighted key. There was no keyboard, and I heard nothing from Play. I skipped those three. The timbre question played just one sound from its main Play button. I used the individual A and B buttons to compare. The paired pitches and the half-step or whole-step question were audible, and the results showed full credit for those skills.

I read two two-bar scores, wrote each in Strudel and listened at the printed tempo. I also moved a line up a whole step by rewriting the letters. The prompt offered `.transpose()` as an alternative, but the editor only let me type inside the quotes. For the last item I wrote *Up through the gate*. I listened to the piano alone, then played all four bars with the band. The second climb reaches a step higher, and the line settles on middle C.

```js
setcpm(96/4)
mel: note("<[e4 ~ [g4 a4] c5] [b4 g4 e4 ~] [e4 ~ [g4 b4] d5] [c5 g4 d4 c4]>").s("piano")
```

The results page reported half credit for treble reading. It gave me a link to practise three notes and no way to locate my error in either two-bar score. The practice page printed the three letters above the question. After handing in, I inspected my own saved responses in the test profile. The grader had rejected `fs4` in one staff answer despite playing it correctly and accepting it in the transposition. Both checks for my final sketch passed even though I had seen “not yet” for both when editing.

### Returning to Unit 2 after the changes

I repeated the early pitch exercises on a fresh profile. **The number decides** now explicitly asked about the original line. Playing left **Skip** available. I changed the first note, tried the count for the edited line, then restored the original, listened and got the count right. The note without an octave now came with an accurate explanation that a plain C plays as C3. I typed C3 and heard the same sound. Oak gave me a clear choice about trying more note pairs. The song task separated the required three heights from optional ideas.

I clicked E4 on the roll while the piano played it. I saw the note in the answer field, on the roll, in the code and on the keyboard. **Check** worked. The keyboard exercise explained Tab and computer shortcuts. I used the computer keyboard alone to choose all three pitches and passed. I could read the letter and octave directly from each note on the next roll and got the four-note line right.

In a new **Pitch checkpoint** I answered all 12 items. I could see the highlighted white and black keys, and the two synth sounds played in sequence. I added `.transpose(2)` after `note(...)` and heard the same shape higher up. The code suggestion covered **Play** until I pressed Escape. Both new treble cards were in C major, with the printed tempo already set. I played my answers at 80 and 99 BPM.

I ended the checkpoint with *Wait a beat*. I left the first beat to the band, repeated the opening gesture with a higher peak and came down to C. I heard all four bars with the backing.

```js
setcpm(96/4)
mel: note("<[~ e4 [g4 a4] g4] [f4 e4 d4 ~] [~ e4 [g4 a4] c5] [b4 g4 [e4 d4] c4]>").s("piano")
```

I scored **100% on the counted items**, and C1 opened. This was a retest. Some prompts and the timbre sounds were familiar, and the example names in the keyboard input happened to match both of the highlighted black keys. The new staff exercises did not require an accidental, so this run could not test the original spelling issue.

### Returning to Quiet mode

I repeated **Sing It Back** in another no-microphone profile. This time I heard a piano call and the space to answer. In **Match one note** I had to hold a pitch in mind across a gap, then judge the second note. A wrong answer told me how far the note moved. I replayed a descent, heard the change and recognised the next rise. With a new, lower starting pitch I mistook a whole-step rise for a repeated note. The practice didn’t claim to assess my voice.

**Echo the call** counted two self-checks separately. I could choose **Not sure yet** before playing anything, so the count alone cannot show whether I listened. I played both calls, sounded **Home**, replayed the three-note one and wrote it with a rest on beat four. It passed. I knew this tune from the first attempt.

The starter for my own call now needed a second pitch. Putting a note in the second bar produced a useful reminder to leave that bar free. Trying a high D produced a message about my saved range even though Settings showed it had never been measured. I settled on `<[d4 ~ e4 g4] [~ ~ ~ ~]>` and heard the gap above the backing. Oak saved it to section D. The summary described the lesson without claiming I had sung in tune.

I also revisited **Name three notes**. The explanation stayed folded and the field now asked for three letters separated by spaces. I chose a note one step too high at the end. Feedback pointed out the right position, but told me to count up from the bottom line even though the note was below it. I counted down through the space to the short line, corrected the last letter and passed.

## Writing a verse and a chorus · C3

I seeded progress through the Unit 9 checkpoint and took **Start session** from Today on four successive test days. I used Quiet mode, turned the tutor off and chose **Start from scratch**. The project briefly showed its starter before I chose the blank editor. I used the project brief, **Your first bar**, the names of sounds and functions marked as learned in Toolbox, the song's check results and my own ears. I did not use another person's score, open a worked example or ask for a hint. I advanced the test clock between sessions.

### Light in the Window

I wanted the chorus to feel like someone switching on a light. The verse sits low over A minor. The chorus shifts to C major, the kick gets busier and the piano leaps upward. I chose 84 BPM so the four eight-bar sections would last just over a minute and a half.

**Groove and changes.** I got four of six right in the warm-up on bass and kick. In my first song draft only a third of the bass notes landed with a kick. Oak pointed to beat three in bar one. I muted the other parts and heard a kick just ahead of the bass. Moving the fifth of the chord half a beat earlier brought the two together. I kept the little bass pickups into the next bar. I also tried taking the chords out. The session still said the groove and changes were ready. I restored the chords, brought up the Rhodes and saved the first 16 bars.

**Melodies.** Returning through Today played my own draft from the start. In the verse I left beat one empty and let the piano turn down, then up. I used the same gap to launch the higher hook in the chorus. Here are the first two bars of each.

```js
const verse = note("<[~ e4 [d4 c4] e4] [f4@2 e4 ~]>")
const chorus = note("<[~ [g4 c5] e5 [d5 c5]] [b4 g4 d5 ~]>")
mel: arrange([2, verse], [2, chorus]).s("piano").gain(.65).room(.20)
```

I could trace the quick climb G–C–E and the steps back down D–C after stopping the music. Oak recognised four differences between the sections. The piano got lost behind the drums on playback, so I raised it and softened the kick and snare. Hearing the result helped me choose the balance.

**Arrange.** I kept the original hook in the second chorus. I took its last repeat up to G5 and gave the closing bars D minor, G and C. The lead sheet showed how my passing bass notes coloured the triads. I heard just the pitched parts at the start of verse two, then the kick and snare joined a bar later, then the hats. The draft named `VerseTwo` and `ChorusTwo` earned five of six. Renaming those sections `Verse2` and `Chorus2` brought it to six with exactly the same notes. The seam suggestion stayed open despite the staggered entrance. On the last day I also pulled the drums out of the last two beats of the first chorus. I liked the little pause before the return, and all three suggestions were now marked as met.

**Take and release.** I recorded version 11 as *Light in the Window*. The four sessions ended in a release on Side A, track 5. I played the track in Album and listened to the entire saved stereo WAV in sections. It lasted 92.88 seconds at 48 kHz. I heard the repeated hook, the gap before the quieter return and the held piano C ringing into silence. My line about the drums dropping out was still there. Oak identified the ii–V–I in bars 30–32. The Coda pointed to level 1 in the Transcription Gym next and to the Minor checkpoint before C4. The grade covered the musical requirements. My judgement that the song worked came from hearing the same gesture survive a change of backing and come to rest.

## First edits in Studio

I used a new test profile with onboarding complete, zero leaves grown and the tutor off. The Studio library already held *Sketch 001*. I opened it, played all four bars and changed just the last `4` in the `mel:` line to `0`. I heard the piano land lower on the next play. Oak saved version 2. I chose **Focus one part** with the cursor on that line and heard the landing much more clearly. I could find the bracket and the note because I'd already used Strudel in earlier trials. I had no hint or prompt in Studio to help me find them.

The sketch started with four parts and several functions on every line. My one-digit edit brought up **tools ahead**, a list of 33 tools from later lessons and a warning in the liner notes. All those functions were already in the opening music. The question about whether the part was ready for release came while I was still trying to pick out a single sound. Comparing versions worked, though at 1280 × 800 I had to scroll down past the new tools and the variation panel to find the listening controls.

I also tried the same profile as someone who already knew how to play. I could see the roll and staff together. I found a timer in **Jam** and code in **Export**. Chord names and other views pointed to future lessons. I tried Album, the command palette and Settings → Learning. I couldn’t find a way to try the advanced analysis or performance controls on my sketch yet.

### Returning after the Studio changes

I started again after onboarding on a fresh profile with the tutor off. The library put **Try four notes** above my existing sketch. I heard C–D–E–G and followed the guide to **Select g4**. As a deliberate mistake I typed a bare `c` and heard a big drop. Hovering over the underline explained that I had written C3. I played **Hear original**, added the missing 4 and heard the gentler ending in version 3. **Add a beat** supplied a drum pattern. I heard the gap on beat three when I soloed Drums. The new tip suggested soloing two parts and looping a bar. I already had two parts and one bar. The added drum line brought back a warning about tools from later lessons.

For my own idea, *Front Steps*, I wanted to climb in one bar and come back down in the next. Choosing **Length → 2 bars** and typing eight notes gave me a fast line twice. I tried “two bars” in the command palette and got an organ sound. Searching “slow” found a Toolbox explanation of `.slow(n)`, which I recognised from previous trials. I tried it, replaced the repeated G with a breath and filled the missing kick. This time I heard the two halves at the speed I wanted.

```js
setcpm(90/4)

mel: note("c4 d4 e4 g4 ~ e4 d4 c4").s("piano").slow(2)

drums: s("bd hh bd hh").gain(.5)
```

I also opened *Sketch 001*. The guide now offered **Piano ending** and **Select last note**. I heard each ending on its own and then with the band. The suggested change from 4 to 0 saved cleanly. I tried `[2 ~ 0 ~]` on my own to let E fall to C. It sounded good against the last bass note. The isolated piano button disappeared after this edit.

**All tools** opened straight from the sketch. On the roll, **Function** showed tonic, tonic, predominant and dominant, and **Chord tones** counted four of seven strong beats. **Lead sheet** only became visible once I switched to Staff. **Follow course** restored the simpler view and kept the edit.

I made *Front Steps* a B-side. **Hear it once** gave me the four-count I selected. I saved, opened the track and chose **Play it live or record → Record this version**. I downloaded and listened to the recording. The click was gone, the rest remained, and the 48 kHz stereo WAV lasted 6.78 seconds including the last piano note dying away. Album showed one B-side. Its navigation tooltip still told me the first track arrives with a capstone.

### Paper Boat

I chose **Oak’s Blank** at 105 BPM in 3/4. The suggested four-note example divided the bar into four equal sounds. I wanted a waltz, so I wrote twelve notes and rests over four bars. I used the tempo and piano syntax from the prompt and the stretching technique from *Front Steps*. My bass notes and melody came from my own idea. Hearing both piano parts together with **S** on each made me want a quieter beat underneath. I removed the middle hat and cut the drum level from .36 to .16, then played the whole version and kept it as v4.

```js
setcpm(105/3)

mel: note("g4 e4 d4 e4 ~ c4 d4 e4 g4 e4 d4 c4").s("piano").slow(4)
bass: note("c3 g3 g3 a2 e3 e3 g2 d3 d3 c3 g3 c3").s("piano").slow(4).gain(.55)
drums: s("bd ~ hh").gain(.16)
```

### Kite String

I repeated the first Studio edit on a fresh profile. **Select g4**, **Add a beat**, solo Drums and **Select ~** now let me hear the original ending, the new one and the difference between one kick and two. The guide explained all three drum symbols. The four prompted versions were free of the earlier warnings.

I then chose 3/4 at 84 BPM in **Oak’s Blank**. The starter now offered three notes. Opening **Write two bars** explained why my earlier attempt in 4/4 had rushed through eight notes. I chose two bars and used the on-screen `.slow(2)` example as a guide to syntax. I made up the actual pitches and the rest. I wanted to hear a kite lift, hang there for a beat, then float back down. My first piano line ended on C4. Adding drums made version 3. Staff showed the piano resting on beat one of bar two.

I tried a very different ending by changing the last C to C5. Before saving, I chose **All tools**. **Range** opened the roll and showed the highest note in bar two, an octave above the first. **Lead sheet** now opened Staff directly and told me how to see chord names. I returned to **Follow course** and reloaded. My unfinished high ending survived. I listened, saved version 4, compared it with version 3, then reloaded and found version 4 and its two bars intact.

```js
setcpm(84/3)

mel: note("c4 g4 e4 ~ d4 c5").slow(2).s("piano")
drums: s("bd ~ hh").gain(.36)
```

My one-line piano draft still brought up nine tools from later lessons, including both `setcpm(bpm/3)` and `setcpm(bpm/4)` for the same tempo line.

## Testing a second form · Unit 9

I picked **AABA & Strophic** from The Oak with prerequisites through U09.L02 in a fresh test profile. The tutor was off. I had seen the Make prompt while checking where this lesson opened on a later profile. This was my first time through its teaching and listening tasks.

I heard Oak's 16 bars, counted three appearances of A in the code and heard the opening music return after the bridge. I chose the open ending on the new chords and entered bar 13. Both answers passed. Two details made me double-check what I heard. The form panel said A and B sounded alike, and the second page of the staff marked the returning A with a 5. The chart showed C/E where the score showed C. I followed the provided bass and chord parts to arrange the melody in four-bar sections. **Edit outlined code** selected the exact expression I needed to replace.

Three listening trials followed. I recognised a repeated tune across three different sounds. I replayed a capture of another example in four shorter clips, picked out the new music in the third and chose AABA. In **Try a new one**, I heard two melodies alternating and the hats entering on the higher one. I picked verse and chorus on the first play. All three checks passed. I used the browser audio, no pitch analysis or hidden score. The shorter clips helped with the second answer.

### Pepper and Salt

I used the lesson’s `arrange` structure and bridge chords. I wrote a different melody in each section and changed the opening progression to C–Am–Dm–G. In A I left beat one empty for the bass, then played two quick notes on the way up. In B I held the high F and let the tune fall in longer notes. I added a root bass to both. The brief and the optional third part passed.

```js
setcpm(100/4)
const chordsA = chord("<C Am Dm G>").voicing()
const chordsB = chord("<F Em Dm G>").voicing()
const bassA = n("<0 5 1 4>").scale("C2:major")
const bassB = n("<3 2 1 4>").scale("C2:major")
const melA = n("<[~ [2 4] 7 8] [5 ~ 7 9] [~ [5 7] 8 9] [6 5 4 ~]>").scale("C4:major")
const melB = n("<[10@3 9] [8@2 9 ~] [8@3 7] [6@2 4 ~]>").scale("C4:major")

bass: arrange([4, bassA], [4, bassA], [4, bassB], [4, bassA]).s("ebass").lpf(600)
chords: arrange([4, chordsA], [4, chordsA], [4, chordsB], [4, chordsA]).s("piano").gain(.36)
mel: arrange([4, melA], [4, melA], [4, melB], [4, melA]).s("piano").gain(.8)
```

**In your song** played B twice, then A once in bars 37–48 of *Turn it around*. I found the explanation below the name field. **Today’s code** played my full AABA over drums. The transport showed 32 bars, twice my form. Saving ended the lesson, marked the listening skill as emerging and opened **The Energy Curve**. I looped B in the summary, compared before and after, then reopened *Pepper and Salt* in Studio. I heard my long high notes with the song again.

## Following two voices · Guide-Tone Lines

I started after J1.L03 in Quiet mode with the tutor off. Through the ride cymbal I thought I heard the top note stay still before falling a half step. I was following the lower part. In the next example I soloed Chords and used the roll and **Notes table** to separate the two lines. The top note fell a half step between Cm7 and F7. The lower note fell a chord later. **Guide tones** showed both lines, while **Chord tones** was telling me about missing melody notes. The held notes and the solo helped most.

I named the four degrees in the Quiet exercise. I deliberately moved the lower line a bar early. **Check** marked pitch 3 of 4 and highlighted bar 2, beat 1. I heard the correction better with Mel and Chords soloed together. I also played the Rhodes before and after adding `.dict("guidetones")` and could hear how much room that left for a tune.

### Night Ferry

I kept the lesson’s upright bass and Rhodes. I gave the vibes two similar climbs and let them arrive earlier on a high note on the third. Testing a leap from E♭ to A on the next chord gave me an important distinction. Every landing belonged to its chord. The line still jumped six half steps where the brief asked for at most two. The message located the jump and suggested keeping E♭. I went back to the lower line I had tried first and kept the extra height for the closing response.

```js
setcpm(132/4)
const changes = "<Cm7 F7 Bb^7 Bb^7>"

bass: note("<[c2 g1] [f1 c2] [bb1 f1] [bb1 d2]>").s("upright")
chords: chord(changes).dict("guidetones").voicing().struct("x ~ ~ x ~ ~ ~ ~").swingBy(1/3, 4).s("rhodes").gain(.6)
mel: note("<[eb4 ~ ~ g4 bb4 c5 ~ g4] [eb4 ~ ~ f4 a4 c5 ~ f4] [d4 ~ f4 a4 bb4 ~ ~ c5] [a4 ~ f4 ~ d4 ~ ~ ~]>").swingBy(1/3, 4).s("vibes")
```

The brief and the swing suggestion passed. I saved *Night Ferry* and heard it in the loop at bar 37 of *Two-five street*. I had followed and named pitches in Quiet mode. Some prompts still referred to a line I had sung.

I took the completion card’s listening challenge and chose **Write by ear**. I heard a new two-bar guitar part in F major with the band, then solo. I used the preceding lesson's ii–V–I idea in the new key and compared the two half-step movements and the offbeat against my own playback. It matched on the first check. I used the solo and the stated key, without a hint, solution or pitch measurement. I moved my first strike to a swung offbeat, let the next land on the beat and echoed the final chord. **Play both** pointed to the space I had left at the start. **Save both in Studio** confirmed the pair was saved.

### Returning to the two lines

I retried the same passage after the audio changes. I knew the answers. Hearing the Rhodes alone before the band came in made the upper line easier to keep in mind. The held chords now showed **Upper** and **Lower** separately. Those labels were already visible when the prompt asked me to try answering before switching them on. Quiet mode asked for degrees and the next step referred to following the line. I repeated my early D deliberately. Without the loud ride over the notes, I could hear the difference just by switching between **A** and **B**. I corrected the second bar and got both pitch and rhythm right.

## A new swing recording · Moonlit

Another agent supplied an unfamiliar WAV. I used the audio and Oak’s learner controls on a fresh profile with the tutor off. I extracted short sections to listen, without measuring pitches or times from the file or reading a score. On my first listen I guessed a two-note pickup, two four-bar phrases in 4/4 around 108 BPM, a bright lead, low notes twice a bar and hats on the backbeat. My first guess for home was F.

I clicked the first bass attack on the waveform, marked bar 1, set 108 BPM and chose swung eighths. **Check bar 8** lined up with the last long note. I tried tuning notes at the ending and changed my guess to E♭. I used **Low end**, raised the recording an octave and restored it for pitch comparisons. At 75% and then 25% speed I could place the short second notes of each pair. The pitches were harder. I compared several versions at normal speed and heard some notes rubbing against the lead. I tried two sax sound names that gave me silence, then used a filtered sawtooth instead.

I saved eight bars as v1 and described the two notes before bar 1 in a comment. After an update I found **Pickup before bar 1** next to the length control. I chose one beat and wrote the two notes at the end of bar 0. I had to start the bass, the hats, the chord names and the chord rhythm with a bar of rest. **Loop pickup and bar 1** let me compare the entry with the recording. Here is my independent v2. The eight full bars are unchanged.

```js
setcpm(108/4)
melody: note("<[~ ~ ~ ~ ~ ~ g4 c5] [bb4 ~ eb5 c5 bb4 ~ eb5 c5] [d5@2 ~ c5 bb4@2 g4@2] [bb4@3 ~ c5 d5 f5@2] [eb5@4 ~ ~ g4 c5] [bb4 ~ eb5 c5 bb4 ~ eb5 g5] [d5@2 eb5 c5 bb4@2 ~ g4] [bb4 c5 ~ f5@2 d5 c5@2] eb5>").swingBy(1/3,4).s("sawtooth").lpf(2250).gain(.55)
bass: note("<~ [f2 c2] [bb1 f2] [eb2 bb1] [c2 g2] [f2 c2] [bb1 f2] [f2 bb1] eb2>").s("triangle").gain(.65)
chords: chord("<~ Fm7 Bb7 Eb^7 Cm7 Fm7 Bb7 [Fm7 Bb7] Eb^7>").dict("guidetones").voicing().struct("<~ [x ~ ~ x ~ ~ ~ ~] [x ~ ~ x ~ ~ ~ ~] [x ~ ~ x ~ ~ ~ ~] [x ~ ~ x ~ ~ ~ ~] [x ~ ~ x ~ ~ ~ ~] [x ~ ~ x ~ ~ ~ ~] [x ~ x ~] x>").swingBy(1/3,4).s("rhodes").gain(.52)
hats: s("<~ [~ hh ~ hh] [~ hh ~ hh] [~ hh ~ hh] [~ hh ~ hh] [~ hh ~ hh] [~ hh ~ hh] [~ hh ~ hh] ~>").gain(.25)
```

I made my own musical answer before receiving a score or hint. I was most confident about the pulse and shape, least confident about the first leap, the bass octaves and the chord choices.

### Porch Lights

I copied v2 into Studio with a three-step goal and listened to the opening. The pickup played after three silent beats, even when I looped the opening again. I kept its long-short rhythm but turned the leap downward on piano. I wrote a walking bass, moved some of the Rhodes hits off the beat and gave the second phrase a busier climb.

After hearing all eight bars I softened the drums, removed a kick, raised the piano and repeated the same two-note pickup after a break in the middle. I played the full revision and kept it as *Piano pickup and walk home*. I traced the pickup mentally. The goal steps relied on my own assessment.

```js
setcpm(108/4)
// Porch Lights
melody: note("<[~ ~ ~ ~ ~ ~ eb5 c5] [ab4@2 ~ g4 ab4 ~ c5 eb5] [ab4 ~ d5@2 c5 bb4 ~ f4] [g4@2 bb4 g4 ~ f4 eb4@2] [eb4@2 ~ ~ ~ ~ eb5 c5] [ab4 ~ ~ g4 ab4 c5 eb5 f5] [ab4 ~ d5@2 f5 d5 c5 bb4] [g4 bb4 c5 eb5 d5 bb4 ab4 f4] [g4@2 f4@2 eb4@4]>").swingBy(1/3,4).s("piano").gain(.74).room(.18)
bass: note("<~ [f2 ab2 c3 b2] [bb2 f2 d2 e2] [eb2 g2 bb2 b2] [c3 g2 eb2 e2] [f2 ab2 c3 b2] [bb2 ab2 f2 d2] [eb2 g2 bb2 d2] [eb2@2 g2 eb2]>").s("upright").gain(.82)
chords: chord("<~ Fm7 Bb7 Eb^7 Cm7 Fm7 Bb7 [Eb^7 Bb7] Eb^7>").dict("guidetones").voicing().struct("<~ [~ ~ x ~ ~ x ~ ~] [x ~ ~ x ~ ~ ~ ~] [~ ~ x ~ ~ ~ ~ x] [~ ~ x ~] [x ~ ~ x ~ ~ ~ ~] [~ ~ x ~ ~ x ~ ~] [x ~ x ~] x>").swingBy(1/3,4).s("rhodes").gain(.33)
hats: s("<~ [hh ~ hh hh hh ~ hh hh] [hh ~ hh hh hh ~ hh hh] [~ hh ~ hh] ~ [hh ~ hh hh hh ~ hh hh] [hh ~ hh hh hh ~ hh hh] [~ hh ~ hh] ~>").swingBy(1/3,4).gain(.10)
kick: s("<~ [bd ~ ~ ~] [~ ~ bd ~] [bd ~ ~ ~] ~ [bd ~ ~ ~] [bd ~ bd ~] [bd ~ ~ ~] bd>").gain(.13)
```

### Independent results

The agent who supplied *Moonlit* compared my v2 with the source after I had saved both pieces.

| Part | Timing | Pitch |
| --- | --- | --- |
| Lead | All 36 entries, 34 exact lengths | 11 of 36 exact pitches |
| Bass | All 15 entries | 14 pitch classes correct, 12 in the original octave |
| Chords | 28 of 30 notes at the right moment | 25 of those matched by pitch class, 12 in the original octave |
| Hats | All 14 hits | — |

The result exposes where my ear needed help. I had a playable rhythm, bass movement and an answer of my own, yet I missed most of the tune’s pitches. Playing both versions together let me hear the disagreement. I still needed a way to test one note at a time in the busy mix.

## Local writing practice in the tutor

In a fresh profile after U03.L05 I left Tutor **Off**. I opened the tutor drawer to find **Ear practice → Write by ear → Come home to C**. The first challenge gave me a starting line. I compared the sound of its last note to the recording, replaced a D with C and passed without the listening tip. The task asked me to end away from home, then write a second ending on C. My first line already landed on C.

I wrote a two-bar answer. **Hear both** stopped after the first bar of my reply. The arrangement preview showed one bar for each part. I shortened my answer to one bar, keeping the first three notes and lifting the ending to A. This left the tune open so I wanted to hear the first ending again. **What changed** identified beat four. I saved my explanation and the two lines, closed the drawer and went to Studio to find the sketch. I heard both endings at 92 BPM. The sketch retained my reason and set a practice goal.

I tried **Measure a jump** with only the scripted test provider available. The upper guitar note sounded higher than the starter. I used the listening tip to narrow my search to a fourth or a fifth above the starting E. I drafted the suggested follow-up, left it unsent, and returned to the same loop and draft. A fourth matched. Oak credited the line “with a listening tip.” I switched back to **Off**. I used no live provider and did not ask chat for the notes.

## Moonlit with a listening cue

I heard my first score and was asked to trace the top line, especially each jump around the pickup. No one gave me the notes. I reopened v2, chose **Find one note**, and moved forward from the long pickup into its short swung offbeat and bar 1. Choosing a pitch sounded the pair automatically. My first instinct was to press **Recording then…** straight away. That cut off the first comparison. Once I realised the menu played both sounds, I could stay with the same few notes, hear several choices and compare **Together**.

I traced the line mentally, stepping backwards and forwards through the first phrase. I also played just my Strudel lead over the recording before bringing back the band. The two notes around the rests in the first bar were particularly hard to place. The recording had a bright, reedy sound and a number of competing voices. The plain reference tone sometimes blended with the wrong part. I tried a smaller jump at the pickup and a lower landing. I could follow the descending line in the next bar more easily. I used the same opening shape again in the second phrase, rewrote its ending and saved v3.

The recording’s author checked v3 after I saved it. **23 of 36 melody pitches** now matched, up from 11. All 36 entries and 34 lengths still matched. I got all four pitches in bar 2 but only three of six in each statement of the opening motif. Reusing the motif carried errors into the repeat. I left the bass, chords and hats alone. This was a second attempt on familiar audio with a listening cue and prior score. I used no pitch detector, source score or automated timing analysis.

## Quick ear practice with Tutor off

From **Practice → Quick ear practice** I no longer needed the chat drawer. In **Come home to C** the second loop sounded like the one I had already taken. I compared several endings and passed without a listening tip. The new instruction reflected my first line and asked for an unfinished reply. I wrote `mel: note("<[e4 d4 g4 a4] [g4 ~ e4 d4]>").s("vibes")`. Auto detected two bars. The first three notes echo the call. A climbs past G and the rest leaves room for the fall to D, a note that still wants to reach C. **What changed** singled out the change at bar 1 beat 4. **Open in Studio** took me straight to my sketch, with a goal. I heard all three bars, including the rest and the final D.

For an unfamiliar task I chose **Answer a melody**. I used the four-beat count-in and compared the two-bar loop to the supplied starter. I heard a rising line answered by three descending notes. My edit passed on the first check without a tip. I kept the climb, moved the first rest to beat 2 and left another breath before landing on G, the note that began the piece. My reply was `mel: note("<[g4 ~ a4 b4] [c5 b4 ~ g4]>").s("vibes")`. Four notes now ran across the bar line. Oak pointed to the first moved rest. I saved my reason without adding a goal. I heard the same four bars at 92 BPM in Studio and found my explanation there.

I used help separately on **Hear the third of a chord**. The listening tip told me to change both the single note and the middle note between commas. I auditioned the two possible thirds and chose the one I heard. The check acknowledged the tip. That distinction helped me see what I had worked out for myself. The footer still mentioned returning to chat even though I was in a local practice drawer.

## J4 · Back before midnight

I chose this four-bar Listening Room challenge with Tutor off. The walking bass marked the pulse but the cymbals and softer electric chords made the piano hard to pick out. I tried Solo, slowed 136 BPM to 102 and opened **Practise one bar → Follow the piano**. I heard the band, the isolated part, a space to imagine it and the band again. It was easier to catch the piano’s quick second note just before beat three on its return. **Hear my rhythm** let me try the same note three times with `f4@3 f4 f4@4`. I heard the band, my rhythm tapped out, then both. That was enough to try the other bars on the same rhythm.

I used **Target then mine** on the individual bars. The first draft started too high. I lowered it, found an ascending shape and heard its answer fall back. The first full check at 136 BPM pointed to bar 2 beat 1 and suggested stepping down. One semitone made the line fit. Oak accepted my second attempt as guided. I had used bar practice and corrective feedback. I did not use **Get a hint** or **Show one solution**.

The prompt asked me to preserve G7 and write three notes over C minor. I inferred bars 2 and 3 from my line. A visible bar number for each chord would have helped. I left G at the end of bar 2 and moved up to A♭, which leans down to G before the lower E♭. I used `[ab4@2 g4@3 eb4@3]` in bar 3. **Original then reply** let me hear the direction change in isolation. **Play both** with the band pointed to bar 3 beat 1. I saved both in Studio, then listened through the eight bars at 136 BPM in B♭.

## Moonlit with different reference tones

I reopened my guided take after receiving a score by bar. I compared Soft, Bright and Pure in **Find one note**. Bright made it easier to follow the reed through its quick pickup. Pure helped on the held note but I found it harder to place in the moving mix. Choosing a pitch sounded both notes, as the new instructions said. Dragging just before bar 5 snapped the new loop to bar 5. Holding Alt kept the same start in bar 4. **From loop start** on bars 3–4 began on the downbeat of bar 3.

I revised the opening and reflected it in the returning phrase. The recording’s author checked v4. Both notes of the pickup now matched. The melody improved from 23 to 26 exact pitches out of 36. It still had 36 matching entries and 34 matching lengths. This was practice on the same material, with prior bar scores. I could hear more detail and still missed ten pitches.

## Crossing · One unfamiliar recording, three attempts

The recording's author withheld the score and all feedback until I had saved three transcriptions and a new song. I heard a bright lead change colour halfway through, two four-bar phrases, and a short note arriving late between beats. My starting guess was eight bars of 4/4 at about 100 BPM, swung eighths and a C minor sound. I chose 96 BPM after counting along with the waveform. The last bar lined up and I kept that tempo throughout.

1. **First hearing.** I replayed short sections of the audio, used the ordinary timing grid and replaced the entire starter from scratch. I saved v1 before hearing my line in Oak, comparing pitches or trying a recording filter. I left the key unset.
2. **Individual comparisons.** I heard my line and the original together. In **Find one note** I used Bright and Pure, compared candidate pitches against one attack and tried them together. I tested `.transpose(-3)` and `.transpose(-5)` over the phrase. I wrote down a version that began on A but returned to G in bar 3. My most difficult choice was deciding which note to trust in the first place.
3. **Comparing pairs.** I kept my tentative G on bar 3 beat 1 and moved the loop to bars 1–2. **From loop start → Compare the pair** let me hear the two original downbeats back to back, then hear my choices. I now heard them as the same note. I tried a semitone with the arrows and an octave with Shift and the arrows. Only the second reference pitch moved. That made checking distance and direction easier than holding the last sound in mind through the rests. I revised the first phrase and tried the same technique in the second.

All three versions used my own Strudel. Oak supplied playback, the grid and optional listening tools. I heard the browser’s actual audio and used no external pitch detector or timing analysis. The second and third attempts came after repeated listens, so this trial cannot isolate the effect of any one tool.

The author scored the drafts against the original after I had finished the new song. Each version had the right meter and tempo, all 30 note starts plus one extra note, 29 matching lengths and all 29 changes of direction between matched notes.

| Saved version | Exact lead pitches at the 30 original entries |
| --- | --- |
| First hearing | 0 |
| Individual comparisons | 11 |
| Comparing pairs | 19 |

My first draft was mostly three semitones high in bars 1–2 and five high later. The pair comparison improved the total and bars 3–5 were exact, but I had made a mistake when I decided the downbeats of bars 1 and 3 matched. The first one was A, the third G. I had bar 1 right in v2. Bars 1 and 5 shared the same opening pitch, played by different instruments. A useful next exercise would be to check a candidate against two other points before transposing a whole phrase. The fact that a tune feels familiar can hide a wrong key.

### Canal Steps

I copied v3 into Studio, added the three-step goal and listened back to my first two bars. The sketch had no chosen key but the player displayed G major. I chose G minor and changed the opening by moving the rest to beat 1 and giving the line to a vibraphone. The late entrance made me want to leave the last two beats of bar 4 free for an answer. I let a guitar take that space.

I wrote eight bars and listened through. The guitar and vibraphone were talking at once in bar 6. I shortened the high reply, rested the vibraphone there and softened the hats. I brought back the opening shape in bar 5 and climbed to the highest note of the piece in bar 6. On the final G chord I chose B natural instead of the earlier B♭. Oak identified that change as a Picardy third. I heard the full revision, named v5 *Late entrance, bright ending*, marked the goal complete and reopened the saved version. I traced the phrase mentally. The goal was a self-assessment and did not verify physical tapping or singing.

```js
setcpm(96/4)
// Canal Steps
melody: note("<[~ g4@2 f4 bb4@2 g4 f4] [a4@2 c5 ~ f4@2 g4@2] [~ g4@2 bb4 eb5@2 d5@2] [a4@2 fs4 a4 ~ ~ ~ ~] [~ g4@2 a4 bb4@2 d5 e5] [g5@2 e5 ~ c5@2 ~ ~] [fs4@2 ~ a4 c5@2 a4@2] [b4@3 a4 g4@4]>").swingBy(1/3,4).s("vibes").gain(.65)
answer: note("<~ [~ ~ ~ c4] ~ [~ ~ d4 fs4] ~ [~ ~ ~ g4] ~ [~ ~ d4 ~]>").s("cleangtr").gain(.34)
chords: note("<[bb3,d4] [a3,c4] [g3,bb3] [fs3,c4] [bb3,d4] [e3,bb3] [fs3,c4] [b3,d4]>").s("rhodes").struct("<[x ~ ~ x ~ ~ x ~] [~ ~ x ~ ~ x ~ ~]>").swingBy(1/3,4).gain(.27)
bass: note("<[g2 d3] [f2 c3] [eb2 bb2] [d2 a2] [g2 d3] [c2 g2] [d2 a2] g2>").s("upright").gain(.56)
hats: s("<~ [~ hh ~ ~] [~ hh ~ hh] [~ hh ~ ~] [~ hh ~ hh] [~ hh ~ hh] [~ hh ~ hh] ~>").gain(.092)
```

## After Rain · A new 12-bar blues

I opened a fresh copy of the temporary profile where I had completed *Last Tram*. *After Rain* showed **Blank editor · 0 of 3 stages**. Tutor was off. The study specified F major, 58 BPM, 6/8, one chord per bar, no pickup. I listened through all 12 bars in the full mix, replayed lines and single bars, then wrote the entire first draft myself before checking anything. I tried an early move to B♭, a three-note reach after the opening rest and a flattened third in the last line. I reloaded before the first check. The unchecked draft returned intact in the same tab.

Bass passed at 94%. Changes scored 84%, a point short. I had picked **Let me listen before showing corrections**. The first message asked me to tap the starts. The chart marked bars 1, 2 and 8. **Without melody** helped me compare those bass notes and chords to bars 3 and 5. I dropped the quick change in bar 2 and tried simpler F chords. The new cells still showed red crosses until I checked. The revised changes passed at 96%. All three melody lines passed on my original notes at 92%, 97% and 95%. I had seen neither the score nor any melody hints. Checked v6 survived a reload.

The scores gave me too much confidence. An independent comparison found 39 notes in my melody and 39 in the original. I matched 37 starts, 34 lengths and only 22 pitches at the right moment. I had heard much of the sequence but moved two pickups onto the following downbeat. In the full mix, my short piano sound blended into the long organ sound and I heard a chord change where I had actually displaced the tune. This is where I would probably have stopped.

I knew the overall result when I returned. I turned down my own chords and bass, used a sustained triangle tone on the lead and replayed bars at 75%. I heard a last eighth in bars 2 and 6 I had taken for a rest. I moved my first note of each run into that space and paid attention to the first note against the next bass attack. This was an audible improvement. I tried to save it. The page said **Done** and told me to check again before copying my latest draft to Studio. No check was available then.

### Rechecking a finished study

I reopened a copy of the original checked v6 after the grading and revision changes. I chose **Recheck a part → Line 1**. The old line now scored 65%. **Compare on one sound** played the two melodies alone, in order, over bars 2–3. I could hear my extra pause. The cue to count both groups of three across the bar line pointed to the last eighth of bar 2. That was the help I needed on the first attempt. The earlier completed result stayed in place.

At 1280 × 800, the player briefly covered **Check line 1** after the edit. The team changed the layout. My draft survived the restart, I reproduced the miss, and the next check was reachable. The revised lines scored **95%, 100%, 94%**. I reloaded v11 and made a fresh Studio copy. It had all the revised notes. The older variation was still there.

### Two original answers in 6/8

I wrote *Still Water* from v6. I let the bass sound alone before a high D–B♭–F answer. My second version climbed to a high F and fell back to the opening register. I played both complete takes, saved *Short answer, then up to high F* as v4 and completed the optional goal.

For *Footbridge* I brought my revised transcription into another sketch, keeping the chords and bass. I listened to the corrected pickup and imagined the next singer waiting a whole beat to answer in bar 5. I used guitar in that gap. After trying it solo I raised its pickup and gave the end of bar 9 a breath. I played the whole piece again and saved *Late pickup and guitar answer* as v5.

```js
setcpm(58/2)
// Footbridge
bass: note("<f2 f2 f2 f2 bb1 bb1 f2 f2 c2 bb1 f2 f2>").s("triangle").gain(.65)
chords: chord("<F F F7 F7 Bb7 Bb7 F7 F C7 Bb7 F7 F7>").voicing().struct("~ x").s("rhodes").gain(.42)
melody: note("<[~ c4 f4 a4@3] [g4@3 f4 ~ c4] [f4 a4 c5 d5 c5 a4] [f4@3 ~ ~ ~] [~ ~ ~ d5@2 c5] [bb4@3 ~ ~ g4] [a4@2 c5 ~ ~ ~] [f4@3 ~ ~ g4] [bb4 g4 e4 ~ c4 e4] [f4@2 d4 bb3@2 c4] [f4 a4 c5 eb5@2 d5] [c5@2 a4 f4@3]>").s("piano").gain(.85)
answer: note("<~ ~ ~ [~ ~ ~ d4 f4 a4] [bb3@2 f4 ~ ~ ~] ~ [~ ~ ~ c4 a3 ~] ~ ~ ~ ~ [~ ~ ~ ~ c4 f3]>").s("cleangtr").gain(.255)
```

## Moss Light · Hearing the same phrase on two instruments

I listened to an unfamiliar file with Tutor off. I heard a three-beat pulse, a dotted fall and a different instrument answering halfway through. I tried eight bars of 3/4 at 84 BPM. I wrote the melody on vibes, switching to guitar in the second half. My first draft went up G–B–D. I saved before hearing my draft, using a pitch reference or filtering the audio.

I compared the two halves on **Both**, kept the first G in **Find one note**, and tried Soft and Bright against the other entries. The opening was exposed enough that I wanted no external tuning note. I kept my melody. **Low end** helped me place the downbeats of six bass notes but sounded very quiet compared with the reference. I added a waltz accompaniment and saved v2.

The recording's author then compared the notes. Both versions had all 22 melody starts, 21 correct pitches and 21 correct durations. The second version also had all six bass entries and lengths, with three correct pitches. I was told where to listen again. After the balance change, I could hear the bass more clearly. I kept the low G in bar 5 and compared earlier and later bass entries with Pure. I raised the melody in bar 3, shortened the final G and put the last chord on the downbeat. The guided v3 matched all 22 melody entries, pitches and lengths, five of six bass pitches and 12 of 14 chord pitches. The remaining bass difference was in bar 3 and both chord differences in bar 7.

### Two Lanterns

I used the two instruments and the dotted rhythm as the starting point for a different waltz. I reversed the opening arpeggio to D–B–G, gave a lower answer to guitar and brought the high notes back at the cadence. On playback the bass struck too strongly with the bell, so I took it out of the first bar, reduced its level and changed the pickup into the guitar phrase. I played both full versions and saved *Bells descend, guitar replies* as Studio v5. The three-step goal recorded my own judgment. I did not perform a singing test.

```js
setcpm(84/3)
// Two Lanterns
bells: note("<[d5 b4 g4] [a4@3 b4 d5@2] [e5 d5 b4] [a4@2 ~] ~ ~ [~ a5 fs5] [g5@2 ~]>").s("vibes").gain(.5)
answer: note("<~ ~ ~ [~ ~ fs4] [d4 b3 g3] [e4@3 b3 c4@2] [a3 c4 d4] [b3 g3@2]>").s("cleangtr").gain(.50)
bass: note("<~ fs2 e2 d2 g2 c3 d3 g2>").s("upright").gain(.375)
chords: note("<[b3,d4] [a3,d4] [g3,b3] [fs3,c4] [b3,d4] [e3,g3] [fs3,c4] [b3,d4]>").s("rhodes").struct("<[~ x x] [~ x ~] [~ x x] [~ x ~] [~ x x] [~ x ~] [~ x x] [x ~ ~]>").gain(.32)
```

## Fern Glass · Bass before melody

The only musical details I had in advance were 96 BPM and 4/4. I opened the audio in a fresh profile with Tutor off. I listened through the mix and replayed bars. I heard a bright guitar arpeggio suggesting E minor and tried a low E under it. I guessed a change of bass halfway through bar 7. I saved my first bass-only line before playing a reference, moving pitch or filtering the audio.

In **Low end** I switched between the first and second halves and compared candidate bass notes using Pure. I tried raising playback an octave and then returned to the original pitch. In **Find one note** I kept the downbeat at bar 5 and compared the low notes on either side. I saved v2 with several octave changes. For v3 I added the guitar line, dyads in the second half and hats on the offbeats. I played it over the source before asking for a comparison.

The recording's author scored the drafts. My first line had all eight bass starts plus one extra note, seven matching lengths and five matching pitch classes. Three bass notes were in the original octave. The second version improved that to five while keeping the same five pitch classes. In v3 the guitar matched all 23 starts and lengths, and 22 pitches. The keyboard part matched eight of ten starts, six pitches and six lengths. The hats caught only 32 of 64 hits. My confidence in the top line had hidden some uncertainty about the pulse below it.

### A Window Left Open

I chose to carry forward the E–G–B ascent and answer it with B–A–G–E after a rest. For the answer I used E minor, A minor, B7 and E minor. Over B I chose D♯ and A so the D♯ would lean up to E. A few quiet vibraphone notes climb against the descending guitar. The last F♯ hangs over E and keeps the ending open.

I listened through, moved one vibraphone entry to a gap in the guitar line, removed another and gave the bass more attack. I listened through the revision and named Studio v4 *Guitar descends, bells rise*.

```js
setcpm(96/4)
// A Window Left Open
bass: note("<[e2 b2] [c3 g2] [d3 a2] [b2 fs2] [e2 b2] [a2 e3] [b2 fs2] [e2 b2]>").s("upright").gain(.37)
lead: note("<[e4 g4 b4@2] [a4 g4 e4 ~] [d4 fs4 a4@2] [b4@3 ~] [~ [b4 a4] g4 e4] [c5@2 [b4 a4] ~] [fs4 ~ ds4 fs4] [e4@3 ~]>").s("cleangtr").gain(.55)
reply: note("<~ [~ ~ ~ b3] ~ [~ ~ fs4 a4] [g4 ~ ~ ~] [~ ~ ~ e4] [~ a4 ~ ~] [~ ~ b4 fs5]>").s("vibes").gain(.37)
chords: note("<~ ~ ~ [ds3,a3] [g3,b3] [c4,e4] [ds3,a3] [g3,b3]>").s("rhodes").struct("x ~ ~ x ~ ~ x ~").gain(.22)
hats: s("<[~ hh ~ hh ~ hh ~ hh] [~ hh ~ hh ~ hh ~ hh] [~ hh ~ hh ~ hh ~ hh] [~ hh ~ hh ~ ~ ~ ~] [hh ~ hh hh ~ hh ~ hh] [~ hh ~ hh ~ hh ~ hh] [hh ~ hh hh ~ hh ~ hh] ~>").gain(.09)
```

### Hearing the bass an octave higher

I was told which bars still differed. I tried **Low end → Find one note → Hear both an octave higher** in the same project. Repeating each short fragment made the bass movement easier to follow. I kept E2 in bar 5 and listened for the distance to the other notes. The pair survived the switch to Full sound and back to Low end. In the full mix the guitar dominated the comparison. The label told me I was hearing B3 but would write B2. With no clipboard access in this test, **Copy b2** gave me the text to type. I tried G2, A2 and B2 in bars 4, 6 and 7. I also moved the final guitar note in bar 7, changed the chord strokes and doubled the hats. I saved v4 as a guided attempt.

The guided v4 matched all eight bass pitches and all 64 hats, with the right entrances and lengths across the piece. Nine of ten keyboard pitches matched. Moving the last guitar note in bar 7 made things worse. I changed a B that had been right to C. The guitar dropped from 22 to 21 matches in 23 notes.

I got a second cue to revisit beats 3 and 4 of bar 7, keep my earlier last B and try the keys in bar 6. With B3 as a reference I compared notes a major third, a fourth and a tritone above. I liked the sound of the major third. I chose E♭ in the menu and wrote D♯ in Strudel. Over a held B in the bass the earlier D natural sounds minor. Raising D to D♯ changes that color and creates a pull toward E. For bar 6 I tried G and C over A, giving A minor with a seventh and no fifth.

The author compared v5 and found 23 of 23 guitar notes, eight of eight bass notes, nine of ten keyboard notes and 64 of 64 hats with matching pitch, start and length. Hearing the bass an octave higher helped me compare notes. The author had also narrowed my search twice, so I wanted to try another recording independently.

## Chalk Birds · A fresh bass line

I knew the tempo and meter, 96 BPM and 4/4. I used a fresh blank draft with Tutor off. I listened through, replayed sections and saved this bass line before using any pitch or filtering tools.

```js
setcpm(96/4)
bass: note("<c3 g2 a2 g2 f2 a2 [c3 g2] c3>").s("triangle").gain(.35)
```

I kept C3 from the last bar and used **Low end → Find one note → Hear both an octave higher**. I compared the earlier downbeats with that C, then stepped past a few guitar attacks to hear the bass underneath. I heard a descending line and tried C–B–A–G–F–E–D, then G–C. Only after hearing these notes in both halves did I settle on that reading.

I heard E–G–C in the opening guitar, compared the first note in Bright and played my version over the recording. I kept E4 from the opening and tried E4 and F4 at the beginning of bar 7. I chose F4. For the keys I listened to two different sets of notes over the recording in Low end. I chose F, C over E, D minor, G7 and C, with F and B sounding over the G bass. I saved v2 with these four parts.

```js
setcpm(96/4)
bass: note("<c3 b2 a2 g2 f2 e2 [d2 g2] c3>").s("triangle").gain(.35)
melody: note("<[e4 g4 c5@2] [d5 b4 g4 ~] [a4 c5 e5@2] [d5@2 g4 ~] [a4 c5 [a4 g4] e4] [g4 c5 e4@2] [f4 g4 d4 b3] [c4@3 ~]>").s("cleangtr").gain(.62)
chords: note("<~ ~ ~ ~ [a3,c4] [g3,c4] [[f3,a3] [f3,b3]] [g3,e4]>").s("rhodes").gain(.3)
hats: s("hh hh hh hh hh hh hh hh").gain(.11)
```

### Paper Wings

I opened v2 in Studio and chose C major. I reversed the first E–G–C to C–G–E and sent the bass uphill. I liked the bell completing the first phrase, but I could predict its entrance every time, and in bar 7 the two instruments crowded each other. I saved the first take as *Mirror the opening over a rising bass*. In the revision I varied two of the guitar figures, skipped one bell response, and let the bell use the space after the guitar's first note in bar 7. I changed the bass to upright to give it more attack and took out the hats in the last bar. I listened to both full takes and saved *Breathe between the guitar and bells*. I reopened Studio v5 and checked that every line matched my revision.

```js
setcpm(96/4)
// Paper Wings
bass: note("<c3 d3 e3 f3 g3 a3 [d3 g2] c3>").s("upright").gain(.42)
lead: note("<[c5 g4 e4 ~] [a4 [f4 e4] d4 ~] [g4 e4 c4@2] [f4@2 a4 ~] [d5 b4 g4 ~] [c5 [a4 g4] e4 ~] [d5 ~ f4 g4] [c5@3 ~]>").s("cleangtr").gain(.58)
answer: note("<[~ ~ ~ g4] [~ ~ ~ [f4 a4]] ~ [~ ~ ~ c5] [~ ~ ~ b4] [~ ~ ~ [a4 c5]] [~ [f4 a4] ~ ~] [~ ~ ~ e5]>").s("vibes").gain(.39)
keys: note("<~ ~ ~ [a3,c4] [b3,d4] [c4,e4] [[f3,a3] [f3,b3]] [e3,g3]>").s("rhodes").struct("x ~ ~ x ~ ~ x ~").gain(.23)
hats: s("<[~ hh ~ hh ~ hh ~ hh]!7 ~>").gain(.09)
```

### Comparing the independent attempts

Only after I had written, revised and saved the response did the author compare my work. Seven of the nine bass pitches matched in the first version. I had all nine starts right. After using the tools, I still matched seven of nine bass pitches. Across v2 I matched all 107 starts and lengths, 19 of 24 guitar pitches, five of ten keyboard pitches and all 64 hats. Allowing octave changes took the keyboard match to six of ten. Several differences came in bars 5–7, where the keys joined the guitar. The tidy descending bass line was convincing enough to make me stop checking. I could write an answer I liked and recover the pulse, but I still needed help telling the middle voices apart.

### Following an inner note

With the scores and the rough location of misses, I reopened v2, selected **Try another reading** and kept it as the original. I tested a few alternatives using Bright and Pure, compared the bass an octave higher and tried moving the whole recording up an octave. I heard a closer blend in the guitar at the end of bar 5 with F in place of E. I also brought back the earlier A in the bass and moved the following D up an octave. I saved this as a guided v3.

In **Find one note → Build a chord**, I kept C4 while changing the other note. I chose Keys and **Skip the attack**. When I muted C, the copy button offered me just A3. I could put C back without retyping the chord. **Compare chord** played the recording, my notes and both together. The original slice lasted less than an eighth note with the attack skipped. In the full mix I mostly heard the guitar, and in Low end I mostly heard the bass. I saved my best choices as v4.

I tried the longer comparisons in **Middle notes** after an update. Two beats gave me time to hear what carried over in bars 5 and 6. One beat helped in bar 7 as the guitar moved. The final chord sounded warmer with E3 and G3. I saved v5 and the recording's author confirmed those last two notes. Moving an inner voice was easier than deciding which voice belonged to the original.

I got one more cue to listen for a repeated bass note and a half step moving against a held inner note in bars 5–7. I tried G2 twice in bar 7. I chose **Move** beside C4 and used the pitch control to lower it to B3. The lower F3 stayed in place. This gave me a suspended fourth going to the third of G7. I heard a convincing release, saved v6 and learned I had gained no more matches.

| Draft | Keyboard pitches in the original octave | Keyboard pitch classes |
| --- | --- | --- |
| v2 independent | 5 of 10 | 6 of 10 |
| v3 guided, same keyboard part | 5 of 10 | 6 of 10 |
| v4 with short comparisons | 5 of 10 | 7 of 10 |
| v5 with longer comparisons | 6 of 10 | 6 of 10 |
| v6 with a further cue | 6 of 10 | Unmeasured |

The author found 19 of 24 melody pitches and seven of nine bass pitches in every revision. My preferred voicing and the closest pitch classes came from different drafts. The results are from an AI listening exercise on one short recording. They cannot establish how helpful a first-time musician will find the tools.

### Optional help with a private recording

In a separate throwaway profile I imported a recording of my own *Paper Wings*. I used the scripted fake tutor with a local server and blocked the test browser from reaching outside the machine. With Tutor off, **How can I check this by ear?** suggested bracketing the pitch. I tried E5, G3 and C5. In chord mode the local tip suggested keeping one note and muting the other. There was no draft button.

With the fake tutor on, I tried G3 and C4 in Middle notes. **Draft a tutor question** put the beat and my two pitches into an editable question asking for one listening experiment. I replaced it with a question about a possible doubled guitar note, then tried Draft again. It appended the suggestion and kept my own words. I added my listening setting and chose to leave out the editor code.

I checked the requests from the test browser. No tutor message went out while I drafted or edited. One click on **Send** produced a single 326-byte JSON request to the local tutor endpoint with the edited question, thread identifier and displayed labels. It contained no audio, filename, private note or marker from my code. The panel did list the project title as conversation context. This checked the browser request only. The scripted answer about scale degrees says nothing about a live tutor's advice. I turned the tutor off again.

## Bottlelight · A pulse without a supplied count

I started a fresh project with Tutor off. I had no count, key, chord or instrument information. I listened through and replayed the two halves and shorter segments. I heard a light pulse in groups of six and a stronger weight every other subdivision. I chose 3/4 at 84 BPM for eight bars. I replaced the starter with a complete draft in D minor before hearing it back or using any pitch or focus controls.

```js
setcpm(84/3)
bass: note("<d2 bb2 g2 a2 d2 f2 [g2 a2@2] d2>").s("triangle").gain(.35)
bells: note("<[f4 a4 c5] [bb4@2 f4] [g4 a4 d5] [cs5 a4 ~] [f4 a4 e5] [f4 a4 d5] [c5 b4 a4] [d4@2 ~]>").s("vibes").gain(.59)
keys: note("<[f3,a3] [d3,f3] [bb3,d4] [cs4,e4] [f3,a3] [a3,c4] [[bb3,d4] [cs4,e4]@2] [f3,a3]>").s("rhodes").gain(.28)
hats: s("hh hh hh hh hh hh").gain(.105)
```

I listened back. My vibes lasted too long. **Above the bass** and **Find one note** suggested a shorter attack and another key. I tried sine, electric piano and finally marimba for the upper line. I tried C, tested chord and melody separately and played my version over the source. I mistook most of the downbeats for chord attacks alone and took out melody notes there. I saved v2.

### Salt on the Sill

Before receiving any comparison I turned the exchange around. I wanted the short bell sounds to speak first, with the guitar picking up their last note or answering it on beat 3. I chose A minor in Studio. The 3/4 count came across with my sketch. I used A minor, F, D minor and E7 with a G♯ to lean toward A.

In the first take the guitar and piano kept striking at once, and I wanted to hear the higher repeat come out of silence. I softened the guitar, removed several piano strokes, let the bass drop out for the end of bar 4 and rested the hats in bars 4 and 8. The final guitar answer goes B–A. After listening through both versions I saved *Leave a breath before the high call* and checked every line after reopening v5.

```js
setcpm(84/3)
// Salt on the Sill
bells: note("<[e4 a4 ~] [c5 [b4 a4] ~] [a4 d5 ~] [b4 gs4 ~] [e5 a5 ~] [c6 [b5 a5] ~] [b5 [gs5 e5] ~] [a4@2 ~]>").s("marimba").gain(.76)
guitar: note("<~ [~ ~ [c4 e4]] [~ ~ f4] ~ [~ ~ c5] [~ ~ a4] [~ ~ [b4 gs4]] [~ ~ [b4 a4]]>").s("acgtr").gain(.24)
bass: note("<[a2@2 e3] [f2@2 c3] [d2@2 a2] [e2@2 ~] [a2@2 e3] [f2@2 c3] [e2@2 b2] [a2@2 ~]>").s("upright").gain(.33)
keys: note("<[c4,e4] [a3,c4] [f3,a3] [gs3,d4] [c4,e4] [a3,c4] [gs3,d4] [c4,e4]>").s("piano").struct("<[~ x x] [~ x ~] [~ x ~] [~ x ~] [~ x ~] [~ x ~] [x ~ ~] [x ~ ~]>").gain(.23)
hats: s("<[~ hh ~ hh ~ hh]!3 ~ [~ hh ~ hh ~ hh]!3 ~>").gain(.075)
```

### Separating pulse, rhythm and pitch

The recording's author confirmed the meter and tempo. Every melody entrance and length was right on my first attempt. Removing those notes made my revision worse. With that feedback I brought back my first rhythm. I tried D3 as a bass reference at both ends, selected D major and got every entrance back. The author compared it and found I had missed every bass pitch. I needed a clearer way to hear which of two nearby low pitches was closer.

I was given a second recording of just the same bass and keys. That narrower mix was substantial help. I kept the original grid. **Hear count over recording** gave me one bar of clicks and then the first two bars with the clicks continuing. I compared 3/4 with 6/8 at 56 dotted quarters a minute. Both lined up on the downbeat. The difference was the quieter pulses between those accents. The settings stayed at 3/4 when I closed the comparison.

I used **Low end**, a Pure tone and **Hear both an octave higher**. At the time I used **Build a chord** with a single note so I could skip the attack and listen for two beats. On **Together**, two neighboring tones made a wobble. I tried pitches on either side until it became less obvious. I heard A2 followed by G♯2 and F♯2. The first step down was a half step, the next a whole step. I tried A major. The author compared the two-part draft and found all 27 starts, seven of nine bass pitches and 12 of 18 keyboard pitches. My bass and keys both had extra rests where I had treated a fading sound as the end of the written note.

I learned which bars still differed. In the full mix I used a newer **Find one note** with length and **Skip the attack** directly available. The upper notes made the bass in bar 6 harder to hear. I tried repeating the previous D. I wrote longer notes on the keys and bass and brought the original melody rhythm into A major. I saved v4.

For v5 the author narrowed the search to bars 2, 6 and 7 for the melody, 4–7 for keys, and 7 for bass. In **Compare two guesses** I could hear the recording before each possibility or try both over it in turn. I kept A3 while listening to different voices around it. Over D in the bass the shift from F♯ to F natural made sense to me. I used that F in both the keys and the high line. I chose a high E bass note in bar 7. That was a poor octave choice. I could keep my candidate while another note moved, but moving to a new step cleared the first guess and closed the panel.

| Full recording | Melody pitches | Bass pitches | Keyboard pitches |
| --- | --- | --- | --- |
| v1 before aids | 7 of 20 | 1 of 9 | 3 of 18 |
| v2 after my own comparisons | 4 of 20 | 0 of 9 | 9 of 18, plus extra notes |
| v3 guided, original phrasing | 9 of 20 | 0 of 9 | 1 of 18 |
| v4 after the reduced mix | 14 of 20 | 8 of 9 | 13 of 18 |
| v5 with the problem bars identified | 19 of 20 | 7 of 9 | 16 of 18 |

Both v4 and v5 matched all 95 starts and written lengths. The 48 hats matched. Every remaining difference in v5 came in bar 7. This was a guided recovery on familiar music. I had the count and an answer I liked independently, but had needed a different mix, several aggregate comparisons and pointers to individual bars to approach the original.

## Shale Bay · Trying the comparisons without hints

I had just finished a waltz when I heard this recording for the first time. I used a fresh profile and turned the tutor off. I heard a similar pulse, an exposed high note late in the first bar, a busier climb and a release before the second half. I listened through both halves, repeated short sections and chose eight bars of 3/4 at 84 BPM. I saved my first complete draft before hearing it back, filtering, matching pitches or receiving any feedback.

```js
setcpm(84/3)
bass: note("<g2 fs2 e2 d2 c3 b2 [a2@2 d3] g2>").s("triangle").gain(.36)
bells: note("<[b4@2 d5] [a4 b4 d5] [e5 g5 a5] [fs5@2 ~] [e5 g5 e5] [d5 g5 d5] [a4 c5 a4] [g4@2 ~]>").s("vibes").gain(.54)
keys: note("<[b3,d4] [a3,d4] [g3,b3] [fs3,a3] [e3,g3] [g3,d4] [[c4,e4] [fs3,c4]@2] [b3,d4]>").s("piano").gain(.48)
hats: s("hh hh hh hh hh hh").gain(.1)
```

I tried the longer bass comparison from *Bottlelight* in Low end. I compared pitches on either side of my guess with Pure and **Together**, listening an octave higher. I also used **Compare two guesses** to hear two readings of the same ending and to try a different register. Above the bass, I used one beat for the exposed bell notes. I changed from vibes to marimba to get a shorter sound.

The bass under the overlapping notes still puzzled me. I tried separate drafts in F, G and D, played them over the source and kept my G reading. I moved my bar 5 chords up an octave, changed the melody over several bass notes and listened to both halves. I saved v2. These were my own choices with the tools available in Oak. I had no separate mix or clues about this piece.

### Second Tide

I played the long opening with its late attack, then split the late note into two short ones, D and E. I liked the way this made the first bar lean into the second. I used it again in bar 5 and tried F natural over F major in bar 6. The F♯ comes back over D7 and rises into G.

I listened all the way through. The guitar cut through sharply and the bass barely registered. I softened the guitar and moved its answer in bar 4. I gave the bass more attack with upright and changed the hat pattern on the repeat. I also kept the guitar silent through the closing D7 to hear that F♯ resolve. I played the full revision, named it *F natural on the return* and reopened Studio. My v5 code was intact.

```js
setcpm(84/3)
// Second Tide
lead: note("<[b4@2 [d5 e5]] [d5@2 ~] [g5 fs5 ~] [e5@2 ~] [b4@2 [d5 e5]] [f5 e5 ~] [d5 [c5 a4] fs4] [g4@2 ~]>").s("marimba").gain(.79)
answer: note("<~ [~ ~ [a4 b4]] [~ ~ d5] [~ ~ [c5 b4]] ~ [~ ~ [c5 b4]] ~ [~ ~ [a4 g4]]>").s("cleangtr").gain(.23)
keys: note("<[b3,d4] [a3,d4] [g3,b3] [g3,c4] [b3,d4] [a3,c4] [fs3,c4] [g3,b3]>").s("rhodes").struct("<[x ~ x] [x ~ ~] [x ~ ~] [x ~ ~] [x ~ x] [x ~ ~] [x ~ ~] [x ~ ~]>").gain(.39)
bass: note("<[g2@2 d3] fs2 [e2@2 b2] c3 [g2@2 d3] f2 [d2@2 d3] g2>").s("upright").gain(.38)
hats: s("<[hh hh hh hh hh hh]!3 ~ [hh ~ hh hh ~ hh] [hh ~ hh hh ~ hh] [hh ~ ~ hh ~ ~] ~>").gain(.064)
```

The author compared my original and my revised version after I finished *Second Tide*. Both had G major, the correct meter and tempo, and all 94 entrances and lengths including the 48 hats. Each draft matched only six of 19 melody pitches, seven of nine bass pitches and 11 of 18 keyboard pitches. Allowing octave changes took that last count to 12 of 18. The first and last bars matched completely. The first melody discrepancy came in bar 2 on beat 2. Bass differences came in bars 6 and 7. The keyboard started to differ in bar 4. In v1 I had the correct melody in bar 4 and its first note in bar 5. I had given up accurate notes when revising.

I could keep the pulse, describe the phrase and make my own piece without needing a cue. I had also convinced myself of several inaccurate readings. The comparisons let me test pitches I could imagine. I needed a way to locate my first disagreement with the recording and to keep track of the things I already had right.

## Full band from a blank page

I used two new local test profiles with Tutor off. I chose **Transcribe → No file? Try an Oak recording**. I listened to each recording in the browser, replayed sections of the mix and saved my own complete Strudel take before opening **By ear**. I did not read the music in the source files, measure the audio for pitches, reveal the written parts or ask for the correct key or count. The numbers below are Oak’s own checks of these two specific drafts.

| First draft | Matched entrances | Extra entrances | Exact pitches | Matched lengths |
| --- | --- | --- | --- | --- |
| Half Light · melody | 21 of 21 | 2 | 9 of 21 | 21 of 21 |
| Half Light · bass | 11 of 15 | 4 | 0 of 15 | 7 of 15 |
| Half Light · chords | 9 of 9 | 0 | 6 of 18 | 18 of 18 |
| Woodsmoke · melody | 21 of 22 | 0 | 8 of 22 | 17 of 22 |
| Woodsmoke · bass | 13 of 15 | 2 | 8 of 15 | 11 of 15 |
| Woodsmoke · chords | 9 of 9 | 0 | 14 of 18 | 18 of 18 |

Both drum parts matched. The chord entrance count treats two notes played together as one attack.

### Half Light

I heard eight bars with a short bell-like melody, plucked chords, a ticking hat and a lower line I thought struck twice per bar. My count was right and my choice of key was wrong. In **Starts only** I heard the extra notes I had put on the downbeat in bars 1 and 5. The bass also came in a beat later than I expected in the first bar. I used the taps to get the first rhythm back before trying pitches.

**What matches so far?** distinguished getting the shape from getting the pitches. My melody moved the right way on 15 of 20 changes. My bass moved the right way on only two of 14. **Solo then ensemble** taught me which sound to keep listening to. With **Source then mine** and the two-beat replay I could hear a half-step pull at the end. I listened to where the middle and end came to rest and set a new minor key. **Check my key** confirmed my choice.

At 1280 × 800 I originally lost sight of the code each time I checked a change. On the updated page I could see **By ear** beside Strudel. **Select in draft** highlighted one pitch and kept the length marker in place when I replaced it. Hearing each voice separately on **Lower voice** and **Upper voice** made the biggest difference to the chords. I could keep a note that was right even if it had changed places with the other one in my draft. The wording about which note to move was confusing on this first run.

I saved v5 after listening to both halves. With repeated checks the 21 melody notes, 15 bass notes and 18 chord notes all matched in start, pitch and length. That was assisted work.

### Between Windows

I opened the transcription in Studio. In **Write an answer** I heard the last two bars, then my whole transcription. Starting blank kept the musical settings. Undo restored the exact source. I chose **Clear just melody** and **Make room for my part**. The editor selected the rest in the melody and left the backing in place.

I reversed the idea at the opening. I waited before entering and let the next note settle. I repeated my idea in bar 5 with two more attacks. I wanted the very end to leave some light coming through. **Try chords** let me hear the last two bars with two different endings before editing. I chose C over an E bass. I added a rest before the last bar, wrote a small G–F♯–E answer and turned down the guitar. This was my new line.

```js
melody: note("<[~ b4 g4@2] [a4 b4 d5 ~] [fs5@2 e5 [d5 a4]] [g4 ~ b4 d5] [~ b4 g4 [fs4 g4]] [e4@2 g4 a4] [b4@2 a4 ~] [e4@2 [g4 fs4] e4]>").s("marimba").gain(.79)
```

I used **Transcription then answer**, listened to the full revision and saved my explanation with v4. On the updated page my words and code both survived a reload. **Try chords** named the retained bass and showed C/E. I tried another ending and followed **See chord tones**. I had to scroll below the roll to find the advice.

**Select A4 in Strudel** let me try G instead of A on the first beat of bar 2. That improved the strong-beat chord count from 12 to 13 of 14. **Before then after** convinced me I preferred the note I had written. Repeating G in the new bar felt static. I wanted the line to pass through A on its way to B. I undid both experiments and checked the exact v4 again after reloading.

### Woodsmoke

I chose this title and **New blank take**. I got the key and meter right independently, with the advantage of just having heard another piece in the same key and meter. I caught the long note in bar 4. I thought I heard a rising opening. I had followed a lower chord voice, and heard the upper line descend as soon as I listened to it alone. My first melody got 12 of 21 directions right.

I located a missing melody attack in bar 6 with **Starts only** and **Find nearby in draft**. I used **Jumps** and the comparison starting on the same pitch. I shortened two held notes to leave a little silence before the next entrance. When a length was wrong, **Select in draft** still selected just the note name. This time the guidance explained when my upper note matched the recording’s lower voice. I used solo on each voice.

I saved v2 with all 22 melody notes, 15 bass notes and 18 chord notes matching in start, pitch and length, and heard both halves. I had learned how to repair a transcription. I still needed practice picking out the right voice before a check told me which note was wrong.

### Follow a melody

From **Practice** I opened a short exercise with a blank editor. I kept two first takes in each round before using the comparison. I listened to the actual browser output. I did not open **Show the three notes**. These were AI listening trials with no human singer.

In the first round I used the home reference to check the piano’s landing. I wrote a descending broken chord. The band used a bright vibraphone in a different octave. Without another reference I put in a larger first drop and ended at home. The exposed line was right. The band ended more like a question than I had heard. The smaller-jump cue and **Compare on piano** helped me revise it in one try using the keyboard and Cmd+Enter. Both lines then matched in the right octave.

In the fresh band-first round I chose A4 as a reference. I heard a piano leap down and turn up. I tried two versions before keeping one. I chose F♯5 as my next reference and thought the changed vibraphone line also turned up. Both first pitches were too low. This time two of the higher melody’s notes were above the reference list, which stopped at B5. Even after hearing the piano comparison I mistook the direction at the end. I reached a match on attempts six and seven by narrowing the possibilities with feedback about the size of the jump. I would like to hear both versions down an octave and then go back to the original register.

Both first takes, both revisions and my own comments were there when I reopened the rounds. The distinction mattered to me. A correct revision after several clues says little about what I will hear independently on a new recording.

### Returning to Shale Bay with a new performance

I chose the title in **Transcribe** and listened to the new full mix. I had already heard this piece, written my own response and received the author’s counts and locations of disagreements. I copied my earlier v2 unchanged into the blank editor and saved it as the first version of this project. The in-app check agreed with the independent counts above. I kept all my rhythms and resisted the urge to change key again.

**Jumps** pointed me to bar 2. I chose **All bars** and **Solo**, listened to the whole melody and rewrote the middle six bars together. I could remember the line across the bar boundaries, especially the leap up and the quieter motion back down. I went from six to 17 of 19 melody pitches and from 14 to 18 of 18 directions in that one pass. I used **Source then mine** and **Select in draft** on two pitches still off in bar 6.

The bass had just two pitches to fix. Here a short replay was much more useful. I heard a repeated attack where I had written a change of pitch. On the chords I kept the pitch the screen told me I had right, tried a new upper note and heard both versions. Then I listened to all eight bars of the upper voice and all eight bars of the lower one. I wrote the remaining changes together.

I checked all parts and saved the assisted v2. All 19 melody notes, nine bass notes and 18 chord notes matched in pitch, start and length. The 48 hats matched. I heard bar 6 with **v1 then mine** and **Solo then ensemble**, then listened to all eight bars with my draft and the new recording together. I never opened the written answers.

When I have a steady rhythm but many pitches to fix, I would like to hear the entire part without losing the comparison at my current bar. When only a couple of notes differ, I want to stay on that bar.

### Following a fresh melody before asking for help

I returned to the same **Follow a melody** history after the listening controls changed. My earlier work was intact. I kept two takes for each new round before checking. In all four I heard the band first, listened to my own typed options, and used neither **Hear home** nor a reference before keeping the two lines. I had heard the exercise format before. The new music was unfamiliar. I did not reveal the written notes.

| Round | What I kept before checking | Revisions to match, band then solo |
| --- | --- | --- |
| 3 | The guitar’s first note was right. I exaggerated the next leap. I heard a turn in the exposed piano where it kept going. | 1 and 1 |
| 4 | I got the piano exactly. The example on the page happened to contain those three pitches, so I cannot count this as an unprompted success. I misheard both directions on the high vibraphone. | 2 and 0 |
| 5 | The example now repeated one pitch. I missed the first notes in both the piano over the band and the exposed vibraphone. | 3 and 1 |
| 6 | I kept both first notes and both middle notes correctly in their octaves. My first piano draft had the right ending too. I tried several ideas and kept too large a leap. I mistook the tiny change at the end of the vibraphone line for a repeat. | 1 and 2 |

**Just this jump** and **Compare both an octave lower** together made the piano’s rising end clear in round 3. **Melody then mine on piano** made the order clear before I played it. I could see both results and use **Revisit the band**. In rounds 4 and 5 I used **Hear home** after checking. In round 6 I listened to the final two notes, tried a whole step on the solo line and used the smaller-jump cue to try a half step.

Hearing a pair helped me focus on what to change. Direction and distance hints also let me narrow an answer through retries. I needed both kinds of help. I have stronger evidence for carrying a short rhythmic idea into my own music than for naming unfamiliar pitches reliably in a band. The last round showed progress on the opening two notes in one case. A different instrument could still throw me off.

### A piano answers after the bell

I took the revised band take from round 4 to **Answer this line in Studio** with the optional three-step goal. My two-bar sketch started with the same phrase in both bars. **Hear call** and **Select my reply** gave me a way into the code. I came in half a beat late and brought the answer down. I heard the reply separately and both bars together.

I named the first answer and followed the second goal’s invitation to try another ending. I changed the last two notes to G and C. In **Compare** I heard that take and my earlier B and A ending at matched loudness. The C repeated the next call’s opening when the music looped. I preferred landing on A. I shortened it and listened for two cycles. The vibes still rang out. Answering on piano made it much easier to tell the two voices apart.

```js
const melodyReply = note("[~ e5] [d5 b4] [a4 ~]").s("piano")
```

At first I used a comment and a version name to remember why. I saved v7. On the updated page I used **Save and explain my choice** to name v8 *A piano answers after the bell*. I wrote, “I gave the bells half a beat to ring before the piano came in. I kept B stepping to A because the other ending repeated the next call’s first note.” After a reload, **Versions → Read note** showed the same words. Opening v7 and v8 restored the same code I had saved before adding the note. **Hear reply** played the piano line. I left the goal at two of three steps. I could describe the rhythm from memory but did not physically tap it.

## U17.L02 · One lift, two ways to write it

I used two temporary profiles seeded through U17.L01 with the tutor off. On the first I worked through the lesson from the beginning. I heard the full 13-bar example, predicted the opening note of the raised chorus, found the corresponding minor chord and counted the rise in half steps. I identified the smaller lift after listening to both cards. I moved the tune’s key plan after `arrange()` and played the raised section. The graded edits passed.

### Only the second chorus

I listened to all 12 bars of **Today’s code** in Make. The two choruses were still at the same height. I chose **Try writing by ear → Rest in melChorus → Only bars 9–12**. I heard the four bars with **Hear original part alone** and replaced the selected rest in `mel2Chorus`. I could remember the tune from earlier steps and could see the other chorus beside it. This was practice recalling and editing familiar music.

I gave the melody and bass eight bars in C and four in D and moved the last four chords up a whole step. The checklist said **Brief met**. I liked a variation descending through two quick notes into the last beat. That changed the last line to `[7 ~ [6 5] 4]`. The checklist correctly said the tune was no longer the same. The initial ear prompt had suggested changing a detail. The updated prompt asked me to check the part against the lesson.

**Open first draft** restored the original. **Open ear draft** restored my altered ending and left the first occurrence intact. Both drafts survived a reload. I wanted to keep the lift and still add something of my own. I restored the tune and saved the strings for the last four bars.

```js
pad: note("<~!8 [a3,fs4] [a3,e4] [b3,d4] [b3,g4]>").s("strings").gain(.32)
```

I could barely distinguish the strings at first. I used **Solo Pad**, brought them up from 0.18 to 0.32 and played the chorus with the band. The required check and all three optional ideas passed. **With today** played the lifted chorus at bar 45 in the longer song. **Open sketch in Studio** restored my score as *Strings open the last chorus* v1. The recap described held chords in the verse and both choruses. My own pad was silent for the first eight bars of the lesson. I did not verify how those silent bars sounded in the longer song.

### Both choruses together

On a second profile I skipped the optional earlier steps, repeated the two graded edits and chose **All appearances**. The prompt named the two ranges. I picked bars 9–12, listened to the original alone and deliberately moved my cursor away. **Select my part** put the selection back on the rest in `melChorus`. I could try my variation in both choruses while keeping the lift.

```js
const melChorus = n("<[4 ~ [4 5] 7] [6 4 1 ~] [5 ~ 5 7] [7 ~ [6 5] 4]>")
```

I tucked two notes into the first bar, aimed at the top note earlier and used my falling ending. I heard the new phrase in both ranges through **Section to hear**. The second sounded higher and the brief passed. The first and ear drafts opened with their own music intact. I left this as a draft.

The ear previews played the written parts. Main **Play** added the lesson drums. The statement “It repeats every 12 bars” took a moment to parse. The arrangement lasts 12 bars, with my same phrase appearing twice inside it.

## Three silver keys · Rhythm before pitch

I chose **Practice → Listening room → Write by ear → Three silver keys → New take from blank**. This was a fresh second take with the tutor off. The title, key and tempo were visible. I kept the full band at the written speed. I never opened the starting line, opening cue, hint, solution, one-bar practice or solo.

1. I heard the recording twice. I tried the starts on one repeated note with rests for the empty beats. **Check rhythm only** matched the first time and pointed me to the direction of the next note. The rhythm stayed available while I edited the pitches.
2. I made a first pitch guess by comparing my line with the band. Before the first full check, I changed my mind after trying three reference keys with **Vibraphone (part)**. My first checked note was still too low.
3. I used the correction and listened in context. My next check identified the last leap as the remaining issue. **Select in draft** let me replace just that pitch. I tried two intermediate pitches and more reference keys. The fifth full check matched. **Check holds and rests** confirmed the durations too. The app distinguished my unaided rhythm draft from the guided pitch match.
4. I tried the requested lower octave on just the highest note. **Play both** helped me hear the direction change. Two different comparisons were on screen. The first compared my draft with the eventual match. The second compared my matched line with my reply. Until I worked this out, I thought I was being sent to the wrong bar.

I then tried an answer of my own. I kept the four attacks, climbed a broken D chord and dropped to B3. That note got lost against the backbeat for me. I brought the last pitch up to D4. This made the reply end where it started.

```js
note("<[d4 fs4 ~ ~] [a4 ~ d4 ~]>").s("vibes")
```

I explained my choice and saved both parts. The first Studio opening failed on a stale module in the isolated development server. After a fresh frontend start I found v1 intact, played all four bars and read my explanation and the record of listening aids under **Versions → Read note**.

## A two-bar phrase with and without the tutor

### At the garden gate

I used a fresh temporary profile and a local scripted tutor. The server confirmed no model was called. I chose **New take from blank** for an unfamiliar guitar part. I heard the full band twice at 82 BPM, tried one reference note on clean guitar and played my own two bars before checking. The opening was too high.

I chose solo and three-quarter speed, then **Compare first notes**. The piano repeated the recorded note, then mine. **Draft a tutor question** focused the question box. The default asked about a leap. Since my problem was the entrance, I rewrote it to ask how to compare the guitar with one familiar note over a lower sound. Opening and editing sent nothing. I pressed Send once. The request to the local fake contained a thread, a type and the question I had written. It included neither my exercise nor my recording or code.

**Back to my music** restored keyboard focus to the button that opened the tutor. My original draft and the same bar and beat feedback were still there. I heard the guitar alone at 62 BPM. The first-note pair helped me bracket the entrance and **Compare this jump** helped with the next attack. I matched the notes and starts on my fourth full check, then confirmed the lengths. The fake answer tested the mechanics of asking. I cannot judge real tutoring from it.

I brought back the band at its original speed and raised the second bar by one scale step as suggested. I disliked repeating A across the bar line. I tried a high entry and two quick notes leading into that A. I kept the second bar and the return to E. Studio v1 preserved my explanation and distinguished my initial reference note from the solo, slower speed, correction and pitch comparison I had added later.

```js
note("<[e5 c5 ~ [d5 b4]] [a4 c5 ~ e5]>").s("cleangtr")
```

### A question on the keys

I turned the tutor off. All three available *Jump and turn* takes were in the same key as the guitar. I left them unheard and chose this unfamiliar piano phrase in F major at 103 BPM instead. I kept the full band and original speed throughout. I used no reference, opening cue or hint before my first check.

I wrote three drafts before checking. The first two explored whether the snare was hiding a piano attack. I kept the busier one. It had all six wanted starts and two extra notes. Comparing it with my eventual match, only one of six pitches at the wanted starts was right. My first played draft and the one I submitted for the first check were different. Studio kept the first played draft in its comparison.

After the pitch miss, **Check rhythm only** was unavailable until I edited and replayed the line. The rhythm comparison then identified one of the snare hits where I had imagined another note. The two-note comparisons helped me keep the earlier pitch fixed and change the size of the next leap. I matched the piece on the fifth full check and confirmed the holds. This was an assisted recovery.

I kept the question and tried an answer ending in D. With two quick notes on beat three, the last note was landing with the snare. I tried bringing the D forward half a beat and leaving beat four empty. The prompt about the “and” of three put words to the sound I liked. I saved this second bar and my reason in Studio.

```js
note("[d5 ~ [f5 d5] ~]").s("piano")
```

### Jump and turn · Two possible answers

I used a fresh build and another throwaway profile with Tutor off. I heard the previously unplayed two-bar part with its band at 99 BPM. I entered all six starts correctly without aids but missed the opening pitch. This time **Check rhythm only** worked immediately after the full check. It confirmed the rhythm and kept the pitch feedback and **Compare first notes** button in view. I matched on the third full check with the help of the two piano comparisons and the direction cues.

The directed variation gave me an immediate idea. I reversed the three notes in the second bar and listened. I also wanted the original bell sound to hang in the air before a different player came in. I waited one beat, entered on clean guitar and let a high E fall back to B.

```js
note("<[~ e4 [g4 b4] ~] [a4 [e5 d5] c5 b4]>").s("cleangtr")
```

On the updated page I picked **Follow my own idea** for this answer, played both parts and chose **Keep A and try B**. I used **Try this variation** to make a guitar version of the prescribed reversal in B. I wrote different reasons for the two replies and listened through **A then B · solo**. My A ended on the same note that started B. With no pause it was easy to miss the join. The writing prompt followed my last choice of mode as I switched between drafts. I wanted each reply to remember its own purpose.

I closed the Listening room while editing B. Reopening it and selecting the title brought me back to B. I played it against the original and checked its reason. I switched to A, played the pair again and saw A’s own reason. Both replies had survived. I sent A to Studio. The saved version had my delayed guitar answer and its explanation. Hearing the bass through that opening rest convinced me to choose it.

### Returning to A question on the keys

I chose a fresh third take from blank in a new profile with the tutor off. I already knew the setting, key and tempo from the second take. The new rhythm included two quick notes on the second beat of each bar. My first attempt caught all eight starts with the band. After the first miss I used the rhythm check, pitch comparisons, solo piano and correction cues. My fifth full check matched. I checked the lengths separately.

In A, **Try this variation** asked for a landing on D and a new rhythm in the last two beats of bar 2. First I changed only the pitch. The feedback acknowledged the D and suggested moving a strike. I brought the last note forward by half a beat. This time Oak named the new landing on the “and” of three and asked about the space it left. I could answer that from listening. The note arrived half a beat before the last snare hit, then left the whole final beat free.

I kept A and tried **Follow my own idea** in B. I wanted to keep the pair of quick notes while making the answer climb instead of fall. I played this lower guitar line.

```js
note("<[~ [f3 a3] ~ c4] [~ [d4 f4] a4@2]>").s("cleangtr")
```

The question about the space at the beginning made me listen for the low instrument I had left exposed. I wrote, “I let the bass speak first and brought the guitar in on beat two. The low answer moves up while the call falls. The long final A helps me hear F major again.”

I heard **A then B · solo**. This time there was a clear pause and the message “One quiet bar · B comes next”. Each draft kept its own writing prompt, code and explanation. After a reload, selecting the unit brought back B. I checked the modes again, played B with the original and opened the saved pair in Studio. The guitar and its explanation were there in v1. Switching drafts still required another full playback to read my saved reason.

### Checking the U17 strings in the full arrangement

I reopened my earlier U17 song. **How it grew** now identified the held chords only in the chorus at bar 45. I soloed **Held chords** in the sections starting at bars 13 and 45. I heard silence in the first and strings in the second. To check the lesson completion screen, I used a copy of the isolated profile and resaved exactly the same score. **Your song grew** identified the correct chorus, marked the earlier held chords silent and suggested listening for the entrance at bar 45.

## From rhythm changes to my own AABA

With Tutor off I heard the vibes vanish for the bridge in **J4.L03**. **Loop B · bar 17** repeats one bar. Selecting B in the roll gave me all eight. I used **Try writing by ear → Tempo only** for *Night Landing*. The changes and syntax were fresh in memory. I wrote my own riff, dropped it for the bridge and changed the last two bars on its return. I heard all 32 bars. My lighter ride stood out after I muted **Drums (Oak)**. The first build missed the length until I repeated the shared `arrange` inline or added melody. Renaming `hookEnd` to `hook3` alone changed the map from A A B C to A A B A.

**Try this unit’s listening challenge** opened **Compare takes**. I chose the wrong chord. In **Write by ear → Back before midnight** I knew take 1 and started take 2 from blank. I heard it twice with the band and once solo. My pitches matched but the fast note came early in each bar. A timing cue helped me delay that turn. My guided match led to a new reply. I dipped half a step into bar 3 and leapt back up. I left the last A wanting to rise. I heard both in order and saved both with my reason.

### JC3 · Last Bell

**Course** went from J4 to J5. The tree’s **What’s next** led to JC2 after J4.L04 and to JC3 on a separate profile seeded for that project. **Jazz-soul → Changes only** asked me to sing over the opening chords. I got a code error. The two chord constants had no player. I wrote bass, electric piano and cymbals and listened before inventing a tune. Oak gave me the changes, tempo and brief. I never opened or played the model.

My riff enters on beat two and approaches D with a quick C♯. I dropped the reply an octave so the next phrase would stand out. The bridge trades that riff for a rising line, starting each new harmony a half step lower than the last. Oak credited all four guide tones and found no bar shared with the model.

I reopened the draft between sessions. I heard the whole piece and looped the last eight bars. Over the same final chord I tried `[c5 d5 a4 ~]` and `[bb4@3 ~]`. Both earned 7/7 and **It ends on purpose**. The first leaves a tug toward B♭ across the gap. I preferred a long B♭ for a track that stops here. I added a walking bass and heavier drums to lift the bridge, then thinned the rhythm on the way home.

I recorded *Last Bell* and released it to Side B, track 3. I heard all 32 bars in the downloaded recording, including the final drop in drums. My line survived in the liner notes. “A natural asks for another turn. I held B♭ as the drums fell away.”

The first check counted the missing bridge melody against **Session 1 · A sections**, though I could continue. The last check called the bridge the last section despite showing the returning A. It also suggested ending a part early at a section boundary. My melody already rested for two beats before the return and one beat after it.

### Trying the revised lesson and first session

In **J4.L03** both my shared `arrange` and the name `hookEnd` now gave me 32 bars and A A B A. Repeating A just in the bass failed the check and pointed directly to the bridge entrance. I restored the line and passed. The new **Drums by Oak** started with a jazz groove. Switching to Pop or Off stopped playback until I pressed Play again. Off left my own ride audible. I saved, opened in Studio and heard the same ride with Band set to None. My code, key, meter and length survived.

I used the new **Next** link in **Course** on a fresh JC3 profile. **Changes only** now played eight bars on Rhodes. I listened to Oak’s example and the chords alone, then played a new descending guitar riff. Leaving the bridge melody empty earned 3/3 for session one and 5/7 overall. Removing just the opening melody dropped my session to 2/3 with a clapping suggestion. Restoring it brought back full credit. Oak named my two-bar ending and explained its optional one-bar check. I heard and earned that suggestion by changing only the last bar, then chose the two-bar ending so the guitar could lean on A before the last B♭. The next session reopened my exact draft. On another fresh start I found **A chords playing** at bars 1–8 and heard four bars of pulse with beat one accented.

### Hearing three sound changes at 820 × 760

I used **Write by ear** with Tutor off. I checked the notes or hits first, then opened **Get a hint** in each challenge and listened to the same note with one setting and with four settings. All three matches were guided. I used no solution reveal.

* In **A wall behind the guitar** I first had the pairs too low. Pitch comparison and solo helped. The reverb example made the tail clear. I swapped the settings in my reply and delayed the second note so I could hear it trail through the gap.
* In **Cut through the bass** I heard the pitches in solo. I matched the bright and muffled beats after hearing the cutoff examples. In my answer the brighter low notes actually made the bass harder for me to hear at the beginning.
* In **Find the heavy ticks** I got the hit times from hearing the hats. The tip about keeping a gain value for the rest helped me place the accents. Moving them one sounding tick later made the gap feel longer.

The reverb hint initially opened entirely below the visible drawer. Once I scrolled, the hint, wrapped code and check fit together. I wanted a direct comparison between four values in one bar and two values in angle brackets, one for each bar.

## Unfamiliar recordings from blank Strudel

### Thimble

I tried these recordings for the first time with the tutor off. I listened through and replayed short excerpts. I used no pitch extraction or written solution. These are AI listening trials.

For the first duet I guessed meter, tempo and key and wrote both parts in a separate text draft before asking for feedback. I pressed **Check my count** while Oak’s editor was still blank. The grid matched. I entered that same draft, saved v1, then checked my key and notes. All 12 melody entrances and pitches matched and 11 lengths did. The bass was harder to hear. I wrote six starts out of 13 with four exact pitches and three correct lengths.

I listened twice to the bass alone, followed which notes came back and rewrote it. The melody cue helped me release the last note earlier. All 25 starts, pitches and lengths matched on v2. **Before self-check** correctly said there had been no saved take at that point. **What matches so far?** compared the first saved part with my revision. In **v1 then mine** I heard my long low note give way to three distinct plucks.

### Orchard Glass

I saved a complete first take of the second, unfamiliar recording before opening the checks. The meter, tempo and key matched. I caught the late opening and the return halfway through. The guitar matched 21 of 22 starts, 18 exact pitches and 20 lengths. I caught all 64 drum attacks and sounds. I was much less sure of the lower parts. Bass matched 11 of 15 starts, four pitches and seven lengths. Chords matched eight of nine starts, nine of 18 exact pitches and six lengths.

**Solo**, **Source then mine**, the whole melody and the checks helped me reach 21 melody pitches and 12 bass pitches on v2. **Follow the bass** played bar 3 alone, under quiet backing and again with the full band. On the middle pass I could hear the second low attack against the guitar. It was harder in the full mix. I used the same sequence in bars 4 and 7. A note I thought moved actually repeated under the moving tune. I followed the lower chord voice, then heard each voice across all eight bars. It helped to notice how long one stayed still as the other changed.

The guided v3 passed all four checks. Oak counted 22 melody notes, 15 bass notes and 18 chord pitches at the right starts and lengths, plus all 64 drum sounds and attacks. Accents still needed my judgment.

**Write in Studio → Clear just melody** kept the other parts and selected the rest for me. I wrote *One Beat Late*, keeping the offbeat entrance and turning the first leap downward. I played my eight-bar answer and tried a second ending. The guitar first landed on C with the band. Instead I let the bass arrive first, then played A one beat later. **Hear just the last two bars → Transcription then answer** helped me choose. I switched to vibes so the last note would ring. I listened through and saved my reason. After reload I found the exact score and my note in **Your answer · v4**. My original transcription remained in Studio v1.

### Mica · Bass first

I listened to the full duet without any isolated parts. From memory I expected roughly ten bass attacks. I replayed the mix and saved nine in v1 before writing the upper part in v2. My pulse matched, but I grouped the beats in pairs. The count cue helped me regroup the same notes into threes instead. This changed the bass check from 3/9 starts to 9/9 and the melody from 7/20 to 17/20 without changing the sound. The first score understated what I actually heard in time. I had guessed the wrong key and missed every bass pitch.

I followed the isolated lines, checked my new home note, compared the final bar and used the cue about when to lift a held note. Guided v3 matched all nine bass notes and 20 melody notes for pitch, start and length.

### Low Tide · Marking bass attacks

I replayed excerpts of the full mix. My first saved take had the right meter, tempo and key and 96/96 drum sounds and starts. Bass scored 16/23 starts plus eight extra, six exact pitches and 12 lengths. The much louder horn also proved hard to place. I got 20/42 starts, two exact pitches and four lengths. Chords had eight of nine starts, eight exact pitches and two correct lengths out of 18.

**Compare first notes** made my octave error obvious. In **Low end → Tap a rhythm**, I tried the first two bars using simulated Space presses at my estimated timings. This tests the controls and my musical choices. It cannot establish how forgiving the timing feels in human hands. An early attempt caught nothing. I waited one bar for the count, one to listen, then tapped when the recording fell silent. I moved starts on the grid and heard my taps with the low part. **Write my rhythm in Strudel** protected the bass line I already had. It suggested copying one bar. I had to select the text myself in the test browser. I used `@` to turn the repeated note and rests into held bass notes.

**Follow the bass** across bars 1–2 helped me place the low attacks under the horn. The quiet backing was the most useful pass. I used correction cues and applied my edits to the returning phrase. My guided v2 scored 20/23 bass starts, four extra, 16 exact pitches and 18 lengths. This was a targeted repair. I left the rest of the track unfinished.

### Linen · Can I hear just the first two low notes?

I chose an unplayed piece and kept Tutor off. I listened through, looped the first two bars of the full mix and tried my own upright bass in Strudel. I played eight short attempts. I started too low, went too high, reversed direction and tried a closer interval. I saved just two notes before using any checks. I used no filters, tuning notes, solos or pitch readouts.

**Listen for → First two pitches** confirmed both notes including register. The smaller question made it easier to commit without hearing the whole line. **Try the rhythm** sounded like a check on those same two notes. My two attacks were right but the check pointed to a missing third. I heard four taps then my two. A cue about checking the entire rhythm next would have helped.

The key, meter and pulse matched. With that feedback and the first bar’s rhythm, I wrote both lines from the full mix and matched 14/15 bass pitches, 10/10 melody pitches and all starts. One pitch cue and one release cue got both parts to a complete match on v2.

In Studio I kept the bass and let the piano answer with two quick notes on the second beat. My first ending held E and sounded like a question. I held the high note longer in bar 2, repeated the opening gesture in the last bar and landed on C with the bass. I heard the transcription and reply in sequence and saved *Folded in Two* with my reason.

```js
melody: note("<[~ [g4 e4] d4 c4] [a4@2 g4 f4] [~ [b4 g4] f4 d4] [~ [g4 e4] c4@2]>").s("piano").gain(.6)
```

### Clover · Checking the same two starts

On a fresh build I confirmed Tutor was off and chose another unplayed duet. I replayed the full mix and tried five of my own bass references in Strudel. The two pitches I saved were wrong. I used **Compare first notes**, heard the piano pairs and tried lower and higher alternatives until both pitches matched.

**Check first two starts** then confirmed my spacing. **Source then mine** played two taps twice. I deliberately moved the second attack a beat late and heard the longer gap in my replay. I fixed it and added a third strike. **Work on the whole rhythm** made the switch to four bars explicit. The first missing sound now belonged to bar 2. I saved the opening bar and stopped there.

On two blank takes the app returned to 4/4 after marking bar 1, selecting 3/4 and immediately filling the tempo and key. Choosing 3/4 again worked. With pauses of 110 or 380 ms and ordinary typing speed I could not reproduce it.

After the fix I repeated the fast entry on a fresh profile, saved immediately and reloaded. My 3/4, 108 BPM and G major settings stayed in place. A second fresh profile retained 6/8, 96 BPM and D minor. Both kept the first beat and my short Strudel draft. I chose these settings to test saving.

### Bell Rope and Ink Blue · Two bass notes and a longer answer

With the tutor off, the reviewer heard Bell Rope in 2/4 at 84 BPM. A2 at the opening was right. The next note, E3, was too high. Both starts were on time. *Compare this jump* helped with the pitch, but the four comparison taps sounded like one syncopated phrase. The comparison now leaves one whole bar of silence between source and draft and names the next pair on screen.

On Ink Blue, in 3/4 at 102 BPM, the reviewer initially tried G2 and F2 on successive downbeats. Both pitches were wrong and the second attack came late. A piano comparison and a lower C2 reference led to E♭2 and B♭2. The reviewer could distinguish the pairs, hear a deliberately early entrance on beat two and move it to beat three. The saved v2 opened in Studio with the right meter and tempo.

The reviewer wrote a six-bar two-hand answer from blank. Ending G–F–D over B♭ felt open. In *Last drop* the D led into a held E♭ in both hands for a definite rest. The saved v4 included that explanation and preserved v1 through v3. Comparing just the endings exposed silence when a short transcription occupied only the first two bars of a longer project. Studio now identifies the final sounding bars of each draft separately.

### Linnet · Trying a different accent

On an unfamiliar 7/8 recording the reviewer used a blank editor with the tutor off. They counted 77, wrote one bar for piano and bass, then answered it with three bars and a rest. Both comparisons played music. They also made the reviewer wait through an extra five seconds of piano decay at each end. The short comparison now skips empty final bars. The student also wanted to try 3+2+2 against 2+2+3 before deciding which pulse to keep.

After the changes they found **Hear count over recording** and **Try a grouping** unaided. They heard 2+2+3 with the plucked line and preferred 3+2+2 against the bass. This was an interpretation. They didn’t check the pitches or tempo against the answer key. The recording kept their notes, 77 BPM and 3+2+2 on reload. Studio opened with the same count. The comparison played bar 1 against bars 2–3 without the extra wait.

The first answer, *Three steps out*, ended on F♯ over E. In *Three steps home*, F♯ became a quick lead-in to E. Reopening v1, v2 and v3 restored the exact Strudel in each. The source link still opened the original recording and draft. A disappearing count button had left Save without keyboard focus. A separate keyboard retest used the count, saved immediately and recovered the grouping in both Transcribe and Studio.

### Red Clay and Tulip · Getting the first pitch and the release

The reviewer started *Red Clay* in a blank Strudel editor, listened to the full mix and saved before using musical aids. At 76 BPM in 2/4, all 10 starts matched, as did eight holds and six of nine changes of direction. Only two pitches were exact. The count comparison made it easier to hear a note halfway through the beat.

**Compare first notes** and **Source then mine** suggested moving the whole phrase down a tone. The second version matched five pitches and lost two of the original matches. **Hear whole melody** and shorter comparisons took the count to eight and then ten. In v5 the pitches matched but the last note rang too long. Hearing where to lift on the “and” of 2 led to `[g4@3 ~]`. All pitches, entrances and lengths matched in v6.

On an unfamiliar *Tulip*, two full listens suggested 6/8. The reviewer first entered 198, counting every eighth. The grid explained the beat unit, so they changed the tempo to 66 before saving. The first take had all 14 entrances, 13 lengths, 12 of 13 directions and three exact pitches. They used no pitch hint, solo, written score or tutor before that save. Oak’s beat-unit explanation helped with tempo.

After comparing the first notes, the opening D worked. Two other notes that had been right changed. The successive takes matched 3, 3, 7, 11, 14 and 14 pitches. In v5 the last remaining issue was a hold. Counting “1 la li 2 la li” and lifting at “2 li” led to `[d4@5 ~]` and all 14 matching lengths. Neither recording required opening the written score.

The reviewer wanted to hear v5 against v6, because v1 had several pitch differences that obscured the last change. **Compare edits with** now offers earlier saved takes. The original and first checked part keep their own count and key. Other versions keep Strudel text only, so the control identifies the current key and count used for playback. **Hear just the hold** isolates one note against quiet ticks. The tempo field also explains which beats to enter before the learner marks the downbeat.

### Tulip · Does a length change survive the handoff?

With the tutor off, the reviewer compared v5 and v6 on bar 4. They heard the difference and the editor still held v6. The review showed 13 lengths becoming 14, with all 14 pitches retained. They shortened the G in bar 2 and heard the sound for three ticks against one. Changing `g4 ~@2` to `g4@3` restored the length. On the final note they heard five ticks and a rest against six sounding ticks and restored `[d4@5 ~]`. These were repairs on familiar material. The old selection covered only `g4`. For a short note next to rests, **Select note and rest** now includes those rests in the same group.

In Studio the reviewer answered the climbing opening D with a descent from A. The four-bar 6/8 reply *Half a breath* ended on `[d5 ~@5]`. *Across the beat* changed only that closing length to `[d5@4 ~@2]`. The Strudel and the explanation both survived reopening the sketch.

> I held the last high D for four ticks instead of one. It now rings across the second beat, with two quiet ticks to breathe before the opening returns.

### Stockbridge and Wicklow · One pitch to move a melody

Two freshly generated WAV files came from outside Oak’s exercise bank. Each had a high line, a low line and a quiet pulse. The student reviewer heard the mixes without the generation scripts, note lists or a tutor. They typed Strudel from scratch and saved each guess before feedback. Here “hold” is measured on the written grid. The recordings shorten notes slightly for articulation.

| Study | First independent take | First use of pitch help | Recheck after balancing |
|---|---|---|---|
| Stockbridge · 4/4 at 96 | 11 of 11 starts and lengths, 9 of 10 directions, 3 exact pitches | First nine pitches a whole step low, no exact pitches | 10 of 11 pitches, different direction into the last note |
| Wicklow · 3/4 at 88 | All 10 starts, lengths and pitches relative to the first, the whole line three half steps low | No exact pitches, all 9 directions | All 10 pitches, lengths and starts |

The reviewer had trouble hearing the reference tone in **Together**. On the first beat of these files the recording was about 9.6 dB above the Pure reference. The comparison now measures the chosen audio window with its listening filter and reduces the louder side. A live audio test checks both tones at the output. On the same recordings the reviewer heard the two sounds merge at several pitches. Those tries included repeated listening and prior practice. The effect of changing the level alone is unknown.

The first Wicklow take used `[fs4@2 e4] [d4 e4 fs4] [a4 g4 fs4] [e4 d4@2]`. Trying the same tune three half steps higher is a useful check before changing individual notes. **Match the recording’s key** now lets the learner pick a written note and try a destination pitch. **Hear both** previews the entire shift. **Apply to draft** and **Undo pitch edit** leave the saved takes alone. A tuning note or a transposed comparison counts as pitch help on practice recordings.

The reviewer then got Stockbridge’s last step by ear after a prompt to check its direction. On Wicklow they moved the original `fs4` to A4, heard both tracks, applied the shift and undid it. The resulting line and the restored first draft matched the saved versions exactly. Playback from the end of the file initially repeated only the last bar and leaked a high A beyond the recording. The transport now returns to the start before calculating a bar, and the scheduler stops sending attacks at the end of the file. The reviewer heard the whole piece on both retries.

In the two retest recordings the last tone stayed close to 349 Hz (F4). The level rose by about 9 dB for the final 55 ms as the original faded. That was different from the earlier unwanted new A4. At **Recording in Both** set to 30%, the remaining level change was about 4 dB and the reviewer heard no extra note over two complete plays. Moving the slider changes neither source alone. Opening another version during playback stopped the preview and returned it to the written pitch. Closing and reopening the panel restored the recording level to 100%.

### Headland · A rest before the opening

On a third independent WAV, the reviewer found 100 BPM, 4/4 and the opening rest unaided. Their first line was `[~ c5 bb4 a4] [g4 a4 bb4@2] [g4 bb4 c5 bb4] a4`. The 11 attacks landed in time. Ten lengths, one melody pitch and one bass pitch matched. The first guesses were already enough to hear the shape of the call and write back to it.

With **Compare two guesses** and **Low end** they found all 11 melody pitches and three of the four bass pitches before receiving any feedback. They had been pressing Later eight times to compare each downbeat. The new **Next bar** and **Previous bar** actions went straight between the four downbeats and also kept beat three selected when moving back from bar four.

After a prompt to check the last release and the second low note, the reviewer wrote the closing note as `[bb4@3 ~]` and the bass as B♭, C, F, B♭. All pitches and the entire melody rhythm matched. Each low note in the file had a strong attack with a long decay. The reviewer wrote one beat of sine and three beats of silence for each, so bass releases remain a separate listening task.

In Studio, *North buoy* kept the opening rest and turned the falling line into a rising B♭–C–D. The last F sounded suspended. After hearing both endings the reviewer changed just F5 to B♭4 and saved *Buoy home*. All three versions, the Strudel and the explanation survived a reload.

## What still needs a learner

A useful follow-up would be to ask a first-time musician to start an empty sketch a day later. Give them a fresh short recording, ask them to recreate one part, then have them write a contrasting answer. Watch whether they can hear a difference, locate it, change one thing, replay the result and explain the choice. Record which steps need a hint. My lesson attempts started with code or a prompt, so they cannot settle that question.
