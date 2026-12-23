<div align="center">

<img src="app/src/onboarding/first-listen.webp" alt="A scarlet cardinal singing among oak leaves" width="100%">

# Oak

**Learn music theory by writing music in [Strudel](https://strudel.cc).**

[Listen to two endings · 12 seconds](https://raw.githubusercontent.com/fpl0/oak/main/docs/examples/two-endings.mp3) · [Download for Mac](https://github.com/fpl0/oak/releases/latest) · [Run from source](#run-from-source) · [Explore the course](#the-course)

</div>

Oak is a self-paced course for people who like to code and want to make music. Start with a pair of headphones. You can learn to read a score, pick out a bass line and write a song that changes key, even if you’ve never played an instrument.

The course runs offline on your computer. A typical session takes **15–25 minutes**. You can finish the whole course without an account, microphone or AI tutor.

## Can you hear one note change?

[Play the opening example](https://raw.githubusercontent.com/fpl0/oak/main/docs/examples/two-endings.mp3). You’ll hear the end of a loop and the start of the next pass, twice. Listen to the piano. Does it land on the same note when the tune comes back?

| Time | Last bar of the piano part | What to listen for |
| --- | --- | --- |
| 0:00 | `[4 ~ ~ ~]` | The piano plays G, leaves three beats of space, then starts again on G. |
| 0:06 | `[6 ~ ~ ~]` | The piano plays B. Try humming the next note before the band comes back. |

The drums, bass and chords stay the same. In the first lesson, **Hello, Loop**, you can hear the piano alone, bring the band back and choose your own ending. Save it as **Sketch 001**.

![Oak’s first lesson with four instruments playing, the Strudel score and a piano roll following beat three](docs/images/first-loop.png)

## Get started

On your first visit, choose **Begin → Start sound**. After you pick a style, **Play in Quiet mode** skips microphone and tutor setup. You can revisit both in Settings.

### Mac app

On an **Apple silicon Mac running macOS 13 or later**, download [Oak-macos-arm64.dmg](https://github.com/fpl0/oak/releases/latest/download/Oak-macos-arm64.dmg), open it and drag Oak to Applications. The [release page](https://github.com/fpl0/oak/releases/latest) also has a ZIP and SHA-256 checksums. The app includes the browser engine, server, lessons and sounds.

Oak is ad hoc signed and hasn’t been notarised by Apple. If macOS can’t verify the developer, follow [Apple’s first-launch guidance](https://support.apple.com/en-ie/102445). Only choose **Open Anyway** in **System Settings → Privacy & Security** if you trust the download.

### Run from source

Use macOS or Linux with [Bun](https://bun.sh) 1.4.4 or newer, [Node.js](https://nodejs.org) 26 or newer and a Chromium browser such as Chrome, Arc or Edge. Building the sounds from scratch requires **LAME 4.0** and **FLAC**.

```sh
git clone https://github.com/fpl0/oak.git
cd oak
bun install --frozen-lockfile
bun run sounds:mirror
bun run oak
```

Open [127.0.0.1:8787](http://127.0.0.1:8787). Use `bun run start` to reopen an existing build.

The first mirror downloads the source recordings and builds a 57 MiB pack. LAME writes its version into each MP3, so a different version can fail the [pack check](sounds/pack.lock.json). If you already have a matching `sounds/pack/v5`, copy it into place and run `bun run sounds:check` instead of rebuilding it.

## The course

**185 lessons across 270 sessions.** The other sessions are 17 checkpoints, 18 Transcription Gym sessions and 50 sessions spent making 20 capstone projects. Finished projects become tracks on your album, complete with version history, liner notes and artwork derived from your music.

| Path | Lessons | Sessions | What you’ll make |
| --- | ---: | ---: | --- |
| Core · U00–U17 | 130 | 191 | A groove, a melody over chords, bass lines, a song that moves to a new key |
| Jazz Harmony · J1–J5 | 23 | 35 | A walking bass, a swinging accompaniment and a new set of chords for a tune |
| Advanced Rhythm · R1–R3 | 16 | 21 | A groove in an odd meter and several rhythms that interlock |
| Arrangement & Sound · A1–A2 | 16 | 23 | A sound of your own, a chopped break and a complete arrangement |

The first four Arrangement & Sound lessons open after U03.L02. Jazz Harmony and Advanced Rhythm open after the U13 checkpoint. **The Oak** maps 143 skills to individual leaves. Select a leaf to find the lesson or review behind it.

### A day in Oak

1. **Warm up.** Today picks a short review from earlier sessions. Hear a phrase, sing it or imagine it, then check it against the piano.
2. **Try a prediction.** What if the highest note is also the quietest? Change the Strudel code, play it and follow the notes on the roll or staff. Oak checks the pitches, timing and harmony you wrote.
3. **Make something.** Add a part to a unit song, write a reply or start from silence. Compare takes at matched volume and keep the one you like.
4. **Come back to it.** Name the version, write down what changed and pin a goal to Today. Spaced reviews bring earlier skills back into the warm-up.

### Try it in Studio

Choose **Studio → Try four notes**. Play the phrase once, then stop.

```js
setcpm(90/4)

mel: note("c4 d4 e4 g4").s("piano")
```

Change `g4` to `c4`. Play and stop again. Use **Hear original** and **Hear mine** to compare. Which ending makes the start of the next bar easier to hear? **Add a beat** gives the piano a drummer.

### Write from silence

After your first two lessons, open **Practice → Write from silence**. Imagine a three-note signal, then make one in Studio. The editor starts with just the tempo. Come back after a break and see if you can find the signal again before you play the saved version.

Each of the 28 units opens a new [composition study](docs/practice.md#write-from-silence). By the end you can take that signal through a change of key, pass it between players or turn its rhythm into a groove in seven.

### Write by ear

The Listening room has **40 challenges and 240 writing takes**. Hear a line in the full band, isolate it, then write it from memory. Stuck on the rhythm? Check just the note starts. Once you have the line, write an answer and save both parts in Studio.

The [practice guide](docs/practice.md) covers **Move the note** in Sketch 001, **Try from memory** in the Toolbox, checking a bar by ear and transcribing your own recordings.

## Hear complete pieces

Each recording has a commented Strudel score. Follow one part through the arrangement, then try changing it in Studio.

| Recording | Listen for | Score |
| --- | --- | --- |
| [Night Bus](https://raw.githubusercontent.com/fpl0/oak/main/docs/examples/end-of-tree/renders/1-night-bus.m4a) · 2:53 | The last chorus lifting from D minor to E minor | [Strudel](docs/examples/end-of-tree/1-night-bus.js) |
| [Flip](https://raw.githubusercontent.com/fpl0/oak/main/docs/examples/end-of-tree/renders/2-flip.m4a) · 1:48 | A drum break cut into sixteen pieces and rearranged | [Strudel](docs/examples/end-of-tree/2-flip.js) |
| [Tide Engine](https://raw.githubusercontent.com/fpl0/oak/main/docs/examples/end-of-tree/renders/3-tide-engine.m4a) · 1:47 | A jungle beat dropping into half-time | [Strudel](docs/examples/end-of-tree/3-tide-engine.js) |
| [Clockwork](https://raw.githubusercontent.com/fpl0/oak/main/docs/examples/end-of-tree/renders/4-clockwork.m4a) · 1:32 | Seven eighth notes grouped **2 + 2 + 3** | [Strudel](docs/examples/end-of-tree/4-clockwork.js) |

## Your music and data

Oak is for one learner on one machine. Both editions use `~/.oak` by default. The local server listens on `127.0.0.1`, on port `8797` in the Mac app and `8787` from source. Use `OAK_DATA_DIR` for a separate learner when testing.

- **Backups.** Use **Settings → Data** to export or restore a backup. Leave audio included to keep recordings and album takes. Oak also keeps the last 14 daily database copies. [What gets saved](docs/practice.md#backups-and-resets)
- **Tutor.** Under **Settings → Tutor**, choose Off, Claude Code, the Anthropic API, Codex or Antigravity. Auto tries the Anthropic API first, then Claude Code. The provider receives your questions and relevant context. Grading runs locally. [Tutor settings](docs/practice.md#the-optional-tutor)
- **Network access.** The desktop app can check GitHub for new releases. You can turn this off in Settings. The optional [Switch Angel walkthrough](docs/practice.md#optional-walkthrough) requires separate local files. The core course and all three tracks work without them.

## Development

After [source setup](#run-from-source), use `bun run dev` for the watched server, app and content compiler. Open [127.0.0.1:5173](http://127.0.0.1:5173) for the development UI.

| Task | Command |
| --- | --- |
| Check types, lint, unit tests and desktop tests | `bun run check` |
| Install Chromium for Playwright | `bunx playwright install chromium` |
| Run browser tests or all checks | `bun run e2e` or `bun run check:full` |
| Validate one lesson | `bun run content:check U03.L09` |
| Build the Mac app after source setup | `npm --prefix desktop ci && bun run desktop:dist` |

- [Architecture, test commands and desktop releases](docs/development.md)
- [Lesson authoring](content/AUTHORING.md) and [Strudel style](content/STYLE.md)
- [Oak 3.0 curriculum review, evidence and open questions](docs/reviews/oak-3/README.md)
- [Previous course review](docs/reviews/course-practice.md)
- [The artwork behind the first lesson](docs/design/first-turn.md)

## Credits and licences

Oak is free software under the [GNU AGPL v3 or later](LICENSE). It uses [Strudel](https://codeberg.org/uzu/strudel) at the [revision pinned in this repository](scripts/strudel/pin.json).

The [opening comparison](docs/examples/two-endings.mp3) uses Oak’s [first loop](content/lib/first-loop.ts) and its [two-bar previews](app/src/onboarding/loop.ts). Piano samples come from Alexander Holm’s [Salamander Grand Piano V3](https://github.com/sfzinstruments/SalamanderGrandPiano) ([CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)), using Strudel’s MP3 selection. Oak trimmed, levelled, retuned and encoded Rhodes samples from Jeff Learman’s [jRhodes3d](https://github.com/sfzinstruments/jlearman.jRhodes3d) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). The bass by Andrea Biasior for FreePats and Oak’s 808 drums are CC0.

[Full library, sound pack and repertoire credits](docs/credits.md) · [First Listen illustration](docs/design/welcome-print.md)
