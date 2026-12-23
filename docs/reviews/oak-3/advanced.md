# Advanced tracks · Let the other parts change your mind

A backbeat, a bass note and a held chord can each change how a listener hears the same melody. My test for these tracks is whether the student can bring a phrase back tomorrow, change one relationship, and point to the sound that made them choose the new version or go back to the old one.

## Scope and evidence

I read the 55 lessons in their [playing order](../../../content/syllabus.ts), including the explanations, individual and compound tasks, starters, graded alternatives, answers, prompts for a second draft, backing and song roles. I compared the written music with the actual pattern output. I also examined all four checkpoints, ten songs, eight advanced project briefs and their sessions, the practice handoffs and the timing of the earliest available tools. This is a musician’s review with access to the solutions. It can expose a bad question, a misleading sound or a false grade. Use separate blind attempts to test discoverability and independent performance.

Each unit below records the sequence and load decisions. The rows record completed review against the [twelve questions](README.md), the most consequential finding and response, and a way to challenge the learning. The last column includes suggested tests for an observer. The suggestion itself earns no credit. Severity describes the concern that prompted work. Open questions are called out separately.

| Unit | Lessons | Steps | Exercises with compound parents and parts | Step examples | Checkpoint exercises with Make and parts | Authored cases with checkpoint | Of which pass |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| J1 | 5 | 32 | 35 | 11 | 0 | 174 | 73 |
| J2 | 4 | 24 | 23 | 9 | 8 | 160 | 71 |
| J3 | 5 | 30 | 34 | 12 | 0 | 181 | 80 |
| J4 | 4 | 21 | 25 | 11 | 0 | 123 | 50 |
| J5 | 5 | 30 | 30 | 10 | 4 | 163 | 77 |
| R1 | 6 | 37 | 45 | 12 | 0 | 215 | 91 |
| R2 | 5 | 30 | 46 | 10 | 0 | 195 | 71 |
| R3 | 5 | 33 | 49 | 9 | 4 | 233 | 101 |
| A1 | 7 | 54 | 54 | 22 | 0 | 225 | 98 |
| A2 | 9 | 64 | 64 | 19 | 7 | 342 | 148 |
| **Total** | **55** | **355** | **405** | **125** | **23** | **2,011** | **860** |

Counts use the [authoring loaders](../../../content/lib/load.bun.ts) and `flattenExercise`. Exercises exclude checkpoint tasks in their own column. The cases include 1,151 expected failures. A fixed example sometimes serves as a listening item. Generated practice draws, optional experiments and performances are separate.

### Decisions across the tracks

- Preserve the freedom to enter A early, or choose either R or J without completing the other. The [entry contract](../../../content/AUTHORING.md) matters more than an expert’s preferred order. Several ideas introduced in another track need an audible introduction here. A single specific task can bridge that gap better than another gated unit.
- Keep the existing uneven lengths. The long sampling and mixing lessons move among listening, prediction, diagnosis and application. The short form lessons leave real work in the song. A complete performance, a fresh transcription and a return on a later day will exceed the displayed lesson time. I kept the extra pieces voluntary. Measure how often learners find time to return before considering a split.
- Follow the sound through the interface. In [Listen](../../../app/src/lesson/listening.tsx), a recall cue may appear before the chart and explanation. In [Make](../../../app/src/lesson/MakePractice.tsx), writing by ear can leave the tempo alone or rest a line. That still grants different help from a blank Studio sketch. Optional examples have their own play button and collapsed code in [the lesson reader](../../../app/src/lesson/mdx.tsx). They can be opened early. No grade depends on postponing a reveal honestly.
- Keep one axis fixed where a student must distinguish two sounds. For open work, allow changes of instrument, rhythm, register, voicing and density where the task permits. A held melody over moving harmony, a gap in a seven-beat pattern and a repeated riff over fresh drums give different reasons to learn the [mini-notation](https://strudel.cc/learn/mini-notation/) for subdivision, rotation and alternating cycles. Verify the actual pitches and timing in Oak’s pinned runtime.
- Recheck assumptions from [course practice](../course-practice.md), the [transfer review](../transfer-review.md), [pedagogy review](../music-pedagogy-review.md), [song review](../unit-song-review.md) and [instrument review](../strudel-engine.md). The four-click lead-in before the sampling break is already distinct from the recording. The jazz ride’s delayed taps are on 2 and 4. Some grades still accepted a single sounding bar. Existing song forms are all in four. The response in seven now has a complete independent arc outside that constraint.

## Jazz

### J1 · Can I hear the approach before I read the chart?

The core through U13 supplies syncopation and guide tones. Start with the drummer before asking for a chart. Narrow the first harmonic task to one held note. Follow the top voice through two hands’ worth of harmony before introducing a voicing dictionary.

| Lesson | Finding and action | Test the learning elsewhere |
| --- | --- | --- |
| [L01 Swing Feel & the Ride](../../../content/advanced/J1/L01) | **High**. Six equally spaced taps with a swing call fail the rhythm check. Removing skip notes can leave swing in other parts. Follow piano or vibes across both takes. Tap the four beats from memory, add the late answers on 2 and 4, then exchange hands for the hats. | Identify which part leans on a new trio recording. Try straight ride quarters underneath it. |
| [L02 Reading 7th-Chord Symbols](../../../content/advanced/J1/L02) | **Medium**. Reading a symbol alone gives little reason to choose it. Hold a note across two chords in the F bridge. Over the same C bass, delay the F to E resolution and judge the space it leaves. | Cover the chart and locate the later resolution. Try changing timbre while keeping both notes fixed. |
| [L03 The Major ii–V–I](../../../content/advanced/J1/L03) | **Low**. A descending fifth and ascending fourth reach the same note name an octave apart. Make the direction explicit. Sing the last three roots towards a new home before entering names. | Hide a Gym chart, mark the arrival and recover the roots immediately before it. |
| [L04 Guide-Tone Lines](../../../content/advanced/J1/L04) | **Medium**. A correct vertical third and seventh can hide an unsingable line. Add a blank duet over C, F, B♭, B♭. Enter one voice and sing the other before adding it. | Find a held voice as the other moves. Recover the duet in C for the shells. |
| [L05 Shells](../../../content/advanced/J1/L05) | **Medium**. Hand voicing should lead to a melodic decision. Add the root under the duet. Reverse the first upper pair, then follow each possible top line through the A sections. | Retain a singable line while transposing the shells. Use the same criterion in JC1. |

### J2 · What survives a change of key?

The first three lessons can follow U13. Leave the chord-scale lesson passable until U14 supplies modes. The default order puts it before J.CP1, but J.CP1 and J3 can proceed without it. Keep the two-key test independent of mode names.

| Lesson | Finding and action | Test the learning elsewhere |
| --- | --- | --- |
| [L01 All Twelve Keys](../../../content/advanced/J2/L01) | **Medium**. One successful transposition call can conceal a register jump. Sing the first note in A♭ first. Hand-write three roots and a shell line in an uncommon key, then compare with `.transpose()`. | Diagnose an octave discrepancy even if all the pitch classes agree. |
| [L02 Minor ii–V–i](../../../content/advanced/J2/L02) | **Medium**. Altered dominant colour and a minor arrival are easy to conflate. Independently vary B against B♭ over A7 and F♯ against F at home. | Identify which edit changed the arrival in a new key. Sing it before opening the chords. |
| [L03 Extensions](../../../content/advanced/J2/L03) | **Medium**. Lists of acceptable tensions give little sense of time. First hear a sustained ninth. Delay the same note by a beat against the same chords and shape the second phrase around the answer. | Try the held note over the next change. Defend the rub or let it resolve. |
| [L04 Chord-Scales](../../../content/advanced/J2/L04) | **Medium**. A scale run can avoid making a phrase. Reduce the earlier travelling lick to three notes, sing across G to B♭, then move the identifying note off the beat. | Identify the new key in a reply with the same rhythm. Consider whether the delayed colour still carries the change. |

### J3 · Can a player leave space without losing the harmony?

Keep L05 immediately after L01. Hearing a root supplied by someone else is the useful prerequisite for hearing a new meaning in the same four notes. Spread, time and the bass line then change one relationship at a time.

| Lesson | Finding and action | Test the learning elsewhere |
| --- | --- | --- |
| [L01 Rootless A/B Voicings](../../../content/advanced/J3/L01) | **Medium**. Voicing functions can obscure the bass player’s role. Hear the Rhodes alone, propose a root, then restore bass. Carry the upper note into L05. | Sing the new root under an unchanged stack. Compare that prediction with the voicing dictionary. |
| [L05 Fourths](../../../content/advanced/J3/L05) | **Medium**. D G C F can suggest Dm11 without the fifth and ninth or G7sus. Track C across the bass change. Name the four-semitone exception on top as a major third. | Try the same ending with a perfect fourth instead. The rule measures interval gaps and the fraction of sounding harmony. |
| [L02 Drop-2 & Spread](../../../content/advanced/J3/L02) | **Medium**. Holding the top fixed makes the moving inner part easier to hear. Sing C, B, B, E. Drop the next voice by an octave, then compare with the bass higher. | Explain which register gives the bass room and which version makes the top voice clearest. |
| [L03 Comping Rhythms](../../../content/advanced/J3/L03) | **High**. A four-bar line of single notes could pass as swung chords. Require two different pitch classes together at the offbeat attacks themselves. Try thirds and sevenths with the bass carrying the roots. | Answer the ride twice, leave a whole bar, then reverse the order of push and swing calls. Predict the last eighth on the roll and rebuild the reply by ear. |
| [L04 Walking Bass](../../../content/advanced/J3/L04) | **High**. A single bar followed by silence could earn a walk. Count the requested window. Sing downbeats and their approach notes before filling in 2 and 3. Add a separate eight-bar trading piece in G. | Answer two vibes calls in the two-bar gaps. The bass lands on B and D over G, breaking the earlier root-first recipe. Change just the reply’s ending. |

### J4 · Can I know where I am with one voice missing?

Keep the U15.L06 gate. The student needs a workable sense of form before reading a standard. Four-bar changes, a twelve-bar blues, a longer bridge and a whole page ask for different kinds of memory.

| Lesson | Finding and action | Test the learning elsewhere |
| --- | --- | --- |
| [L01 Turnarounds](../../../content/advanced/J4/L01) | **Medium**. Play the E♭ bridge back into its opening question. Pack the four chords into two bars and judge the result at the seam. | Put the faster turn under an older tune. Can someone else find bar 1? |
| [L02 Jazz Blues in F](../../../content/advanced/J4/L02) | **Medium**. Retain the twelve-bar chart. Retrieve a previous blues phrase before reading it, change one landing at bar 5 and exchange questions with the muted trumpet. | Hear where the answer belongs after a different first phrase. Vary a second chorus in JC2. |
| [L03 Rhythm Changes](../../../content/advanced/J4/L03) | **Medium**. The bridge can vanish in a long symbol string. Count four eights, sing each opening bass pair and check bar 25 for a shortened bridge chord. | Remove an eight-bar stretch of vibes. Call the return a bar early from bass alone. |
| [L04 Reading a Standard](../../../content/advanced/J4/L04) | **Medium**. An accurate page reading still permits total dependence on the page. Close it, reconstruct two bars and improvise the next two over the written chords. | Tomorrow retrieve the invented line before the printed one. Decide what makes it recognisable. |

### J5 · How can the same tune take another route home?

Wait for U17’s key changes. Keep the three-home exercise as enrichment outside the checkpoint. Rehearse a fixed ending through several approaches before judging a more ambitious reharmonisation.

| Lesson | Finding and action | Test the learning elsewhere |
| --- | --- | --- |
| [L01 Tritone Substitution](../../../content/advanced/J5/L01) | **Medium**. Compare the half-step descent and the original leap into Cm7 under one melody note. Look for a shared guide tone. Save the two-bar ending. | Apply the same decision to a major landing in the next sketch. |
| [L02 Backdoor](../../../content/advanced/J5/L02) | **Medium**. Sing F up to G against E♭ down to D. Use the earlier ending to compare three bass approaches under a fixed final melody note. | Keep one for a last chorus. Explain the decision through an inner voice. |
| [L03 Secondary ii–Vs & Diminished Passing Chords](../../../content/advanced/J5/L03) | **Low**. The example uses a quartet. Correct the player count, recover the lift into bar 5 of the blues and distinguish a free melody from the optional fixed tune. | Repair a clash first by delaying the chord and then by respacing it. Which preserves the destination? |
| [L04 Reharm Techniques](../../../content/advanced/J5/L04) | **Medium**. Anchor the unfamiliar spelling in the tenor’s C5 over B3. Sing C to B. The B becomes C♭ over D♭7. Delaying the chord meets A, the lowered 13th in `Db7b13`. | Give a reason to keep and a reason to undo the earlier entrance. Identify the beat and the voice responsible. |
| [L05 Coltrane Changes](../../../content/advanced/J5/L05) | **Medium**. Rapid dominant chains can displace the melody. Halve the speed, play the homes alone and sing a third or seventh over each before adding dominants. | From a blank sketch, take an old ii–V–I through two new homes a major third apart. Compare with the plain ending. |

## Rhythm

### R1 · Can I hear a relationship between two attacks?

Begin after U13. Put L06 between interlocking parts and displacement. Passing one rhythm among three instruments, then among drums, supplies the material that can be moved intact. Gaps, subdivisions and milliseconds have distinct jobs here.

| Lesson | Finding and action | Test the learning elsewhere |
| --- | --- | --- |
| [L01 Metric Weight](../../../content/advanced/R1/L01) | **High**. A snare on the bass line passed the edit. Require pitched bass. A push can be mistaken for an extra hit. Invent a bass answer that leaves the snare’s place empty, then reattack with it. Judge the weight of the same snare. | Keep that anticipation while changing the hats. Test whether a drum still anchors the beat. |
| [L02 Swing Ratios](../../../content/advanced/R1/L02) | **High**. Swung snare rolls could earn a hat grade. Check open or closed hats on their sixteenth pairs. Hear the push separate from the hats and bring kick and bass back by ear. A written pattern earns only the claim that it was written. | Keep the mean tempo and move the lean from eighths to sixteenths. Which two attacks drift apart? |
| [L03 The One](../../../content/advanced/R1/L03) | **High**. Wrong drums, kicks concentrated in three bars, displaced accents and missing backbeats all mattered. Check the actual kick in each bar of the guided task. Find the snare on 2 and 4 and require soft hits before its pattern repeats. Speak the answer and address masking before raising gain. | Compare anticipated and shared downbeats with the same step. Keep quiet responses audible through both choruses. |
| [L04 Interlock](../../../content/advanced/R1/L04) | **Medium**. Three independently filled lines can obscure the composite rhythm. Distribute one spoken phrase between bass, clav and guitar, reserve a gap for horns and tap the muted part. | Move just one attack. Determine if the missing player can still be heard in imagination. |
| [L06 One Drummer, One Line](../../../content/advanced/R1/L06) | **Medium**. Carry the ensemble phrase into a single kit. Use **Tempo only** for a second draft. Linear attacks can coexist with ringing cymbals. | Recover the three unequal groups from memory in the bass of R3. |
| [L05 Displacement & Laid-Back Feel](../../../content/advanced/R1/L05) | **High**. A sixteenth passed a brief for an eighth, three sixteenths or a beat. Enforce those moves and the exact six strikes across the guided cowbell task. A new downbeat after a complete answer had also been misread as part of that answer. Retain the one-bar shift and return. | Recompute `.late(.01)` at 96 BPM. In four, that is 25 ms. Compare with the 26 ms example at 92, then with a whole shifted figure. |

### R2 · What keeps time through a break?

The first three studies cannot simply be pasted into the unit song in four. Make their through-line an original miniature that moves from five into seven, then six, and later crosses the bar line of a separate piece in four. Keep actual meter changes separate from a pulse suggested within the same bar.

| Lesson | Finding and action | Test the learning elsewhere |
| --- | --- | --- |
| [L01 Five & Seven](../../../content/advanced/R2/L01) | **High**. A different drum or a stray off-grid kick could pass. Require the exact kick starts in the two constrained patterns. Create a three-beat question with a two-beat reply and remove the kick. | Find the grouping in the tune alone. Save it for the piece in seven. |
| [L02 Odd Grooves](../../../content/advanced/R2/L02) | **High**. Distinguish the nine-eighth grouping from a tempo change. Require only the requested kick starts in the nine-eighth edit. Build an eight-bar piece in seven from a blank page. Add a separate 3+2+2 study after the 2+2+3 task. | Hear a question, answer, two bars of bass alone and a return. Keep tapping through the missing percussion and locate the altered last note. |
| [L03 Hemiola](../../../content/advanced/R2/L03) | **High**. Every eighth could be correct with an extra sixteenth or with the snare replacing the chords. Require actual chord attacks, including two-note voicings. Keep the guided edit exact and the independent piece free to vary. Take an eighth out of the student’s seven, then tap it in two and in three over the same last chord. | Keep the length fixed and ask another listener which count they hear. |
| [L04 Polyrhythm 3:2, 4:3](../../../content/advanced/R2/L04) | **High**. Extra attacks and doubled kick lines could pass. Require the two grids on distinct percussion roles. Remove both drum lines from the Make starter and rebuild them against pitched cues. Accept a rimshot or another percussion sound against an actual kick. | Move the chords from one pulse to the other without moving the tune. Switch which pulse you sing. |
| [L05 Polymeter & Implied Metric Modulation](../../../content/advanced/R2/L05) | **High**. A drifting snare on the kick line passed. Check which drum keeps the bar and which one moves. Keep the 100-to-150 perceived pulse over a 2.4-second bar. Reconstruct the earlier seven slots at `%8` in a fresh sketch in four. | Predict their joint restart after seven bars, at bar 8. Compare ending just before and directly on the meeting. |

### R3 · Where would I put a reply?

The turn from counted interlock to son is musically useful and culturally delicate. [Berklee PULSE’s clave lesson](https://pulse.berklee.edu/?id=4&lesson=14) describes a reference pattern that can be implied. Preserve the explicit alignment drills as studies with a clear count. A student should also experience playing into the spaces, and hear the consequences of the two-bar order without the sticks.

| Lesson | Finding and action | Test the learning elsewhere |
| --- | --- | --- |
| [L01 Tresillo & Cinquillo](../../../content/advanced/R3/L01) | **High**. Require pitched bass in the first edit. A snare rhythm alone had scored. Recover the kit’s 3+3+2 as bass over C and G7. Write rests before adding a bell and isolate the two additional strokes. | Give just those extra attacks to a different drum. Check by counting the last gap across the repeat. |
| [L02 Clave Direction](../../../content/advanced/R3/L02) | **High**. The recall text could answer the comparison. Ask which part moved, withhold the result and mute the sticks after the explicit task. | Tap the missing pattern under the student’s tune. Restore it and check the two-bar order. |
| [L03 Euclidean Rhythms & Rotation](../../../content/advanced/R3/L03) | **High**. The five-hit line could stop early. Inspect every requested bar, allowing rotations. Compare two against the same bass and accent one hit. | Keep the spacing intact and use a longer gap to make room for a reply. Recover the figure in RC2. |
| [L04 Montuno & Tumbao Layering](../../../content/advanced/R3/L04) | **Medium**. A matching attack count is specific to these takes. Restore the chorus rhythm in paired piano notes and bring the next bass root in one beat early. | Leave the first beat free. Sing the anticipated root through the change, then answer between the clave strokes. |
| [L05 Rhythm Master Lab](../../../content/advanced/R3/L05) | **High**. A full beat passed a task for a sixteenth or eighth. Check the requested shift, leaving the choice of call and answer bars open. Use **Rest in perc2** and compare both timings against the horns. | On an unfamiliar groove, recover one line by ear and improvise its replacement. Record how much replay was needed. |

## Arrangement and sound

### A1 · If I recognise the notes, can I remember the sound?

L01–04 can open at U03.L02. A programmer can work with an oscillator’s edge, note length and echo spacing without being ready to analyse a progression. Keep the short recurring tune and aural comparisons. Resume after U09 with grit, evolving control patterns and denser synthesis. Distinguish what the grader can observe about a control from what a person hears.

| Lesson | Finding and action | Test the learning elsewhere |
| --- | --- | --- |
| [L01 Waves & Harmonics](../../../content/advanced/A1/L01) | **Medium**. Parameter names are weak memory cues. Hum four notes and give their sound a personal name before returning to the loop. | Find that colour again with a different source in L05. |
| [L02 Filters & Filter Envelopes](../../../content/advanced/A1/L02) | **Medium**. Matching a range can yield several different plucks. Follow the edge and the body of the target separately. Explain the four doublings from 300 to 4,800 Hz. | Predict the result of moving a riff up an octave with a fixed cutoff. What happened to the harmonics? |
| [L03 Envelopes](../../../content/advanced/A1/L03) | **Medium**. A fading filter can sound like falling volume. Compare the same riff both ways. Relate a late entrance to attack and a blurred gap to release. | Make room for a swell with a rest. Can the pitch still be followed against the kick? |
| [L04 Space](../../../content/advanced/A1/L04) | **Medium**. Separate repeat position from the number of audible echoes. Move the same delay from 100 to 120 BPM before recalculating it. | A 0.30-second half beat now falls late. Try 0.25 seconds, then choose which answer fits the new pulse. |
| [L05 Grit](../../../content/advanced/A1/L05) | **Medium**. Louder can masquerade as an improvement. Back off the bass and recover its pitch. Rebuild the saved colour with a different wave and grit. | Identify the swap from its attack or tail on small speakers. Compare again at similar apparent level. |
| [L06 Movement](../../../content/advanced/A1/L06) | **Medium**. With both brightness and decay varying, a jump can be hard to locate. Freeze a `perlin` range by making its two ends equal. Contrast a slow sweep and a synchronised pulse. | Hold a note steady. Name which setting still moves and check by freezing that one instead. |
| [L07 FM & Supersaw](../../../content/advanced/A1/L07) | **Medium**. A working patch gives little evidence of memory. Tomorrow start blank, describe the sound first, make it, then compare. Keep one deliberate difference. | Use the same opening notes in an arrangement. Does the new colour obscure the melody? |

### A2 · Can an arrangement tell me where to listen next?

Enter after U10. Keep L08 and L09 beside density, followed by counter-melody and hocket as opposing solutions to sharing a line. Sampling and mix restore the earlier concerns with time, registration and timbre. The final live return can be rehearsed in an editable Studio sketch with a normal bar loop.

| Lesson | Finding and action | Test the learning elsewhere |
| --- | --- | --- |
| [L01 Roles & Registers](../../../content/advanced/A2/L01) | **Medium**. Register and gain both affect prominence. Move the tune, then restore its register with softer chords. Compare quietly and mark the first gap. | Remember the gap when the other parts become busy in the chorus. |
| [L02 Texture & Density](../../../content/advanced/A2/L02) | **High**. Removing the verse could satisfy a comparison with the chorus. Require pitched music in both halves of each section. Count every note of a chord and the tune. The optional tune check accepts near matches and octave changes. | Try adding a player and increasing an existing part’s activity. Compare the two ways of filling the gap after E. |
| [L08 Peak First](../../../content/advanced/A2/L08) | **High**. One sounding intro and silence could count as two versions. Require two audible versions in the carving tasks. Keep the option to start at full strength. | Move the most memorable entrance. Listen through the whole form before deciding if it earns the wait. |
| [L09 Seams and Surprises](../../../content/advanced/A2/L09) | **Medium**. Recall the earlier entrance, sing a pickup and move one part across the join while another remains steady. | Count into bar 5 with eyes closed. Restore one downbeat accent only if the return is lost. |
| [L03 Counter-Melody & Re-Voicing per Section](../../../content/advanced/A2/L03) | **Medium**. Filling gaps can produce a collection of fragments. Give the answer a direction of its own. Alternate humming each line and repair a crowded entrance before changing pitches. | Recover the answer with the first line muted. Can it stand alone? |
| [L07 Hocket](../../../content/advanced/A2/L07) | **Medium**. Hear one continuous line first. Hand off at a breath, then redistribute just the high points. Preserve the rests in the original player. | Identify where two independent streams emerge and whether that is the intended effect. |
| [L04 Sampling](../../../content/advanced/A2/L04) | **High**. Cutting a lone kick could earn the break edit. Check the reordered cuts on any of Oak’s seven recorded breaks. Keep the four-count before the drum comparison. Tap the word loop as long, long, short. | Transfer to a second break, counting beats from one and slices from zero. Predict a slice’s contents before moving it. Distinguish changing its position from changing its playback speed. |
| [L05 Mix & Dynamics](../../../content/advanced/A2/L05) | **High**. A single bar or three copies of one note could stand in for the mix. Require a moving tune, simultaneous chord tones and a pitched pad overlapping in at least two bars. Check most shared entries. Teach adding both dB drops and leave room for accents. | Hum the tune while identifying a chord tone. Bring the pan back to centre and decide whether the balance survives on one speaker. |
| [L06 Genre Translation](../../../content/advanced/A2/L06) | **High**. The drive can have extra pickups, but it needs the actual kick. Preserve the opening kick rhythm. Swapping a patch can mask the contribution of the groove. Try the instrument exchange, then the new eight-bar study combining the A1 riff and A2 ending. Only kick and snare move on the repeat. | Reproduce the change with hands or imagination. In Studio, bring back an original tune and perform a change with **Next bar**. Find the return by ear. |

## Work beyond the lessons

### Checkpoints

The combined evidence is recognition on varied draws, a constrained repair or reconstruction and a short composition. Keep tap and vocal performance optional. Separate the requirements on the composition from suggestions for developing it.

| Checkpoint | Authored work and decision |
| --- | --- |
| [J.CP1](../../../content/advanced/J2/CP) | Read four symbols, spell the E major and G minor changes, hand-voice A♭ shells and make a D trio. Keep different octave placements and spellings when the sounding harmony survives. Ask for the same top line by ear next time. The chart questions alone test reading. |
| [J.CP2](../../../content/advanced/J5/CP) | Write the turnaround and bridge from numerals, walk bars 5–8 of the F blues and place two different devices under the final A. The Make reduces this to one device plus matching bass. Keep the optional tune and walking line optional. A separate probe muted the comping and derived bass via `.rootNotes()`. The Make still rejected it. |
| [R.CP](../../../content/advanced/R3/CP) | **High**, corrected. A full reference audible in bar 1 only passed. Check hat accents on each beat and all eight quiet offbeat sixteenths per bar in the two-bar repair. Retain the displaced clav and 2–3 son tasks. The open Make asks for at least four soft offbeats per bar through four bars, allows open hats and offers the clave and bass as extensions. |
| [A.CP](../../../content/advanced/A2/CP) | **High**, corrected. Keep sound recognition, break and balance tasks. A verse with a completely silent chorus could earn contrast. Check pitched presence in both halves of each section, including held notes. Calculate the difference in attacks per bar as a fraction of the denser section. Either section may be thinner here. |

### Unit songs

[Song definitions](../../../content/unit-songs) and [browser test](../../../packages/strudel/e2e/songs.pw.ts) cover five flavours. These are measurements from a render of each authored song and the learner and backing buses for its reference takes. Spread is the range of integrated loudness across flavours in LU. Peak is the highest measured sample peak in dB. The last number is the lowest learner-minus-backing difference among tested takes and flavours, in LU. A bus can contain a whole rhythm section or a single line. Comparing bus levels cannot establish whether a particular note is intelligible.

| Song | Takes | Spread | Peak | Minimum difference | Musical review and decision |
| --- | ---: | ---: | ---: | ---: | --- |
| [Two-five street](../../../content/unit-songs/J1.ts) | 4 | 2.1 | −2.0 | −0.1 | The F and B♭ bridges change the task under similar gestures. Keep the earlier ride separate. Follow one shell line across the three A returns. |
| [On the road](../../../content/unit-songs/J2.ts) | 4 | 2.3 | −2.3 | 3.7 | Travelling lick, minor bridge, ballad and solo reward contrasting phrase lengths. Carry a reduced version of the lick into the solo. |
| [Four rooms](../../../content/unit-songs/J3.ts) | 4 | 2.2 | −2.4 | −2.3 | Brief breaks before G set up the walk. The quietest relative contribution of the ten songs warrants a speaker check. Leave the quartal study separate. |
| [Back to the top](../../../content/unit-songs/J4.ts) | 2 | 2.6 | −1.5 | 0.7 | Three blues heads and a bridge leave room for recurring questions and replies. Keep rhythm changes and page reading as distinct form challenges. |
| [Home by another door](../../../content/unit-songs/J5.ts) | 4 | 2.2 | −1.8 | 2.9 | The introduction, outer sections and solo give substitutions a place in a whole slow performance. The three-home detour remains optional. |
| [In the pocket](../../../content/unit-songs/R1.ts) | 6 | 1.7 | −4.0 | 5.3 | Preserve the stop and return after the lift. The new chain of bass, ensemble, kit and delayed replies gives the break and opening related material. |
| [Crosscurrent](../../../content/unit-songs/R2.ts) | 2 | 1.6 | −2.7 | 7.9 | Its twelve-pulse verses and changing subdivisions can accommodate the two parts in four. Keep L01–03 in their true meters alongside it. The new piece in seven gives them a shared destination. |
| [Wood and iron](../../../content/unit-songs/R3.ts) | 5 | 1.1 | −2.2 | −1.0 | Verse bass, chorus line, rotated bells, montuno and mambo progressively redistribute the pattern. Check the softer bass and bell against the busier flavours. |
| [Turn the dial](../../../content/unit-songs/A1.ts) | 7 | 1.8 | −3.1 | 12.4 | The learner often supplies kit, bass and riff against light support. Retain their prominence. Verify by ear whether enough of the quieter chords remain on small speakers. |
| [Room to breathe](../../../content/unit-songs/A2.ts) | 6 | 2.3 | −1.8 | 2.7 | The last two contrasting grooves are a good reason to protect one melody through the arrangement. Carving, joins and hocket stay separate studies. |

These 44 takes and 11 separate studies avoid forcing each lesson into an existing slot. I kept the recorded song arrangements and changed what learners bring to them. The 4/4 bias remains a **medium** limitation. R2 now asks for an independent odd-meter composition and supplies an eight-bar model. A multi-section song with true meter changes would require section-aware clocks, notation and editor support. Test demand with the standalone piece first.

### Projects and handoffs

| Project | Session path and what to challenge |
| --- | --- |
| [JC1](../../../content/advanced/capstones/JC1) | Changes → melody and release. A 16-bar ballad in three or more keys, with stepwise guide-tone landings. Invite a rerun omitting one comfortable landing. Ask whether the replacement makes the destination clearer. |
| [JC2](../../../content/advanced/capstones/JC2) | Band → head and release. Two F blues choruses from a shared pattern with comping, moving bass and a changed return. Use the full evaluation window for walking, including a silent tail. Test whether the variation can still be sung back. |
| [JC3](../../../content/advanced/capstones/JC3) | A sections → bridge → arrange. Compose a 32-bar B♭ head. Check each bar against J4.L04’s tune and the refrain of I Got Rhythm. Low overlap with both cannot certify originality. Ask the learner to explain one recurring invention. |
| [JC4](../../../content/advanced/capstones/JC4) | Analyse → reharmonise → voice-lead. Preserve the melody of Georgia on My Mind or Body and Soul through three kinds of harmonic change. Have the player identify a clash and defend a placement or revision over the long note. |
| [RC1](../../../content/advanced/capstones/RC1) | Pocket → stabs. Keep the downbeat agreement, ghosted hats, bass pushes and horn replies. R1’s tempo-only draft makes useful preparation. The checklist cannot establish whether the interaction grooves. |
| [RC2](../../../content/advanced/capstones/RC2) | Clave and tresillo → layers. Eight bars of simultaneous obligations can hide mechanical layering. Check the five-against-sixteen spacing in every bar. Rehearse with one part absent and sing it in before restoring the complete texture. |
| [AC1](../../../content/advanced/capstones/AC1) | First version → second version → compare and polish. Keep the melody across two styles. Have another listener locate the changed habit with the sounds swapped back. The two-version comparison requires the partner draft. |
| [AC2](../../../content/advanced/capstones/AC2) | Voicings → groove and melody → mix. The jazz walk and displacement lesson gates matter. Hand-write extended Rhodes voicings over swung sixteenths, then compare the optional late snare at the actual tempo and check whether the lead still carries. |

[The ladder](../../../content/gym/ladder.ts) separates generated lines, repertoire, personal audio and full arrangements. At level 6 the stages use 90% for bass and 85% for changes and melody. Level 8 adds an exact form map and raises melody to 90%. Keep the stage result visible when discussing readiness. Level 7 uses self-assessment.

[After core](../../../app/src/transcribe/gym-after-core.ts), the major and minor ii–V, turnaround, blues and rhythm A open at J1.L03, J2.L02 and J4.L01–03 respectively. Alternate forms through twelve keys. The rhythm items open with swung sixteenths, seven, three against two, tresillo, the two claves and rotated bell at R1.L02, R2.L02, R2.L04 and R3.L01–03. The scheduler excludes a recently served source for fourteen days. That interval controls variety. A second attempt in the same lesson says little about retention. A lacks a corresponding dedicated transcription source. Try personal audio or a saved piece with hidden controls for the sound-reconstruction task. Record confidence before replay and the nature of the first correction.

## Verification and further listening

### What was tested

1. Ran `bun run content:check` with an isolated data directory for J1–J5, R1–R3, A1–A2, J.CP1, J.CP2, R.CP, A.CP, JC2 and RC2. The checks include authored cases, solutions, sounds, lesson budgets and applicable notation and song checks. Gates, order, exercise identity and grading versions matter for progress. Retain the old IDs and add example IDs only for the three new pieces.
2. Applied `.mask("<1 0!63>")` to each track line of a passing example across the 55 Makes and four checkpoint Makes. Also tested a missing verse with the chorus intact. The four checkpoints now reject the one-bar probes. A2.L02 rejects the chorus alone. Some lesson probes still pass by design. A1.L05–07 can demonstrate an effect, A2.L04 a reordered slice pattern, J3.L05 a stack over a bass and R1.L02 a pairwise swing within one sounding bar. These checks evidence a local action. A longer performance needs separate assessment.
3. Tested wrong instruments, off-grid extra attacks, shifts outside the requested sizes, an honest early return after a displacement, overlapping loud and soft hits, alternating whole-bar gains, disappearing parts, and ordinary alternate voicings or kits. Preserve sounding alternatives in [the grading tests](../../../packages/grader/src/rubric). The [X23 regression](../../../content/validate/oak2-w5-x23.test.ts) protects the separate checks of chord spacing and quality. Keep the qualitative brief free of a numerical scoring quota. The Make tolerates a passing harmony while the earlier edit has to sustain its target throughout.
4. [New event tests](../../../content/advanced/return-pieces.test.ts) inspect the actual eight-bar structures. In seven, verify the bass break, the two positions of the long group across lesson and example and the changed final note. In G, inspect every quarter, including the approach from the last note into bar 1, and both two-bar gaps. In the arrangement, compare the melody with both source lessons, then compare timing, duration, pitch, sound and gain between repetitions. A first version of the trading study in F clashed with the step’s G Band in the [cross-course test](../../../content/validate/course.test.ts). Returning it to G and using B over the extended D7 avoids the sustained rub. The bass still departs deliberately from the graded pattern.
5. The initial combined isolated regression across the advanced directory, course, Wave 7, listening, writing, songs and four relevant grader suites passed 878 tests across 24 files with two existing deferred repertoire comparisons. After the independent assessment below, J3, R2 and A2 passed their content checks again. The five grader suites, Wave 7 schema, X23, learner and music tests, preview feedback, advanced listening and new studies passed 420 tests across twelve files. These counts overlap. A passing course check cannot supply the deferred Body and Soul or I Got Rhythm keys.

### Independent assessment follow-up

The four lessons below now include 19 additional authored cases across five graded steps. Only these steps use the new checks. No recorded example changed in this pass.

- **J3.L03.** The short kick and one-note examples already failed the count on a one-bar loop. Extending a single-note Charleston to four bars exposed the false pass. The [comping regression](../../../packages/grader/src/rubric/corrections-rules.test.ts) puts a real chord on beat one followed by a single note or octave on the swung attack. Both fail. Written-out guitar guide tones pass. The check leaves harmonic taste and instrument choice to the player.
- **R2.L04.** The [two pulses](../../../packages/grader/src/rubric/wave7-rules.test.ts) have to sound on the requested instruments in the same bars. A second kick, the same piano key on both lines and trading the instruments between bars fail. The role filter accepts other percussion in the cowbell’s place. Check by ear that each part remains easy to follow.
- **A2.L04.** A kick chopped out of order over a break still playing in order fails. The reverse passes. Repeating only cut zero and playing one isolated slice already failed. Both now explain the missing second piece. The [sampling regression](../../../packages/grader/src/rubric/wave7-custom.test.ts) reads the recorded source and order together.
- **A2.L05.** Gain .25 on chords and .032 on strings passes beneath a tune at .5, with a combined drop of about 23.9 dB. Raising that tune to 1 takes the combined drop to 29.9 dB and fails even though both adjacent gaps fit. The [mix regression](../../../packages/grader/src/rubric/wave7-custom.test.ts) also checks a held chord and single-note pad. The course-wide cutoff is one sixteenth of the loudest learner event. The suggested 12–18 dB total leaves room for accents. This comparison checks effective note gain. A listener still has to judge masking, register and timbre.

### Sound checks

The [song](../../../packages/strudel/e2e/songs.pw.ts) and [instrument](../../../packages/strudel/e2e/wave7.pw.ts) browser tests passed all 15 selected cases in a separate workspace copy. These include the ten songs, control audibility, jazz voicing and timing, rhythm parts, ten Band mixes and JC4 playback under load.

An additional temporary browser probe loaded Oak’s local sound pack. Collect fixed examples, listening items, audio options, stimuli and first reference solutions with explicit lengths. Skip unresolved editor markers, deduplicate identical source and bar count, and use the offline test page’s `renderPiece` at 24 kHz with the exercise or lesson meter and tempo. Use the learner code alone for this pass. Across 350 distinct requests covering the 55 lessons and 1,460 bars, every render returned the requested length and nonzero audio with no missing sound reports. The largest sample magnitude was 0.907. This includes the sources of all 125 step examples. It omits generated permutations, alternate reference solutions and the external Band mix. The measurements are from the review run. The temporary probe is separate from the checked-in event and browser tests.

I auditioned the three new playback files. The clav vanishes for the bass answer in seven. The two vibes calls leave recognisable spaces with comping underneath. In the riff study the faster-feeling second groove can be followed against the same held bass. Only the three new files received this listening pass. Automated playback establishes much less than a listener’s judgement of style, balance or interest.

### Questions for a human review, in order

1. **High**. Can someone find the phrase again unaided after a week? Choose a different key, meter or sound. Record their first independent attempt before a hint or reveal, then ask for one revision and a reason. Keep the first attempt for comparison. Check whether a student using Quiet mode can explain a prediction and later identify it by ear where possible.
2. **High**. Ask working jazz, funk and Cuban music practitioners to challenge the ride feel, the effect of 25 ms of snare delay, the implied clave examples and the dialogue between piano and bass. Invite a counterexample with idiomatic timing and see which checks mistake a study convention for a universal rule.
3. **Medium**. Test J3, R3 and A1 on headphones, small speakers and one centred channel at modest volume. Ask listeners to trace the quietest line. Compare a matched-level alternative before deciding on a new mix.
4. **Medium**. Track whether the independent pieces get played, revised and revisited. If the extra work gets skipped under time pressure, try a separate return session for the odd-meter piece, the exchange in G or a live arrangement. Preserve the student’s choice of ending and the option to stop a take.
