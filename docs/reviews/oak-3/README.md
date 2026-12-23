# Oak 3.0 · From hearing a change to making one

Development record · Started 23 December 2026 on 4d472257 (desktop 2.2.0). Curriculum work in the source tree. No release, installer or personal profile changes.

[Coverage](#coverage) · [Seven musical paths and the 28 studies](continuity.md) · [Student trials and human protocol](learners.md) · [Independent final assessment](assessment.md) · [Tests and playback](verification.md) · [First bug bash](bug-bash.md) · [Second bug bash](second-bug-bash.md) · [Open work](#what-to-test-next)

**Closing judgment, 23 December.** Oak now gives a beginning programmer a route from changing one note to writing, performing and defending an arrangement. Its best test is a return to the same idea in a changed setting. A learner might keep a three-note call recognisable while moving its last note to a weak beat, reharmonising it, then passing it to a new instrument. The course can supply the means and the occasion. We still need to see graduates make those choices after a delay, with Oak closed.

## What should remain when Oak closes?

A musician should be able to hear an idea internally, find it on an instrument, test a prediction and change course when the result surprises them. Keep one sound from a first sketch alive through several pieces. At the end, give someone a performance, play a discarded version and explain the choice at a precise moment. Passing the course is evidence about tasks attempted under particular conditions. A portfolio, a delayed performance and an unfamiliar recording answer different questions.

### Evidence to seek at every lesson

Read the objective, prose, all steps and compound items in order. Compare demonstrations, playable code, backing and notation with what the prompts say. Trace prerequisites in legal course order, including optional track entry. Read the starter before the solution. Submit at least a right and a plausible wrong answer where graded. Try a different spelling, voicing, rhythm or musical strategy. Distinguish a required sound from a composer's preference. Use these questions to challenge each lesson.

| Lens | Evidence of good teaching | Reasons to reopen |
| --- | --- | --- |
| Musical truth | The count, pitch, function and style match the actual sounding passage. | A changed instrument or simultaneous edit gives away an aural choice. |
| Explanation | A beginner can point to the sound and say why a term helps. | A label, number or metaphor does all the work. |
| Prerequisites | The smallest necessary action is known, demonstrated or deliberately previewed. | A locked syntax form is needed to answer. |
| Load | The learner can isolate the difficulty, then restore the context. | A new notation, new tool and new listening task compete without a foothold. |
| Craft | A phrase has direction, balance, space or deliberate friction. | Every layer loops mechanically or masks the target. |
| Inner hearing | Predict, tap, move, sing or imagine a response before checking. | Seeing the code suffices for an ear claim. |
| Inquiry | Change one thing, undo it and account for what you hear. | Only one path through a trick is possible. |
| Agency | More than one musically defensible answer survives. | Preference is treated as error or copying earns a creative claim. |
| Validity | Close misses fail for the right reason. Guidance and reveals qualify the evidence. | A label, silence or a note in another bar earns the point. |
| Transfer | Try a changed setting and a later recall without the scaffold. | Only an immediate repeat is available. |
| Instrument | Explain the time span, group, voice and audible effect of the edit. | A learned string of characters works only in the template. |
| Continuity | Bring a previous decision back and hear it in a new role. | A disconnected item has no later use. |

**Severity** · Critical means a false musical rule, lost work or blocked valid path. High means a consequential false grade, leaked answer or major prerequisite gap. Medium means weak transfer, thin listening or unnecessary load. Low means a local clarity or presentation issue. A green check addresses the tested behavior only. An unresolved question stays with its evidence and a way to challenge it.

**Kinds of evidence** · Recognition identifies a contrast. Imitation reconstructs a heard model. Assisted performance uses a hint, reference, starter or correction. Independent performance begins before help on fresh material. Creative achievement needs intent, audible alternatives, revision and a considered reason. Reserve mastery for repeated independent work, including delayed transfer. A silent imagination exercise supports access in Quiet mode and cannot measure vocal accuracy. Preserve the learner's freedom to reject our favourite ending.

## Why this sequence

- [Juilliard's classroom departments](https://www.juilliard.edu/music/classroom-departments) and [Berklee's ear training core](https://college.berklee.edu/academics/undergraduate/core-music-curriculum/ear-training-core) place listening alongside practical fluency, analysis and transcription. Adapt that integration to keyboard-free work. Locate a line in a mix, write it, then use its rhythm with different pitches. A coding background helps with patterns but supplies no aural prerequisite.
- [Dalcroze Society of America](https://dalcrozeusa.org/about/branches-of-dalcroze-education/) connects movement, solfège and improvisation. Keep a pulse moving while another layer changes. Offer imagined movement and silent singing. In the 3/4 and 6/8 comparison hold the span of six eighths fixed, so the change of accent has a fair hearing.
- [Hutchinson, The Sentence](https://musictheory.pugetsound.edu/mt21c/SentenceStructure.html) and [Open Music Theory, Harmonic Syntax](https://openmusictheory.github.io/harmonicSyntax1) give ways to test what continuation and arrival do to a phrase. Repetition, fragmentation and cadence are compositional resources. Avoid universalising a tonal model to blues, vamps, dance music or sound design.
- [Kratus, Growing with Improvisation](https://eric.ed.gov/?id=EJ443758) proposes a progression from exploration to personal style. [Silberman, Post-Tonal Improvisation in the Aural Skills Classroom](https://www.mtosmt.org/issues/mto.03.9.2/mto.03.9.2.silberman.php) uses constrained invention and analysis together. Let a beginner improvise one entrance. Later sustain an identity through contrast, even without functional harmony. Treat these as precedents. The pace of development will vary.
- [Roediger and Karpicke](https://pubmed.ncbi.nlm.nih.gov/16507066/) tested delayed recall of prose. [Cepeda et al.](https://pubmed.ncbi.nlm.nih.gov/16719566/) examined spacing in verbal tasks. Use retrieval before replay and revisit on a later day. Test musical transfer separately. Neither study establishes an optimal schedule for Oak.
- [Duke, Simmons and Cash](https://journals.sagepub.com/doi/10.1177/0022429408328851) observed advanced pianists practising a short difficult passage. Give students a specific sound to diagnose, a small passage to change and an opportunity to play it back in context. Their results with pianists cannot establish an effect size for novice live coders.
- [Strudel workshop](https://strudel.cc/workshop/recap/) and [time modifiers](https://strudel.cc/learn/time-modifiers/) connect subdivision, parallel parts and time transformation to playable patterns. Predict a return, change it in time, recover, and rebuild outside the lesson. Check behavior against Oak's pinned runtime. Separate portable pattern expressions from Oak's meter convention, named tracks, local sounds and transport.

## Starting evidence and decisions

The source [registries](../../../content/index.ts), [loaders](../../../content/lib/load.bun.ts), [course graph](../../../content/lib/course.ts), [checks](../../../content/validate/checks.ts), [owner tests](../../../content/validate/owners.ts), [practice](../../practice.md) and [prior reviews](../course-practice.md) tell different parts of the story. Keep the existing hearing-first onboarding, two-draft Make, song takes, optional tutor, graded drill generators, adaptive warm-ups, Listening room, ungraded Studio, personal audio and album. The old [transfer review](../transfer-review.md) counted three takes. The live catalogue has six per study. Recheck old findings before treating them as current defects.

There are 18 core and 10 advanced units. U00 is an introduction. The other 27 have songs. U08, U12, U15 and U16 feed later shared checkpoints. J2 straddles two checkpoints. J5.L05 is enrichment. Assignment count alone would miss those differences. Retain the course graph and stable IDs where its prerequisite order works. Add an independent composition route alongside it where fixed patterns, 4/4 projects or a required style narrow the evidence. Keep these tasks optional and revisit the sequence if learners cannot enter without outside instruction.

## Coverage

Follow each linked review for the decision on each lesson, the unit songs, teaching sequence, checkpoint and remaining questions. The [exercise index](exercises.csv) records the individual items, skill references, required criteria and authored positive and negative case counts. Each row has an address in the source. It contains no answer text. Review status here means the material was examined by the course reviewers. The [two independent students](learners.md) tried selected routes through the actual player.

| Completed review | Lessons | Steps | Exercises | Step examples | Checkpoints | Checkpoint exercises | Unit songs | Authored cases including checkpoints |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [First sounds, rhythm, pitch, melody and triads · U00–05](foundations.md) | 43 | 299 | 306 | 108 | 5 | 24 | 5 | 1,089 |
| [Harmony, groove, form, colour and modulation · U06–17](core.md) | 87 | 607 | 727 | 207 | 8 | 39 | 12 | 2,395 |
| [Jazz, rhythm, sound and arrangement · J1–5, R1–3, A1–2](advanced.md) | 55 | 355 | 405 | 125 | 4 | 23 | 10 | 2,011 |
| Total | 185 | 1,261 | 1,438 | 440 | 17 | 86 | 27 | 5,495 |

Count a compound exercise and its children to keep the shared prompt visible. There are 55 such parents in lessons and six at checkpoints. An example can accompany an exercise on the same step. The 183 song activities comprise 165 contributions and 18 side activities. A checkpoint also has a recipe for drawing fresh questions, with 133 skill and family pairings across the recipes.

[Projects, transcription and repertoire](projects.md) covers 20 projects across 50 sessions. Seventeen composition briefs add 298 authored cases. Three transcription projects have 22 layer checks and a form map. The review covers the eight ladder levels, ten original transcription studies and all 37 repertoire records. Twenty-seven have playable scores. A playable setting and a historically verified edition are different claims. The new studies are original.

### What changed the decisions

| Severity at discovery | Problem and musical consequence | Change and evidence |
| --- | --- | --- |
| High | An unfamiliar notation, a vague first-note cue and preview messages could obscure the very change the student needed to hear. | Isolate the first C, connect it to index zero, name what the wrong answer played, suppress informational preview noise and keep actual errors. The beginner used two different correct endings on return. |
| High | A correct note somewhere could mask the wrong arrival, a missing part or a displaced accent. | Test the relevant beat, bar, phrase, player or return. Preserve alternatives that satisfy the sound. See the [foundations](foundations.md) and [core findings](core.md#findings-by-severity), including later checks of earlier tasks. |
| High | A label could substitute for a player, two equal attacks for competing pulses, or a nearly closed filter for audible work. | Check for independent sounding parts, actual changes and plausible audibility. Retain extreme filter sweeps that open. The [assessor](assessment.md) repeated the probes and tried playable alternatives. |
| High | Recognition alone could imply playing ability. A revealed or tutor-assisted transcription could count as independent. | Separate release, assisted work and unrevealed performances. Require direct work for playing claims and keep evidence across attempts. Preserve prior awards, music and progression. Check onboarding separately because the first saved sketch can lack an ordinary graded attempt. |
| High | A student could fulfil many prompts while relying on the opening code and never carrying a personal idea between pieces. | Every unit now offers a new piece from the tempo alone, a later transformation, optional listening and a chance to keep a revision and its reason. Earlier sketches remain available. These studies are voluntary. A pass cannot tell us whether the player took that route. |
| Medium | One view counted a microphone task as available in Quiet mode. A rhythm miss could leave a student uncertain which onset they had changed. | Show what is playable, distinguish missed and extra hits and explain the role of the hat and ride. Listen to the result of a prediction. Keep silent alternatives and check the same route on return. |
| Medium | Repeating one style, loop length or accompaniment could train a response to the template. | Preserve accompaniment cycles and audible controls across the comparison. Change the count, key, texture or role on return. Hear the last version before signing off a project. Require the tune through both AC1 arrangements. All formal project defaults still use 4/4. |

### Practice between pieces

The [practice guide](../../practice.md) connects the daily review, ear work, Studio, projects, goals, optional tutor and local recordings. The [catalogue](../../../content/index.ts) has 143 skills, 210 can-do statements, 28 milestones and 241 toolbox entries. These offer a way to find the next task. Read the actual attempt and the help used before drawing a conclusion about a player.

| Surface reviewed | What earns a place | Where the evidence stops |
| --- | --- | --- |
| Pulse, echo, reading, dictation and groove | Keep time through a gap. Separate the pulse from the played rhythm, then move one attack and rebuild it against the band. Switch between hearing and a visible count. | A tap result depends on latency and playback. Compare a performed return in a fresh groove. |
| Pitch, notation, keys, degrees, melody and intervals | Hum, imagine or locate an anchor. Predict the next sound, write it, compare and move to another register. | A correct interval name can conceal loss of tonic. Try a new key with only the opening note. |
| Chords, harmonic function, form and jazz | Follow bass and inner voices separately, recognise a return, then change a voicing under a held melody. Carry a guide tone into a new progression. | Names and spelling are retrieval aids. Check whether a line really leads somewhere and whether the player hears it. |
| Sound, coding and interleaved practice | Change a parameter at matched level, predict a temporal transformation, then choose the tool without being told which one to use. | Check the return of a whole phrase and the ability to undo a bad live edit. |
| 30 decks and 499 cards | Retrieve a name, spelling or count after a break. Use the answer immediately to play a sound or explain an error. Review scheduling and warm-ups spread the work. | Fluency with words can outpace hearing. Check unaided recall before replay, with an unfamiliar example on another day. |
| Listening room and writing | Forty contrasts, each with a solo and full mix, lead to 240 writing takes. Keep a first draft, diagnose rhythm separately, then compose an answer. Let a player hear one part without losing the backing on return. | After a reveal, try different material. A self-chosen recording and the learner's account supply information that automatic grades cannot. |
| Studio and performance | Begin in silence, revisit a sketch, compare versions, or enter through four templates. Practise a change at the next bar and recover from a miss. Export the idea to a portable Strudel expression. | Early examples can preview instruments before their graded introduction. Test the transition with novices. The sample walkthrough works independently of the optional local walkthrough material. Neither walkthrough is required. |

The drill families comprise 41 perceptual, 17 concept and 11 production families at 310 levels in total. Three families mix material from others. See [verification](verification.md) for a deterministic check across all levels and declared categories of the 66 underlying families. These draws test availability and internal consistency. They cannot establish that the generated difficulty curve fits a particular musician.

## What should a graduate be able to do?

Judge the portfolio in the route the player actually took. Someone who finished the core and arrangement track may never have studied jazz substitutions. A player who completed the rhythm track may have much stronger control of cross-rhythms than of synthesis.

| Ask for a performance | Where a graduate could show it | What to listen for without Oak |
| --- | --- | --- |
| Hear and analyse an unfamiliar excerpt | Dictation, the transcription ladder, X1, X2 and CF-T | Hold a pulse, locate a phrase boundary, sing or trace a bass movement and propose a chart. Identify the point where a first guess stopped fitting. |
| Turn a remembered idea into a piece | Write from silence, the unit songs and CF-A | Preserve an identity across a contrasting middle. Bring the idea back at an intentional moment and make the ending sound deliberate. |
| Play Strudel in time | Studio versions and live studies | Predict the next coincidence between two parts, change one on cue and recover from a missed entry without losing the form. Rebuild the change in a fresh session. |
| Make a musical argument | A project review, two saved versions and a later revision | Play the exact moment that changed the listener's attention. Explain the cost of the chosen version. Try another answer if the first one fails on different speakers. |
| Exercise a specialist skill | A jazz, rhythm or arrangement project | Follow one inner voice through new changes, regroup the same span against a steady pulse, or arrange the same melody for two different spaces. Choose a challenge the student actually studied. |

The strongest evidence would be a second performance on unfamiliar material after a break. Today's evidence establishes that Oak offers these opportunities and catches specific mistakes. How reliably a beginner becomes that musician remains an open question.

## What to test next

1. **High · Independent musicianship.** Run the [human protocol](learners.md) with novice programmers and uneven intermediate players, including Quiet users. Compare first attempts, answers after help, delayed retrieval and a clean outside Strudel session. Look for an intention before the code, a discernible alteration, a recovery and a reason for keeping it. Test whether students voluntarily choose the blank route. Change its placement if they consistently miss it.
2. **High · Repertoire.** Keep historical verification pending. Have a musician compare the source editions, pickups, adaptations and charts in the [project register](projects.md#historical-catalogue-and-answer-keys), beginning with the project settings. The [two new jazz settings](../course-practice.md#jazz-repertoire) have automated score comparisons. Check both against the cited editions.
3. **Medium · Musical breadth and listening.** Require a human jury exercise in a different meter and a sustained arrangement with an unfamiliar source. Compare versions on small speakers and headphones. Include stylistic specialists for swing, clave and the relationship between bass and percussion. Review cultural context and examples for traditions where a small set of patterns gives a narrow picture.
4. **Medium · Assessment and access.** Play borderline submissions for two independent raters. Recheck sparse pieces, long silences, envelope extremes, tap latency and disagreements about style. Test keyboard and screen-reader navigation, realistic microphones and Quiet equivalence with users. Preserve an intentional rest unless the task needs the missing entrance.

To resume, regenerate the index and compare it with the table. Follow a changed lesson into its next checkpoint, song, practice generator and project. Save a concrete counterexample, state the intended sound, try an alternative that should pass, rerun the [relevant checks](verification.md) and record the musical result beside the lesson. Reopen earlier work if the later piece exposes a missing prerequisite.
