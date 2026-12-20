// Plain-language lesson previews. Keep the listening cue and the independent
// Make separate so Today can place each beside the right part of the session.
// The syllabus objective is an authoring contract, sometimes including answer criteria.
export type LessonAim = readonly [notice: string, make: string];
export const LESSON_AIMS: Readonly<Record<string, LessonAim>> = {
  "A1.L01": [
    "Hear how the bass and riff stand apart as their tones change.",
    "Build a richer sound one harmonic at a time with `.partials()`.",
  ],
  "A1.L02": [
    "Listen for the buzz at the start of a note.",
    "Filter the bass and use `.lpenv()` to bring back some brightness with each attack.",
  ],
  "A1.L03": [
    "Listen to the silence between notes.",
    "Give the bass and riff different shapes, a short pluck against a swell or a long tail.",
  ],
  "A1.L04": [
    "Follow the snare into the gaps.",
    "Give the quiet section a sense of space with a roomy reverb or echoes timed to the beat.",
  ],
  "A1.L05": [
    "Listen for grit in the bass and high ticks.",
    "Roughen one part of the opening loop and check its level against the clean sound.",
  ],
  "A1.L06": [
    "Follow the changes inside a held note.",
    "Add vibrato to the lead or make the chords shimmer, sweep or pulse through the build.",
  ],
  "A1.L07": [
    "Listen for the metallic edge of the riff.",
    "Adjust `.fm()` and `.fmh()` by ear to give one part a new voice in the last chorus.",
  ],
  "A2.L01": [
    "Track the bass, chords and tune as they shift in pitch.",
    "Write a four-bar verse where you can follow all three parts.",
  ],
  "A2.L02": [
    "Hear how the backing fills out as the chorus arrives.",
    "Keep the tune intact and add more notes or a new part underneath it.",
  ],
  "A2.L03": [
    "Follow the strings as they answer the tune.",
    "Write a second melody that can hold still or turn down as the first climbs.",
  ],
  "A2.L04": [
    "Count along with a drum break and catch the first beat that changes.",
    "Cut a new groove from the same eight slices.",
  ],
  "A2.L05": [
    "Listen for the tune above the chords.",
    "Use `.gain()` to keep the strings below the piano and the piano below the tune.",
  ],
  "A2.L06": [
    "Notice what changes under the tune at bar five.",
    "Carry one melody from a ballad into a driving groove with two changes of style.",
  ],
  "A2.L07": [
    "Track a tune as its sound changes from note to note.",
    "Pass it between two instruments so each note sounds exactly once.",
  ],
  "A2.L08": [
    "Listen for the first time all five parts play together.",
    "Write the fullest section first, then shape the others by taking parts away.",
  ],
  "A2.L09": [
    "Count through the change into the chorus.",
    "In a sixteen-bar song, let one part change early or late while others mark the turn.",
  ],
  "J1.L01": [
    "Keep four beats while the ride slips in extra taps.",
    "Write a long-short swing pattern with the hi-hat on two and four.",
  ],
  "J1.L02": [
    "Listen for a chord that changes on its second strike.",
    "Write four bars in F with a sixth chord and a suspended chord.",
  ],
  "J1.L03": [
    "Catch the moment the chords settle.",
    "Give the bass and piano a major ii–V–I in an eight-bar solo section. Try landing in a second key.",
  ],
  "J1.L04": [
    "Follow the top note as the chords change.",
    "Connect their thirds and sevenths in a line that barely has to move.",
  ],
  "J1.L05": [
    "Listen for a high line moving against the bass.",
    "Build lean chords by hand with the root below the third and seventh.",
  ],
  "J2.L01": [
    "Listen for a familiar lick at a new pitch.",
    "Move the whole trio up a fourth every four bars through three keys.",
  ],
  "J2.L02": [
    "Hold D in mind as the chords around it change.",
    "Turn the bridge towards D minor with a minor ii–V–i.",
  ],
  "J2.L03": [
    "Hear how a long note colours the chord beneath it.",
    "Write two ballad phrases that linger on ninths and thirteenths.",
  ],
  "J2.L04": [
    "Follow the vibes from one key to the next.",
    "Write a line that brings out G, then B♭, with notes that fit each chord’s scale.",
  ],
  "J3.L01": [
    "Hear the space between the bass and the piano.",
    "Leave roots to the bass and build four-note chords from the third or seventh.",
  ],
  "J3.L02": [
    "Compare the gap between the top and bottom voices.",
    "Open up four chords by dropping the second note from the top an octave.",
  ],
  "J3.L03": [
    "Listen for a chord that arrives ahead of the bass.",
    "Give the piano offbeat hits and leave space on the beats that follow.",
  ],
  "J3.L04": [
    "Trace the last bass note into the next bar.",
    "Write a walking line that approaches new roots by a half step or whole step.",
  ],
  "J3.L05": [
    "Hear how a bass note can change the chord above it.",
    "Stack fourths on the piano and choose a bass for a minor eleventh sound.",
  ],
  "J4.L01": [
    "Compare the pull of two endings.",
    "Write an eight-bar bridge in E♭ and lead back to the start with a four-chord turnaround.",
  ],
  "J4.L02": [
    "Catch where the harmony starts moving faster.",
    "Give a twelve-bar blues in F jazz changes and try a muted trumpet tune.",
  ],
  "J4.L03": [
    "Count the bars until a familiar riff returns.",
    "Use `arrange()` to give the trio a full AABA form with an eight-bar bridge.",
  ],
  "J4.L04": [
    "Listen for the opening tune over the trio.",
    "Read the next six bars from the page and finish the melody with its rhythm intact.",
  ],
  "J5.L01": [
    "Follow the bass under the same tune.",
    "Swap a dominant for one a tritone away and let the bass drop a half step into the next chord.",
  ],
  "J5.L02": [
    "Listen to the bass just before home.",
    "Give the last section a backdoor ending that brings the band back to F major.",
  ],
  "J5.L03": [
    "Hear two chords share a bar.",
    "Write a ii–V that leads to a chord other than home and check it against the tune.",
  ],
  "J5.L04": [
    "Follow the bass under the same melody.",
    "Try two ways to reharmonise the verse and listen for how each colours the long notes.",
  ],
  "J5.L05": [
    "Track each new home as the chords move quickly.",
    "Link their thirds and sevenths with short moves and a rhythm of your own.",
  ],
  "R1.L01": [
    "Hear how accents give some beats more weight.",
    "Set a drum pulse and start bass notes early, leaving gaps where the next accents would fall.",
  ],
  "R1.L02": [
    "Listen for the second hi-hat tick in each pair.",
    "Swing the sixteenths across the band and try changing the feel from bar to bar.",
  ],
  "R1.L03": [
    "Notice how the band meets on beat one.",
    "Write a funk groove with quiet snare notes around a strong backbeat on two and four.",
  ],
  "R1.L04": [
    "Listen for the part that answers the bass.",
    "Fit the bass, clav and guitar into one groove where each has room to play alone.",
  ],
  "R1.L05": [
    "Track a short riff against the kick.",
    "Write a figure for clav or percussion and shift its starting beat when it returns.",
  ],
  "R1.L06": [
    "Listen for a drum taking the hi-hat’s place.",
    "Pass one rhythm around the kit so no two drums strike at once.",
  ],
  "R2.L01": [
    "Count five beats and listen for the second kick.",
    "Write a bar of 5/4 where the kick starts a group of three, then a group of two.",
  ],
  "R2.L02": [
    "Hear seven eighths fall into short and long groups.",
    "Make the drums and bass agree on a 2+2+3 groove in 7/8.",
  ],
  "R2.L03": [
    "Keep six eighths steady as the accents shift.",
    "Write chords that switch between two big beats and three over the same drums.",
  ],
  "R2.L04": [
    "Listen for the moment the cowbell and kick meet.",
    "Play three even cowbell notes against two kicks for four bars.",
  ],
  "R2.L05": [
    "Count with the snare as the kick crosses the bar line.",
    "Use `%4` to repeat a three- or five-step kick figure over 4/4.",
  ],
  "R3.L01": [
    "Follow the bass against the kick and count its attacks.",
    "Give the verse a tresillo bass line over C and G7.",
  ],
  "R3.L02": [
    "Hear where the tune meets the clave.",
    "Write a two-bar phrase that fits one direction of the clave better than the other.",
  ],
  "R3.L03": [
    "Listen for the longest gap between clicks.",
    "Spread five bell hits as evenly as possible over sixteen steps and choose where to start.",
  ],
  "R3.L04": [
    "Keep the bass in mind when it drops out.",
    "Write a bass line and a piano figure that answers the two sides of the clave.",
  ],
  "R3.L05": [
    "Pick out the cowbell in a full son groove.",
    "Move its rhythm later in the last two bars while the other parts hold steady.",
  ],
  "U00.L01": [
    "Play a looping tune and pick out its parts.",
    "Change a few numbers on the `mel` line and listen for your new melody.",
  ],
  "U00.L02": ["Hold one note in mind as the tune moves away.", "Give your loop a low or high ending on C."],
  "U01.L01": [
    "Tap along with the kick drum.",
    "Write a beat in one line of Strudel, then change the tempo with `setcpm`.",
  ],
  "U01.L02": [
    "Keep counting to four when the drum drops out.",
    "Write a gap with `~` just before the song gets louder.",
  ],
  "U01.L03": [
    "Notice how the kick and snare take turns.",
    "Write a backbeat with each drum on its own line.",
  ],
  "U01.L04": [
    "Count the sounds between beats.",
    "Use `[ ]` to fit two hits into one beat and give the loud parts more energy.",
  ],
  "U01.L05": [
    "Follow long and short notes on a drum staff.",
    "Give one hit more time in the ending with `@` or `_`.",
  ],
  "U01.L06": [
    "Count one beat as “1 e & a”.",
    "Fit four hits into that beat to lift the last loud part of your song.",
  ],
  "U01.L07": [
    "Listen for the drum fill that signals a change.",
    "Write a four-bar groove with `< >` and give bar 4 its own fill.",
  ],
  "U01.L08": [
    "Compare a waltz with a four-beat groove.",
    "Make your own waltz by giving each bar three beats.",
  ],
  "U01.L09": [
    "Copy a groove by ear.",
    "Play with half time and double time to find the pace for the quiet part of your song.",
  ],
  "U02.L01": [
    "Follow a sound from low to high.",
    "Write an opening riff that plays the same note in three different octaves.",
  ],
  "U02.L02": [
    "Find middle C on the keyboard.",
    "Use four different white keys to write a riff in note names.",
  ],
  "U02.L03": [
    "Compare a half step with a whole step.",
    "Bring a black key into the riff and try both names for that note.",
  ],
  "U02.L04": [
    "Trace a tune on the treble staff.",
    "Write a melody that fits between middle C and the top line.",
  ],
  "U02.L05": [
    "Listen for a riff that returns at a different height.",
    "Move your own riff with `.transpose()` and keep its shape.",
  ],
  "U02.L06": [
    "Follow the last note as the instrument changes.",
    "Have both play your tune together, note for note.",
  ],
  "U02.L07": [
    "Echo a short tune.",
    "Write a call in a comfortable singing range, then leave a whole bar for a reply.",
  ],
  "U02.L08": [
    "Read a familiar tune from the treble staff into Strudel.",
    "Add reverb and listen to the space around each note.",
  ],
  "U03.L01": [
    "Find the note that makes a major scale feel settled.",
    "Write an opening tune on the white keys and bring it home.",
  ],
  "U03.L02": [
    "Match each step of the scale to a number in `n()`.",
    "Write a melody that visits three different degrees.",
  ],
  "U03.L03": [
    "Hear where the notes on either side of home want to go.",
    "Extend your tune below the scale or into the next octave.",
  ],
  "U03.L04": [
    "Listen to degree 7 pull up to home.",
    "Put that last small step into the lead-up to the loud part of your song.",
  ],
  "U03.L05": [
    "Hear one melody in two keys.",
    "Use a pattern in `.scale()` to bring your two bars back in F.",
  ],
  "U03.L06": [
    "Read a tune in G and hear where the sharp makes a difference.",
    "Write your own line in note names.",
  ],
  "U03.L07": [
    "Follow the flat keys around the circle of fifths.",
    "Listen for the note that needs a flat in your melody in F.",
  ],
  "U03.L08": [
    "Use do, re and mi to follow the same tune in different keys.",
    "Move your melody into a comfortable singing range.",
  ],
  "U03.L09": [
    "Listen for steps and leaps in a familiar tune.",
    "Write a mostly stepwise melody that makes one leap stand out.",
  ],
  "U03.L10": [
    "Find home and write a short tune by ear.",
    "Copy two bars at a different height by changing the numbers in `n()`.",
  ],
  "U03.L11": [
    "Listen for the pause in the middle of a tune.",
    "Finish the question in bar 4 and write a four-bar reply that comes home.",
  ],
  "U04.L01": [
    "Count the distance between two notes.",
    "Add a second voice that follows your melody a third above it.",
  ],
  "U04.L02": [
    "Compare the sounds of major, minor and perfect intervals.",
    "Move a second voice by name with `.transpose()`.",
  ],
  "U04.L03": [
    "Hear which pairs of notes clash.",
    "Use a comma to play two notes together, then let the clash resolve.",
  ],
  "U04.L04": ["Hear an interval going up, down and together.", "Play a bar of melody again at a new height."],
  "U05.L01": [
    "Hear three notes form a chord when they sound together.",
    "Stack thirds above the bass in four bars of your song.",
  ],
  "U05.L02": [
    "Listen to what changes when the middle note of a chord moves.",
    "Mix major and minor triads in your ending.",
  ],
  "U05.L03": [
    "Compare diminished and augmented triads.",
    "Try a restless chord in the lead-up to the first loud part of your song.",
  ],
  "U05.L04": [
    "Compare a chord played all at once and one note at a time.",
    "Turn your four chords into a pattern with `.arp()`.",
  ],
  "U05.L05": [
    "Hear the same chord with a different note at the bottom.",
    "Turn one of your triads upside down.",
  ],
  "U05.L06": [
    "Read the bass below the chords on two staves.",
    "Put a low root under each chord and listen for the downbeat.",
  ],
  "U05.L07": [
    "Follow one note through a change of chord.",
    "Arrange the voices by hand so they stay still or move a short way.",
  ],
  "U05.L08": [
    "Let `.voicing()` turn chord names into notes.",
    "Compare Strudel’s choices with the voicings you wrote by hand.",
  ],
  "U05.L09": [
    "Match the sound and shape of a triad to its symbol.",
    "Choose two chords to finish a four-bar chart.",
  ],
  "U06.L01": [
    "Hear seven different chords made from one scale.",
    "Move a stack of thirds with `.add()` to make your own loop.",
  ],
  "U06.L02": [
    "Follow a chord progression by its Roman numerals.",
    "Play it in G and listen for the chord that feels like home.",
  ],
  "U06.L03": [
    "Hear which chords pull away from home and which lead back.",
    "Give a four-bar ending that sense of a journey.",
  ],
  "U06.L04": [
    "Compare an ending that feels open with one that sounds finished.",
    "Write a pair of phrases with a pause halfway.",
  ],
  "U06.L05": [
    "Pick out the lowest notes in a chord loop by ear.",
    "Write your own bass rhythm around the first beat of each bar.",
  ],
  "U06.L06": [
    "Listen for the moment a familiar four-chord loop takes a turn.",
    "Start your version anywhere in the sequence.",
  ],
  "U06.L07": [
    "Compare doo-wop with three-chord rock.",
    "Reorder four chords into a doo-wop loop and choose where it begins.",
  ],
  "U06.L08": [
    "Hear the music gather speed while the beat stays steady.",
    "Fit more chord changes into a bar as the song builds.",
  ],
  "U06.L09": [
    "Write down a chord loop by ear, starting with the bass.",
    "Check each chord’s colour before playing your version.",
  ],
  "U06.L10": [
    "Hear the extra colour a seventh brings to a chord.",
    "Add another third to the triads in your four-chord loop.",
  ],
  "U06.L11": [
    "Trace a descending bass line under changing chords.",
    "Choose low notes that let the bass walk down by step.",
  ],
  "U06.L12": [
    "Listen to where the chords meet the drums.",
    "Give your chord line its own rhythm with `.struct()`.",
  ],
  "U06.L13": [
    "Hear the same chord shape slide outside the key.",
    "Move it by half steps and listen for the colour it keeps.",
  ],
  "U07.L01": [
    "Trace a tune’s rise and fall.",
    "Write two phrases that move mostly by step, with one high point in the second phrase.",
  ],
  "U07.L02": [
    "Listen for a shape that comes back over changing chords.",
    "Build four bars from it and move one copy with `.scaleTranspose()`.",
  ],
  "U07.L03": [
    "Which notes sound settled when a chord arrives?",
    "Give your tune a chord note to land on, often on beat 1 or 3.",
  ],
  "U07.L04": [
    "Listen for the step between two notes.",
    "Fill gaps in a tune by stepping through to the next note or stepping away and back.",
  ],
  "U07.L05": [
    "Notice the tension when the chord changes under a held note.",
    "Give your ending that pull and ease it by stepping down.",
  ],
  "U07.L06": [
    "Compare two phrase endings.",
    "Echo the question’s first two notes, then write a four-bar answer that comes home.",
  ],
  "U07.L07": [
    "Where does the piano leave space?",
    "Write a reply on `vox` that takes over while the piano rests.",
  ],
  "U07.L08": [
    "Compare a tune that starts on the beat with one that leads into it.",
    "Write a pickup in bar 0 that draws you into bar 1.",
  ],
  "U07.L09": [
    "Follow the long and short notes of a waltz.",
    "Choose a chord for each bar and put the tune and chord names on one page.",
  ],
  "U07.L10": [
    "Find the bar you remember when the music stops.",
    "Bring it back, unchanged or shifted, to make a four-bar hook.",
  ],
  "U07.L11": [
    "Follow a motif as it changes direction and starting point.",
    "Give a second voice the same notes a little later in the bar.",
  ],
  "U08.L01": [
    "Listen for the low note that supports each chord.",
    "Start each bar of your bass line on the root and choose its rhythm.",
  ],
  "U08.L02": [
    "Compare three bass rhythms under the same chords.",
    "Make your own line move between roots, fifths and octaves.",
  ],
  "U08.L03": [
    "Follow the bass across a bar line.",
    "Lead into two chord changes with a note just above or below the next root.",
  ],
  "U08.L04": [
    "Listen for the kick between beats.",
    "Share a rhythm with the bass using `.struct()` so both sounds hit together.",
  ],
  "U08.L05": [
    "Take down a bass line by ear.",
    "Match each chord change with its root and choose a bass sound for the quiet section.",
  ],
  "U08.L06": [
    "Make one low rhythm out of two sounds.",
    "Hear where the kicks leave gaps and put bass notes there in every bar.",
  ],
  "U09.L01": [
    "Find the breath between two phrases.",
    "Echo your opening idea and bring the tune home in bar 8.",
  ],
  "U09.L02": [
    "Listen for what lifts a chorus above a verse.",
    "Use `arrange()` to bring both sections back with their own chords and tune.",
  ],
  "U09.L03": [
    "Compare a repeating verse with a song that goes somewhere new.",
    "Write an AABA song with a bridge that leads back to A.",
  ],
  "U09.L04": [
    "Which entrance gives the chorus more lift?",
    "Build towards it over four bars by changing the rhythm, volume or tune.",
  ],
  "U09.L05": [
    "Listen for each instrument’s entrance.",
    "Use `.mask()` to bring in chords, bass and tune on different bars of your intro.",
  ],
  "U09.L06": [
    "What tells you the music is about to stop?",
    "Shape an eight-bar ending with a fade, a final hit or parts dropping out.",
  ],
  "U09.L07": [
    "Start from the fullest sound in a loop.",
    "Carve out three sections by leaving out notes, bars or whole parts.",
  ],
  "U10.L01": [
    "Track a tune as it turns from major to minor.",
    "Write a bridge that brings out the lowered third and sixth.",
  ],
  "U10.L02": [
    "Compare tunes that share a home note with tunes that share a set of notes.",
    "Use `.scale()` to move the band into minor.",
  ],
  "U10.L03": [
    "Work out how far each note sits from home.",
    "Write a verse in A minor using the lowered third, sixth and seventh.",
  ],
  "U10.L04": [
    "Listen for major chords inside a minor key.",
    "Mix two of them with a minor chord in the four bars before the chorus.",
  ],
  "U10.L05": [
    "Hear how a tune can steer the same chords towards a different home.",
    "Write a chorus over a four-chord minor loop.",
  ],
  "U10.L06": [
    "Compare the last step up to home with and without a raised seventh.",
    "Give the chorus a stronger pull back to A minor.",
  ],
  "U10.L07": [
    "Follow the bass from chord to chord.",
    "Build an opening on four descending notes, with a chord on each one.",
  ],
  "U10.L08": [
    "Find the wide gap in a rising minor tune.",
    "Smooth the climb home by raising the sixth and seventh in your ending.",
  ],
  "U10.L09": [
    "Pick out the opening of Go Down Moses by ear and read the answer from the page.",
    "Join them in a ballad with `.delay()`.",
  ],
  "U11.L01": [
    "Listen to the first note against the chord.",
    "Try a major pentatonic tune, then change a note or rest and hear what shifts.",
  ],
  "U11.L02": [
    "Does the riff feel different when the bass joins in?",
    "Write a guitar opening in A minor pentatonic and try a well-placed rest.",
  ],
  "U11.L03": [
    "Catch the rub between the guitar and organ.",
    "Add a blue note to a riff over two alternating chords.",
  ],
  "U11.L04": [
    "Follow the highest note as the piano chords change colour.",
    "Turn both chords under your riff into dominant sevenths.",
  ],
  "U11.L05": [
    "Count three groups of four bars with the bass.",
    "Build a twelve-bar blues chorus and reshape the riff.",
  ],
  "U11.L06": [
    "Hear how a blues can leave home sooner.",
    "Write a chorus in G with a quick change and a turnaround into the next chorus.",
  ],
  "U11.L07": [
    "Listen for the long and short gaps in a shuffle.",
    "Use `.swingBy()` on the hats and riff and choose how far they swing.",
  ],
  "U11.L08": [
    "How does the organ answer the guitar?",
    "Repeat a two-bar call and write a different reply each time.",
  ],
  "U12.L01": [
    "Listen for a melody note inside a chord.",
    "Give the chorus a new colour with major and minor seventh chords.",
  ],
  "U12.L02": [
    "Trace a half-step change inside a chord.",
    "Use major and dominant sevenths to give your verse moments of rest and pull.",
  ],
  "U12.L03": [
    "Trace the bass out of a tense chord.",
    "Use a diminished or half-diminished seventh to lead into the next chord of your bridge.",
  ],
  "U12.L04": [
    "Listen for the top line as the roots climb and fall.",
    "Build a loop of seventh chords from the notes of C major.",
  ],
  "U12.L05": [
    "Hear when one note can stay over a bass change.",
    "Link the thirds and sevenths of eight chords in a minor key.",
  ],
  "U12.L06": [
    "Pick out the keyboard between bass and guitar.",
    "Write left-hand chords for a trio and give them a rhythm with `.struct()`.",
  ],
  "U13.L01": [
    "Listen for a chord arriving before the beat.",
    "Use `.early()` to move the Rhodes ahead and let the chords ring through.",
  ],
  "U13.L02": [
    "Pick out the quiet snare strokes between accents.",
    "Use `.velocity()` to add ghost notes around a strong backbeat.",
  ],
  "U13.L03": [
    "Count through a held piano note.",
    "Use `@` to carry offbeat notes across the beat in your own tune.",
  ],
  "U13.L04": [
    "Follow the kick as it moves against a steady snare.",
    "Fit two bars of 6/8 into one of 12/8 and write a 6/8 backbeat.",
  ],
  "U13.L05": [
    "Listen for three even notes inside a beat.",
    "Give the bridge that rolling rhythm with `.ply(3)` on the piano or hats.",
  ],
  "U13.L06": [
    "Take down a funk rhythm by ear.",
    "Answer it with a kick pattern that hits between beats and leaves space afterwards.",
  ],
  "U14.L01": [
    "Listen to the note just below home as the scale changes.",
    "Keep G in the bass and give a guitar riff a lowered seventh.",
  ],
  "U14.L02": [
    "How much can one chord change a familiar riff?",
    "Write a guitar riff for your Mixolydian verse and choose where F major pulls away from G.",
  ],
  "U14.L03": [
    "Listen for the lift of a major chord in a minor groove.",
    "Pair D minor with G major and write a Dorian chorus.",
  ],
  "U14.L04": [
    "Follow the raised fourth against a held chord.",
    "Give it room to ring in a melody over an F Lydian opening.",
  ],
  "U14.L05": [
    "Hear how close the note above home can sound.",
    "Build a Phrygian guitar riff around two notes a half step apart.",
  ],
  "U14.L06": [
    "Compare six scales over one bass note.",
    "Choose a mode and bring out its distinctive note with guitar and chords.",
  ],
  "U15.L01": [
    "Catch a half step leading into a melody note.",
    "Lead into a neighbour from two different notes outside the key in your intro.",
  ],
  "U15.L02": [
    "Can you hear G coming before it arrives?",
    "Lead into G with its own dominant seventh and bring out the raised note in the tune.",
  ],
  "U15.L03": [
    "Follow a chord that briefly sounds like home.",
    "Lead into it with its own dominant seventh and give the melody the new chord’s outside note.",
  ],
  "U15.L04": [
    "Compare a bass leap with a half-step approach.",
    "Use a diminished seventh in your bridge and let the bass climb a half step into the next chord.",
  ],
  "U15.L05": [
    "Follow a chain of chords back to C.",
    "Write an ending with three dominant sevenths in a row and add short horn accents.",
  ],
  "U15.L06": [
    "Find two moments when a ballad leaves the key.",
    "Choose two places in your solo to lead into a chord with its own V7.",
  ],
  "U16.L01": [
    "Follow a single note as a chord turns minor.",
    "Borrow F minor for a verse where C major still feels like home.",
  ],
  "U16.L02": [
    "Hear how a rising bass carries a chorus home.",
    "Bring two chords from C minor into a climb that ends on C major.",
  ],
  "U16.L03": [
    "Catch the guitar’s answer to a new bass note.",
    "Bring E♭ major into a four-bar opening riff in C.",
  ],
  "U16.L04": [
    "Hear how changing one note can brighten the last chord.",
    "Write a bridge that starts in A minor and ends in A major.",
  ],
  "U16.L05": [
    "Follow a held sax note as the bass moves.",
    "Give Aura Lee two new chords that fit the tune without changing a single note.",
  ],
  "U17.L01": [
    "When does a new key start to feel like home?",
    "Use a chord shared by C and G to guide your verse between them.",
  ],
  "U17.L02": [
    "Trace the opening notes of two choruses.",
    "Lift the chords, bass and tune into a higher key for the final chorus.",
  ],
  "U17.L03": [
    "Keep the first home note in mind and listen for a new one.",
    "Write a bridge that moves from a major key into minor.",
  ],
  "U17.L04": [
    "Find the key change by ear and take down the tune across it.",
    "Write a bass line that follows the roots in both keys.",
  ],
};
export function learnerObjective(id: string, fallback: string | null = null): string | null {
  return LESSON_AIMS[id]?.join(" ") ?? fallback;
}
