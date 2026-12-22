import type { ToolEntry } from "@oak/content-kit";

// A small audible change to try on a first visit. The later demos already have their own cues.
const experiments: Readonly<Record<string, string>> = {
  "tb.label": "Play both parts. Change the kick on beat three to a snare. Can you still tap the hats?",
  "tb.s": "Count four beats. Swap the first and third sounds. Where is the low thump now?",
  "tb.setcpm": "Tap along at 120. Try 80 in its place and keep the four beats together.",
  "tb.mini.seq": "Swap the second and third sounds. Does the snare arrive earlier or later?",
  "tb.mini.repeat": "Change the 8 to 4. Count how many hats you hear from one kick to the next.",
  "tb.mini.rest": "Fill just the first gap with a hat. Keep counting through the other gap.",
  "tb.gain": "Move the loudest hat from beat one to beat three. Can you hear the new accent?",
  "tb.stack": "Double the hats and listen for the two kicks holding their places underneath.",
  "tb.bank": "Play the beat, then remove the bank call. Listen for a change in the snare.",
  "tb.mini.sub": "Add a third hat inside the first pair of brackets. Can you still clap with the snare?",
  "tb.mini.elongate": "Change the 3 to 1. Does the hat arrive earlier or later in the bar?",
  "tb.mini.hold": "Replace the first underscore with a crash. Listen for a second attack.",
  "tb.mini.replicate": "Change the 3 to 1. How much of the bar does the snare get now?",
  "tb.mini.alt": "Listen for the double snare every other bar. Swap the two endings.",
  "tb.label.mute": "Remove the underscore. Which part joins the kick?",
  "tb.meter.3-4": "Count one, two, three. Change the last hat to a snare and feel it lead into one.",
  "tb.meter.2-4": "Count in twos. Put two quick hats in the snare’s place. Keep your tap steady.",
  "tb.slow": "Count two bars, then change the factor to 1. When does the snare arrive?",
  "tb.fast": "Tap a steady four. Change the factor to 1 and count how many kicks fit now.",
  "tb.mini.stack": "Follow the lower notes by ear. Change just the top note of the last pair.",
  "tb.struct": "Move the gap from beat two to beat four. Keep the chords in the same order.",
  "tb.lastOf": "Hum the tune. In bar four it runs backwards. Change 4 to 2 and listen for earlier replies.",
  "tb.firstOf": "Compare the first two bars. Change 4 to 2 so the opening returns every other bar.",
  "tb.off": "Listen for the second voice just behind the first. Try a quarter-bar delay instead.",
  "tb.superimpose": "Follow the higher voice. Change the shift from 2 to 4 and compare the distance.",
  "tb.mini.maybe": "Remove the question mark. Which gaps disappear while the kick stays steady?",
  "tb.degradeBy": "Try .1, then .7. Which version leaves more air above the kick?",
  "tb.sometimesBy": "Compare 0 and 1, then try .5. Listen for a higher version of the same tune.",
  "tb.note": "Play the three Cs. Replace the highest one with the lowest and trace the new shape.",
  "tb.note.names": "Change the final C to F. Which ending sounds more settled?",
  "tb.note.accidentals": "Play the climb, then remove the sharp. Listen for two Fs at the same height.",
  "tb.note.midi": "Raise the last 60 by 12. Does it sound like the same note higher up?",
  "tb.transpose": "Try a shift of 0, then 12. Sing the same shape in both registers.",
  "tb.transpose.interval": "Try a minor third (3m) in place of the major third. Which line starts lower?",
  "tb.s.pitched": "Change the last E to C. Listen for the return to your starting note.",
  "tb.n": "Finish on 0 instead of 2. Hum each ending against the first note.",
  "tb.scale": "Change G4 to C4. Does the tune keep its shape?",
  "tb.n.range": "Change the last 7 to -7. Compare both endings with home.",
  "tb.mini.range": "Stop the climb at 4 instead of 7. Count how many notes now share the bar.",
  "tb.scale.patterned": "Replace the second tonic with F4. Sing the first note of each bar.",
  "tb.legato": "Compare .5 and 1. Listen to the gaps while tapping the same pulse.",
  "tb.arp": "Change the order to 2 1 0 1. Listen for the same chord going down first.",
  "tb.chord": "Change Am to A. Listen for the one note that brightens bar two.",
  "tb.voicing": "Follow the top note through the chords. Swap the middle two chords and listen again.",
  "tb.anchor": "Raise the anchor by an octave. Follow the top voice into the new register.",
  "tb.mode.below": "Lower the anchor to G4. Listen for the highest note of each chord.",
  "tb.dict.triads": "Replace Am with Cm. Which note moves down from the first chord?",
  "tb.add": "Swap 3 and 4 in the moving line. Hum the lowest note of each chord.",
  "tb.mode.root": "Change A3 to A4. Sing the roots while the chords move up an octave.",
  "tb.rev": "Sing what you expect before you remove the reversal. Check the first and last notes.",
  "tb.scaleTranspose": "Change 2 to -2. Which bar now starts lowest?",
  "scale.major": "Change the middle 4 to 7, or replace the second half with 5 6 7 to finish the climb.",
  "chord.triad": "Try A in place of Am. Sing the middle note of each triad.",
  "tb.room": "Compare 0 and .7. Listen to the space after the last note.",
  "tb.clip": "Try 1 in place of .3. Where did the gaps go?",
};

// A listening intention, never a spelling test. The learner may write just one part.
const prompts: Readonly<Record<string, string>> = {
  "tb.label": "Give the kick and the hats separate lines so you can change one part at a time.",
  "tb.s": "Make a four-beat loop with a low thump on one and a snare on three.",
  "tb.setcpm": "Set a four-beat bar to 120 BPM. Add a beat you can tap along with.",
  "tb.mini.seq": "Arrange four drum sounds in equal steps. Change the last one to surprise the ear.",
  "tb.mini.repeat": "Fit eight hats over two kicks using a repeat on each part.",
  "tb.mini.rest": "Write a beat with a gap just before the snare. Keep counting through the gap.",
  "tb.gain": "Keep one sound on every beat. Make just one beat stand out by changing its loudness.",
  "tb.stack": "Combine two rhythms in one named part. Can you tap each one separately?",
  "tb.bank": "Play a beat on another drum machine. Compare its snare with Oak’s usual snare.",
  "tb.mini.sub": "Split one beat into two quick hits without moving the next beat.",
  "tb.mini.elongate": "Give the first of two sounds three times as much space as the second.",
  "tb.mini.hold": "Hold a note for one extra slot. Listen for the next attack.",
  "tb.mini.replicate": "Repeat a hat three times, then give a snare one equally long slot.",
  "tb.mini.alt": "Write a beat that changes only its last hit every other bar.",
  "tb.label.mute": "Write two parts. Silence one in the code and bring it back.",
  "tb.meter.3-4": "Make a three-beat bar at 108 BPM. Let the first beat stand out.",
  "tb.meter.2-4": "Make a two-beat bar at 100 BPM. Give the two beats different sounds.",
  "tb.meter.odd": "Count seven eighths at 240 per minute. Let the accents group them in twos, then three.",
  "tb.meter.compound": "Make two big beats at 60 BPM, each split into three. Mark the second with a snare.",
  "tb.lastOf": "Write a four-bar idea. Make the last bar answer the others by reversing the tune.",
  "tb.firstOf": "Give a repeating tune a different opening once every four bars.",
  "tb.s.pitched": "Give a short tune an instrument. Compare two sounds playing the same notes.",
  "tb.const": "Write one rhythm. Give it a name and use it to play the kick and bass together.",
  "tb.set": "Write one chord progression and let it drive two parts. Check both parts change together.",
  "tb.note.names": "Write a tune with note names and octave numbers. Take it up an octave by ear.",
  "tb.note": "Use the same note name to make a melody that jumps between octaves.",
  "tb.note.midi": "Choose a note by number and return to it an octave higher.",
  "tb.note.accidentals": "Write a short climb with a sharp or flat between two natural notes.",
  "tb.n": "Count from home. Play a line that climbs by skips, then settles on its first note.",
  "tb.scale": "Choose a home note. Write a stepwise tune and move it to a new key.",
  "tb.arp": "Turn one chord into a tune. Start on its highest note.",
  "tb.chord": "Use chord symbols to move from major to minor and back.",
  "tb.voicing": "Let Strudel choose the notes of three chords. Follow one voice by ear.",
  // Pulse, groove and form
  "tb.slow":
    "Spread four different drum hits evenly over two bars. Tap four beats per bar. Which sound opens bar two?",
  "tb.fast":
    "Write a beat with a kick and a snare. Fit two copies into one bar while you keep tapping the original pulse.",
  "tb.mini.stack":
    "Play two piano notes together. Move just the upper note up a step, then back. Follow the lower note through the change.",
  "tb.struct":
    "Give two different chords the same rhythm. Leave beat two empty in each bar and bring the chord back on three.",
  "tb.off":
    "Make a two-note call. Let a higher voice enter half a beat later. Leave enough room to hear both endings.",
  "tb.superimpose":
    "Play a line of four notes with a second voice a third higher in the same scale. Hum the lower voice alone.",
  "tb.mini.maybe":
    "Keep a kick on one and three. Let chance decide whether a hat answers on four. Count the answers in eight bars.",
  "tb.degradeBy":
    "Write eight hats over a steady kick. Thin just the hats by chance. Try two amounts and keep the one you can still dance to.",
  "tb.sometimesBy":
    "Give a four-note line a chance of jumping up a third. Compare no jumps with all jumps before picking a chance in between.",
  "tb.arrange":
    "Write a two-bar opening and a busier two-bar answer. Bring the opening back unchanged. Count where the return begins.",
  "tb.signal":
    "Keep the kick steady. Make eight hats swell and fade over two bars. Tap when they reach their loudest point.",
  "tb.range":
    "Build from quiet to loud over four bars. Narrow the gap between your softest and loudest hits and compare the two builds.",
  "tb.segment":
    "Turn a rising wave into four separate pitches in a bar. Double the number of steps. Keep the climb the same length.",
  "tb.mask":
    "Bring a second part in for bars three and four of a four-bar groove. Leave the first part playing throughout.",
  "tb.swingBy":
    "Write eight hats against four steady kicks. Start straight and delay the second hat of each pair. Keep the kicks still.",
  "tb.swing":
    "Give four pairs of even eighths a long–short feel. Tap each beat and sing the second note just before your next tap.",
  "tb.early":
    "Anticipate a chord change by one eighth. Keep the bass on the downbeat and listen for the chord arriving first.",
  "tb.late":
    "Write two chord stabs with the kick on one and three. Delay only the chords by an eighth and listen for a reply.",
  "tb.velocity":
    "Write sixteen quiet hats. Bring out the first hat of each group of four until you can count the beats through the softer hits.",
  "tb.ply": "Turn each of four hits into a triplet. Keep tapping four while you count the twelve attacks.",
  "tb.swing.patterned":
    "Alternate a straight bar and a swung bar using the same eight hits. Keep a second part steady so you can feel the switch.",
  "tb.mini.polymeter":
    "Cycle three sounds against four even steps per bar. Count how many bars pass before the opening sound lands on one again.",
  "tb.mini.euclid":
    "Spread three bass notes over eight steps in a bar. Count the gaps all the way back to one. Aim for 3, 3, 2.",
  "tb.mini.euclid-rot":
    "Spread five rimshots over sixteen steps. Turn the pattern so the first hit leaves the downbeat. Keep the kick on one.",
  "tb.euclid":
    "Give a bell and a bass the same five evenly distributed starts over eight steps. Count the two short gaps.",
  "tb.euclidRot":
    "Start with two parts playing the same three hits over eight steps. Rotate just one by a step. Clap its answer against the other.",
  // Pitch, melody and harmony
  "tb.transpose":
    "Move a tune up seven half steps. Sing its first jump in both versions and check that its size stays the same.",
  "tb.n.range":
    "Start at home, dip to the scale note just below it, then jump back to home an octave above your starting note.",
  "tb.mini.range":
    "Climb a major scale from home to the next home in eight equal steps. Reverse the direction and keep the timing.",
  "tb.scale.patterned":
    "Repeat a four-note idea in a second key in bar two. Keep the steps the same. Hum the new starting pitch before it arrives.",
  "tb.legato":
    "Play one short tune in clipped notes, then join them up. Keep all the starts fixed and listen for the gaps.",
  "tb.transpose.interval":
    "Move four notes up a major third. Try a minor third instead and count the half steps between the two openings.",
  "tb.anchor":
    "Voice three chords below a chosen high note. Move that limit up an octave. Sing the new top line.",
  "tb.mode.below":
    "Hold a high melody note and fit two changing chords beneath it. Listen for any chord note above the tune.",
  "tb.dict.triads":
    "Voice a major chord, its minor version and the major again as three-note chords. Follow the note that changes.",
  "tb.add":
    "Build a stack of three scale notes. Move the whole stack up three scale steps, then back. Sing the lowest notes.",
  "tb.mode.root":
    "Play four chords with each root at the bottom. Hum the bass as the chords change and check it against the roots you chose.",
  "tb.rev":
    "Write a four-note call with uneven gaps. Answer with the whole pattern backwards. Where did the longest gap go?",
  "tb.scaleTranspose":
    "Repeat a two-bar motif one step higher in the key. Which of its jumps change size in half steps?",
  "tb.rootNotes":
    "Write a four-chord loop. Put each chord’s root in the bass on beat one. Change just the third chord and follow the low note.",
  "tb.dict.lefthand":
    "Put a compact piano part over the bass in a ii–V–I. Mute the bass. Which roots can you still hear in the piano?",
  "tb.n.chromatic":
    "Approach degree 5 from a half step below. Compare it with the plain scale step below 5. Keep the ending the same.",
  "tb.dict.guidetones":
    "Play only the thirds and sevenths of a major ii–V–I. Sing the note that holds at the first change, then follow it home.",
  "tb.voicing.n":
    "Turn two chord voicings into a tune. Start on the lowest note of the first and the highest of the second.",
  "tb.dict.ireal-ext":
    "Play ii–V–I with a ninth on ii and a thirteenth on V. Sing the pitch those two extensions share in a major key.",
  "tb.mode.duck":
    "Voice two chords below a held melody note. Keep the piano from doubling the tune. Compare the sound with the doubling restored.",
  "tb.offset":
    "Try two nearby voicings of the same major seventh chord. Keep the bass fixed and sing the bottom of the piano part.",
  "scale.major":
    "Sing steps 1, 2, 3, then write a different four-note answer that ends on 1. Remember that Strudel starts counting at zero.",
  "scale.minor":
    "Start on home, touch the minor third and return by step. Try the same numbers in major and listen for the note that moves.",
  "scale.harmonic-minor":
    "Write a minor ending that climbs a half step into home. Lower the leading note and sing the wider jump.",
  "scale.melodic-minor": "Climb from 5 through raised 6 and 7 to home. Compare that rise with natural minor.",
  "scale.major-pentatonic":
    "Use all five notes in a two-bar tune. Leave a gap, then answer using just two of those pitches.",
  "scale.minor-pentatonic":
    "Write a riff around 1, ♭3 and 4. Repeat the rhythm with 5 and ♭7, then come home.",
  "scale.blues":
    "Play from 4 to 5 through the blue ♭5. Delay the arrival on 5 and listen for the extra tension.",
  "scale.mixolydian":
    "Set a major chord under a tune that leans on ♭7. Raise it to 7 and compare the pull back to home.",
  "scale.dorian": "Over a minor chord, climb from 5 to the natural 6 and back. Try a flat 6 in its place.",
  "scale.lydian":
    "Hold a major chord while the tune moves from 3 through ♯4 to 5. Try a plain 4 over the same bass.",
  "scale.phrygian":
    "Hold a low home note. Let the tune lean on ♭2 and fall the half step to home. Repeat an octave higher.",
  "scale.locrian":
    "Over a half-diminished ii, move from ♭5 to 4. Resolve the phrase through V to the minor home chord.",
  "scale.altered":
    "Choose one altered tension over G7 and land a half step away on a note of C major. Sing the two pitches before you write them.",
  "scale.lydian-dominant":
    "Write a line over a dominant seventh that holds the ♯11 and then rises to 5. Hum the tension against the chord.",
  "scale.bebop":
    "Write a descending run of eight eighths over G7. Start on G. Check which notes land on the four beats.",
  "chord.triad":
    "Play a major triad, lower its third by a half step and bring it back. Keep the other two notes in place.",
  "chord.dom7":
    "Move from a dominant seventh to home. Sing the seventh of the first chord as it falls to the third of the next.",
  "chord.seventh":
    "Build a major seventh and a minor seventh on the same root. Find the two notes that need to move.",
  "chord.seventh-dim":
    "Play a half-diminished chord. Lower only its seventh to make it fully diminished. Compare the pull into a minor chord.",
  "chord.sixth-sus":
    "Hold a fourth above the root of a dominant chord, then let it drop to the third. Resolve to a major sixth chord.",
  "chord.alt":
    "Write a ii–V–i in minor. Add a flat ninth to V and let that pitch fall a half step as you reach home.",
  "chord.ext":
    "Hold E over Dm9 and G13. Follow it down to D over Cmaj9. Name the colour of the melody note on each chord.",
  // Sound design, arranging and recording
  "tb.room":
    "Play two short notes followed by silence. Add enough room to hear the tail without covering the second attack.",
  "tb.clip":
    "Write four piano notes. Shorten each one until you can hear four gaps. Leave the starting times alone.",
  "tb.lpf":
    "Write a low, buzzy riff. Take off the high edge until the pitch is still clear but the buzz recedes.",
  "tb.delay":
    "Leave two empty beats after a note. Put a quieter echo in that space and listen for the original attack.",
  "tb.distort":
    "Give a short riff a rough edge. Turn the output down to compare it fairly with the clean sound.",
  "tb.pan":
    "Separate two lines in stereo. Put one just left and one just right. Keep the low beat in the middle.",
  "tb.jux":
    "Send your tune to one ear and a backwards version to the other. Where do they meet? Try a shorter tune if the lines blur.",
  "tb.scope":
    "Hold one low note and watch its wave. Take it up an octave. Compare the number of repeats in the same time.",
  "tb.partials":
    "Build a steady tone with three harmonics. Take out just the second one. Compare the colour on a low note.",
  "tb.hpf":
    "Put a low bass under a busy higher line. Thin the bottom of the higher sound until the bass comes through.",
  "tb.bpf":
    "Give a bright source a narrow, telephone-like sound. Move the band up and listen for the change in colour.",
  "tb.lpq":
    "Darken a bass line with a low-pass filter. Bring out the edge at the cutoff and compare two amounts at a low volume.",
  "tb.lpenv":
    "Give each low note a bright start that quickly fades to a dark tone. Shorten the sweep and compare the pluck.",
  "tb.adsr":
    "Turn a held sound into a slow swell. Keep its start time fixed. Shorten the release so the next note begins clearly.",
  "tb.roomsize":
    "Place one short chord in two different rooms. Keep the amount of reverb steady. Which tail takes longer to fade?",
  "tb.delaytime":
    "Leave a gap after a note. Time its first echo to land halfway between beats. Calculate the gap in seconds from your tempo.",
  "tb.delayfeedback":
    "Play one short note with echoes. Keep the interval steady and vary how many repeats you can count before they fade.",
  "tb.orbit": "Put two parts on separate effect buses. Let one ring into a space while the other stays dry.",
  "tb.crush":
    "Make the drums grainy by reducing bit depth. Keep the melody clean and compare the quiet part of a hit.",
  "tb.coarse":
    "Give a chord a metallic edge by reducing its sample rate. Compare the high notes with an untreated version.",
  "tb.distorttype":
    "Use two different distortion shapes on the same short riff. Match the levels by ear before choosing one.",
  "tb.ftype":
    "Write a short bass pattern with a resonant filter. Compare a ladder filter with the default at the same cutoff.",
  "tb.penv":
    "Make a kick from a low sine wave. Start high and drop quickly. Adjust the fall until it feels like one hit.",
  "tb.drive":
    "Push a ladder filter into a rougher sound. Keep the cutoff fixed. Back off the drive until the low notes separate again.",
  "tb.density":
    "Put sparse crackles behind a steady beat. Turn them into a continuous patter. Keep the beat clear.",
  "tb.vib": "Hold a note, then give its pitch a gentle wobble. Change the speed without widening the wobble.",
  "tb.wt":
    "Sustain one pitch and move between two wave shapes. Slow the change enough to hear the two ends of the sweep.",
  "tb.phaser":
    "Add a slow swirl to a held chord. Double its speed and listen for the moving gaps in the sound.",
  "tb.tremolo":
    "Make a held chord pulse eight times per bar. Reduce the depth until the chord sounds smooth again.",
  "tb.lpmod":
    "Open and close a low-pass filter repeatedly on a held bass note. Keep the speed and change how far it opens.",
  "tb.fm":
    "Turn a pure tone into a bell. Try a whole-number frequency ratio and then a fractional one. Which rings more clearly?",
  "tb.unison":
    "Build a wide pad from a single supersaw voice. Add voices, then change their detuning. Listen for a steady centre.",
  "tb.pw":
    "Hold a pulse wave on a low note. Start with equal high and low times. Shorten just the high part and compare the buzz.",
  "tb.fscope":
    "Write bass and melody in two registers. Find both in the spectrum. Bring the melody down and check where they overlap.",
  "tb.chop":
    "Split a drum break into four equal slices. Keep the first and last. Swap the middle two and tap where the snare lands.",
  "tb.loopAt":
    "Fit a drum break to one bar of pulse. Spread it over two bars. Check which attacks still meet the pulse.",
  "tb.speed":
    "Slow a sampled sound until it drops an octave. Compare how much room it takes up before the next beat.",
  "tb.compressor":
    "Alternate a loud and a quiet hit. Compress the pair until they sit closer together but the accent still comes through.",
  "tb.postgain":
    "Add grit to a bass line. Adjust its level after the effect so it sits under the drums without losing the grit.",
  "tb.duck":
    "Hold a pad over four kicks. Give the kick room by dipping the pad each time it hits. Time the recovery to the next beat.",
  // Instrument choices
  "snd.drum.bd": "Play two low thumps in four beats. Move the second thump one beat later and count the gap.",
  "snd.drum.sd":
    "Put a snare on the second and fourth beats. Try a kick on the other two. Clap with the snare.",
  "snd.drum.hh":
    "Keep time with a closed hat. Fit eight ticks over four taps, then halve the number of ticks.",
  "snd.drum.cp": "Put a clap on beat three. Try a second one on four. Listen to the run into the next bar.",
  "snd.drum.rim":
    "Use a rimshot to answer the kick on the next beat. Try a snare in its place and compare the attacks.",
  "snd.drum.oh": "Open the last of four hats. Leave a space after the open sound so you can hear it ring.",
  "snd.drum.cr": "Mark the start of a two-bar phrase with a crash. Keep it out of the second bar.",
  "snd.drum.rd":
    "Keep four even beats on the ride. Add a quieter hat between them and listen for the longer ring.",
  "snd.drum.lt": "End a bar on a low tom. Approach it with two higher hits and follow their fall.",
  "snd.drum.mt": "Put a middle tom between high and low tom hits. Repeat the rhythm in the opposite order.",
  "snd.drum.ht": "Start a fill on the high tom. Give the last beat to a lower drum and return to the kick.",
  "snd.drum.sh":
    "Write eight shaker hits and accent every other one. Shift the accents onto the gaps between beats.",
  "snd.drum.cb": "Answer two kicks with a cowbell. Leave one beat empty so the bell stands out.",
  "snd.drum.tb": "Double the snare with a tambourine on beat four only. Compare the two snare hits.",
  "snd.jazzkit":
    "Write six ride hits in a swung bar and close the hi-hat on two and four. Listen for the kit’s ring.",
  "snd.brush": "Hold a brush sweep under two short snare accents. Listen for where each sweep begins again.",
  "snd.brk":
    "Fit a one-bar break to your pulse. Take it out of the second bar and keep the count with a kick.",
  "snd.drum.clave":
    "Write a two-bar son clave on wood. Reverse the order of the bars and feel where the three side falls.",
  "snd.drum.conga":
    "Put an open conga tone on the last eighth of each bar. Hear how it leads into a bass downbeat.",
  "snd.drum.bongo": "Alternate two bongo sounds on eighths. Give the beat a stronger attack and tap along.",
  "snd.drum.guiro":
    "Place a long scrape on the beat and two short ones in the gap. Keep the kick steady under them.",
  "snd.breaks":
    "Fit two different recorded breaks to the same two bars. Pick one and sing a bass rhythm against it.",
  "snd.foley": "Build a groove from two everyday noises. Use the sharper one to mark the backbeat.",
  "snd.fall":
    "Leave the last beat of a phrase for a falling brass sound. Compare it with an empty last beat.",
  "snd.speech": "Write a spoken count of four. Slow one word and keep the next word on its beat.",
  "snd.textures":
    "Lay a quiet noise bed under a sparse tune. Pull it out for the return. Listen during the rests.",
  "snd.sbd":
    "Play a synthetic kick against a bass note. Swap the kick for a sampled one and compare the low end.",
  "snd.piano":
    "Play a short piano tune that returns to its first note. Leave room to hear the last note fade.",
  "snd.wave.sine":
    "Play a pure, smooth tone on two pitches an octave apart. Compare the two sounds at a quiet level.",
  "snd.wave.triangle":
    "Play three gentle notes on a triangle wave. Compare the same notes on a sine and listen for the extra edge.",
  "snd.wave.square":
    "Use a hollow square wave for a short call. Let a smoother sound answer on the same pitches.",
  "snd.wave.sawtooth":
    "Play a low, bright sawtooth note. Move it up an octave and follow the buzz above the pitch.",
  "snd.plainbass":
    "Repeat a low note on beats one and three. Try a higher note on three and follow its return.",
  "snd.plainkeys":
    "Write three climbing notes on keys. End on your first pitch and listen for each fresh attack.",
  "snd.plainlead":
    "Play a two-note call on a clear lead. Answer with the same two pitches in the other order.",
  "snd.ebass": "Lock a plucked electric bass to two kicks. Let one extra note lead back to beat one.",
  "snd.acgtr":
    "Write a short acoustic guitar tune with a rest. Listen to the strings decay before the next note.",
  "snd.upright":
    "Play two low notes on upright bass, a fifth apart. Sing the upper one as the lower one returns.",
  "snd.rhodes":
    "Play a chord twice on electric piano. Leave a gap before the second attack and listen to the first chord fade.",
  "snd.organ":
    "Hold an organ chord under two short notes. Swap the organ for piano and compare what remains after the attack.",
  "snd.pad":
    "Sustain two chords on a soft pad. Hold one melody pitch through both and listen to how its colour changes.",
  "snd.fingerbass": "Use a fingered bass to jump from root to fifth. Keep the rhythm as the chord changes.",
  "snd.strings": "Hold a minor chord on strings and move one voice by a step. Keep the others still.",
  "snd.crunch":
    "Play a minor pentatonic guitar riff with a rough edge. Put one beat of silence before the repeat.",
  "snd.jazzgtr": "Play short seventh chords on guitar between beats. Let the bass mark the beats underneath.",
  "snd.cleangtr": "Pick a clean guitar phrase in eighths. Split its last eighth into two shorter notes.",
  "snd.horns":
    "Put a short brass chord just ahead of a bass downbeat. Repeat it squarely on the beat and compare.",
  "snd.trumpet":
    "Aim a trumpet tune at the third of a new chord. Hold that pitch long enough to hear it against the bass.",
  "snd.tenor":
    "Hold a saxophone note over a major chord and its minor version. Sing the chord note that changes below it.",
  "snd.vibes": "Write a swung call on a ringing mallet instrument. Leave a beat for the last note to fade.",
  "snd.mutetpt": "Play a short blues phrase on muted trumpet. Leave the second bar to a piano reply.",
  "snd.clav": "Play short, offbeat keyboard stabs against a steady kick. Leave a gap for the snare.",
  "snd.choir":
    "Sustain a soft vocal chord behind a keyboard line. Drop the voices out halfway through the phrase.",
  "snd.wave.supersaw":
    "Play one sustained chord on a wide synth. Compare the same chord on a single saw wave.",
  "snd.marimba": "Write a bouncing wooden mallet part. Leave one gap long enough to hear the ring die away.",
  "snd.kalimba": "Repeat a three-note thumb piano figure. Change the last note every other bar.",
  "snd.glockenspiel":
    "Put a high metal chime on just the last note of a phrase. Try it an octave lower to balance the tune.",
  "snd.noise": "Shape a quiet burst of noise into a short drum hit. Compare a fast and a slow decay.",
  "snd.wt":
    "Use an organ wavetable for a held note. Change the wave while keeping the pitch fixed and follow the colour.",
  "snd.wave.pulse":
    "Play a steady low pulse wave. Change its width while the notes repeat and listen for the thinner sound.",
};

export function experiment(tool: ToolEntry): string {
  const cue = experiments[tool.id];
  if (cue) return cue;
  if (tool.id.startsWith("snd.drum.")) return "Change the rhythm. Can you pick out this drum on each beat?";
  if (tool.kind === "sound") return "Keep the rhythm and change the sound. Compare how each attack feels.";
  return "Play the example, change one detail and listen for the difference.";
}

export function memoryPrompt(tool: ToolEntry): string | null {
  const prompt = prompts[tool.id];
  if (prompt) return prompt;
  if (tool.kind === "sound" && tool.catalog.signature.includes("bank("))
    return "Write four beats with this kit from memory. Keep the same hits and switch kits. Compare the length of the kick and the snap of the snare.";
  return null;
}

/** Keep only the pulse as scaffolding, except when setting it is the skill. */
export function memoryStart(tool: ToolEntry, code: string): string {
  if (tool.id === "tb.setcpm" || tool.id.startsWith("tb.meter.")) return "";
  const tempo = /^setcpm\([^)]+\)/.exec(code);
  return tempo ? `${tempo[0]}\n\n` : "";
}

export function hasPattern(code: string): boolean {
  return code.replace(/\/\/[^\n]*|^\s*setcpm\([^)]+\)\s*;?/gm, "").trim().length > 0;
}
