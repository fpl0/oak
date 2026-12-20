<div align="center">

<img src="desktop/build/icon.svg" width="88" alt="">

# Oak

**A music-theory course you take by writing real music in Strudel.**<br>
From pulse and pitch to modes, jazz harmony and transcription, 15–25 minutes a day — for programmers with no musical training, running entirely on your own machine.

[Download](https://github.com/fpl0/oak/releases/latest) · [Run from source](#2-or-run-from-source) · [What's inside](#whats-inside) · [How it works](#how-it-works)

</div>

---

Oak teaches you to compose music and work out what you hear using [Strudel](https://strudel.cc). You can start without reading music or playing an instrument. Listen to a short phrase, change a sound or a note in the code and play it again. The roll and staff show where your notes fall in time.

- **185 lessons across 270 sessions.** The 18 core units lead from a steady beat to writing a song that changes key. Three further tracks cover jazz harmony, advanced rhythm, and arrangement and sound.
- **A song for each music unit.** Add a part, listen to it in the band and keep a take. The 20 capstones build a personal album.
- **Practice by ear.** Compare recordings, rebuild a missing part, then transcribe a fresh phrase without choices. Answer it with a phrase of your own. The transcription ladder also accepts your recordings.
- **An optional tutor.** Ask about a note, a line of code or a mistake. Four levels of help let you choose how much to see. Oak’s musical checks decide the grade.
- **A macOS app** — `Oak-macos-arm64.dmg` bundles Chromium, Bun, the course and the sound pack; on Linux, or if you prefer, run it from source in Chrome, Arc or Edge.

Oak needs no account. Its server listens on `127.0.0.1` and keeps your progress in a local SQLite file in `~/.oak`. If you choose a tutor provider, the questions and context you send go to that provider.

## Contents

- [A daily session](#a-daily-session)
- [Install](#install)
- [What's inside](#whats-inside)
- [How it works](#how-it-works)
- [Development](#development)
- [Documentation](#documentation)
- [Project layout](#project-layout)
- [Known limitations](#known-limitations)
- [Credits and licences](#credits-and-licences)

## A daily session

| | |
|---|---|
| **Warm-up** | About 5 minutes. Spaced-repetition drills, always opening with an easy win. Ear trials are generated fresh each time, in a new key, register and instrument. |
| **New** | About 10 minutes. The next lesson, run as **Predict → Run → Investigate → Modify → Make**. You hum what you think the code will sound like, run it, explore it, then change it while automatic checks grade what you wrote. |
| **Make** | About 4 minutes. A 2–8 bar sketch over a backing band in your chosen flavour — pop, indie, jazz-soul or funk. Even on day 3 it sounds like a song. |
| **Coda** | About 1 minute. What you can now do, any tool you just unlocked, a note from the tutor, and a preview of what's next. |

The **Music Workbench** keeps three views linked — the Strudel editor, a piano roll labelled with scale degrees, and staff notation. Click a note in any view and it lights up in the other two.

## Install

Oak runs two ways: as a **desktop app** on an Apple silicon Mac, or from a **source checkout** served by Bun and opened in your browser. Both keep your progress in `~/.oak`.

### Requirements

- **Desktop app:** macOS 13 or later on Apple silicon
- **From source:** macOS or Linux, [Bun](https://bun.sh) ≥ 1.4.4 and Node ≥ 26, and a Chromium-based browser (Chrome, Arc or Edge)
- Headphones, and a microphone if you want to sing
- *Optional, for the tutor:* [Claude Code](https://claude.com/claude-code) signed in to your Claude account, an Anthropic API key, or a signed-in Codex or Antigravity CLI

### 1. Get the app

**Download** `Oak-macos-arm64.dmg` (265 MB) from the [latest release](https://github.com/fpl0/oak/releases/latest), open it and drag **Oak** to Applications. A zip of the same app and a `SHA256SUMS` file are attached to the release too.

The app is ad hoc signed and not notarised by Apple, so the first time you open it: right-click **Oak** → **Open** → **Open**. (Or run `xattr -dr com.apple.quarantine /Applications/Oak.app`.)

The app bundles Chromium (via Electron), Bun, the course and the sound pack, and runs the same local server as the source version on `127.0.0.1:8797` — not 8787, so it can run beside `bun run start`. Progress lives in the same `~/.oak`, so the two share it. The server log is at `~/Library/Logs/Oak/server.log`, and the tutor finds `claude`, `codex` and `agy` on your login shell’s `PATH`.

**Or build the app yourself** from a source checkout (step 2), after `bun run build` and `bun run sounds:mirror`:

```bash
cd desktop && npm install && npm run dist   # the DMG and zip land in desktop/release/
```

From `desktop/`, run `node scripts/smoke.cjs` to exercise the packaged app. Pass the path to another local `Oak.app` to test that build. The check creates a temporary learner and browser profile, starts the bundled audio, edits and saves a phrase in Quiet mode, then reopens it after relaunch. It also checks the window controls and opens the next activity on The Oak.

`OAK_SRC=<checkout>` stages from another checkout, such as a clean worktree of a release commit.

**Releasing** (maintainers): bump `"version"` in `desktop/package.json`, commit and push, then

```bash
desktop/scripts/release.sh 1.3.3 --dry-run   # print every step, run nothing
desktop/scripts/release.sh 1.3.3             # or: cd desktop && npm run release -- 1.3.3
```

It builds the commit (`--sha`, default `HEAD`) in a clean worktree with the sound pack copied in, packages it, writes `SHA256SUMS`, publishes the GitHub release (notes default to the commit subjects since the last tag; `--notes-file` to write your own), points the blog post's links at the new version (edits only; you commit and push), moves the old `/Applications/Oak.app` to the Trash and installs the new one, then removes the worktree. It refuses to start if the version is not newer than the last tag, `desktop/package.json` disagrees, the commit is not pushed, `gh` is not signed in, or the sound pack is missing. Each outward step asks first unless `--yes`; skip steps with `--no-publish`, `--no-blog`, `--no-install`.

### 2. Or run from source

```bash
git clone https://github.com/fpl0/oak.git
cd oak
bun install
bun run sounds:mirror   # builds the 54 MB pack once from pinned sources (needs lame and flac); checked against sounds/pack.lock.json
bun run oak             # builds the app and starts the server
```

`sounds:mirror` re-encodes the pitched instruments to MP3 with `lame`, and LAME writes its version into every file, so the result matches the lock only with the LAME it records: **LAME 4.0** (`lame --version` prints `LAME 64bits version 4.0`). With any other version the check stops at the first MP3 and says so. Then either install LAME 4.0, or copy `sounds/pack/v4` from a machine that already built the pack — a frozen `sounds:mirror` reuses every file whose bytes match the lock and needs neither `lame` nor `flac`.

Then open <http://127.0.0.1:8787> and follow onboarding. It unlocks audio, calibrates your headphones, microphone, vocal range and tap latency, and plays your first loop within about 90 seconds.

After the first build, `bun run start` serves the existing build without rebuilding.

> **Tip:** set `OAK_DATA_DIR` to keep data somewhere other than `~/.oak` — for example a throwaway directory while you experiment.

### The tutor

Choose a provider or turn help off under **Settings → Tutor**. The whole course works with the tutor off. Open **Practice → Quick ear practice** for a short listening comparison on your device. The same exercises are available in **Ear practice** in the tutor panel. Compare two loops by ear, see the Strudel, then predict the third loop. Choose **Write by ear** to try two unfamiliar loops for the same skill. Listen, play your version and check the first difference. Once the sounds match, write a reply and explain what you changed. Oak counts repeating answers of up to eight bars. You can also choose where to end. Save both lines together in Studio or draft a question in the tutor panel. Nothing in Ear practice uses a lesson hint or earns a grade. You decide whether to send a question.

In **Write by ear** or **Follow a melody**, **Draft a tutor question** offers a question about the listening problem you’re working on. This opens General chat when the tutor is ready. The question is editable and leaves out your score, recording and code. Use **Back to my music** to try the advice.

**Ask** shows questions for the current step. Choose one or write your own. The panel keeps unfinished questions separate for each step while the app is open. Check the context chips before sending. You can leave out your answer, selected lines or result. These choices stay with that thread until reload. The provider receives your message, the included context and relevant conversation history. A review uses the saved version of your music. An explicit hint request counts toward the step’s hint ladder.

- **Codex** uses your local `codex` login through Oak’s ACP adapter. Check the login with `codex login status`.
- **Antigravity** starts `agy acp` on the same Mac. Check the login with `agy login --status`.
- **Claude CLI** — runs on your own Claude plan through the `claude` command. If `claude auth status` reports you're signed in, it works with no further setup. Oak gives the CLI no built-in tools; its five learner tools are served over a local MCP endpoint, bound to each turn by a random token.
- **Anthropic API** — paste a key on the same page, or set `ANTHROPIC_API_KEY` in `.env.local`. A pasted key is stored at `~/.oak/secrets/anthropic.key` with mode `0600` and is never sent to the browser. Usage and an estimated cost are shown in Settings, with a soft warning.

The default, **Auto**, uses an API key if there is one, then a signed-in Claude CLI, and otherwise turns the tutor off. Codex and Antigravity are opt-in. Their usage is billed or limited by your provider. Oak cannot estimate their cost.

### Your data

| Path | What it holds |
|---|---|
| `~/.oak/oak.db` | SQLite, the single source of truth: progress, goals, SRS cards, sketches, album, tutor threads |
| `~/.oak/audio/` | Your recordings and imported audio |
| `~/.oak/album/` | Audio for your album tracks, one file per version and take |
| `~/.oak/backups/` | Daily automatic database copies (the newest 14 are kept), plus any you make by hand |
| `~/.oak/secrets/` | A pasted Anthropic API key, if any |

**Settings → Data** lets you export and restore a full backup. Audio is included by default. **Restart course** takes you back to Welcome and clears course progress, goals, reviews and streaks while keeping your music, tutor history and settings. **Erase all data** also removes your work and audio. Export with audio first if you plan to use that option.

For a quick copy of the database from the command line (safe while the server runs):

```bash
bun run db:backup
```

## What's inside

### Curriculum

| Part | Units | Lessons | What it covers |
|---|---|---:|---|
| Core | U00–U04 | 34 | Onboarding, pulse & rhythm, pitch, keyboard & treble staff, the major scale & degrees, intervals |
| | U05–U09 | 46 | Triads, diatonic harmony, melody, bass lines, form |
| | U10–U13 | 29 | Minor, pentatonic & blues, seventh chords, rhythm II |
| | U14–U17 | 21 | Modes, secondary dominants, borrowed chords, modulation |
| *Jazz Harmony* | J1–J5 | 23 | Swing and the ii–V–I, minor ii–V and colour, voicings, comping and walking bass, forms, substitution & reharmonisation |
| *Advanced Rhythm* | R1–R3 | 16 | Feel and the pocket, odd meters & cross-rhythm, clave & Euclidean rhythm |
| *Arrangement & Sound* | A1–A2 | 16 | Sound design, arrangement & mix |

The core includes 13 checkpoints, 30 capstone sessions and 18 Transcription Gym sessions. The tracks add four checkpoints and 20 capstone sessions. The tracks open as the core reaches them — the first *Arrangement & Sound* lessons after U03.L02, *Jazz Harmony* and *Advanced Rhythm* after the U13 checkpoint.

### Features

- **First session.** Listen to the players join, change the last piano note and compare your version with the original. Choose **Play in Quiet mode** to go straight to listening and Sketch 001. You can set up the tutor and microphone later in Settings.
- **Studio.** Choose **Try four notes**, press Play, stop, change `g4` to `c4` and play it again. Listen to the original and your version. **Match a new ending** plays another ending for you to find by ear. Type your guess in Strudel, press Play and stop to compare. Keep it or restore your edit. Add a beat, play it, then stop and choose **Answer over this beat**. Change the selected note in bar two. **Hear both bars** plays the draft once. Press **Play** to save. You can also use **Write two bars** without a beat. **Follow course** introduces controls as your music and lessons grow. **All tools** opens the full Studio at any time and keeps your current music, position and edits. After you play two bars of your own, try an eight-bar piece. Link a returning idea to its first statement or make the return different. In **Final listen**, mark a bar and hear two versions of that passage before choosing.
- **Compare and revise.** Choose **Compare** on an earlier version to loop both drafts at matched volume. Switch on a beat or choose **Hear from start**. In **Name version** you can write down what changed and why. Find it again under **Versions → Read note**.
- **Warm up with two notes.** Search Practice for “jump”. Listen to a known starting note and a second pitch on another instrument. Try the second pitch in Strudel. **Count on the piano** lets you hear one key at a time. When the notes match, try carrying the same jump to a new starting note before you hear the answer.
- **Follow a melody.** From Practice or Transcribe, hear three notes alone and with the band. Write each line from scratch. Use **Find the first note** to compare a pitch with the opening beat. After keeping both guesses, hear a single jump, try both an octave lower or **Start both on C4** to check the distances. **My melody progress** keeps the first results separate from revisions. Try the next round with the band first, or take your line into Studio to write an answer.
- **Transcribe by ear.** In **Your own audio**, choose **No file? Try an Oak recording**. Nine duets and nine band pieces open with a waveform and blank Strudel editor. Pick by title to revisit a piece while keeping earlier takes. Start with two pitches in the full mix. Save your take, then open **Check by ear** and choose **First two pitches** under **Listen for**. You can find the notes before you know the meter. **Check first two starts** compares the timing of the same two notes. Fix the spacing, then choose **Work on the whole rhythm** to compare every start in the part.
- **Hear one part.** Use **Starts only** to work on entrances. **Hear two beats** isolates a difference. **Select in draft** points to your own note. Choose a bar and **Follow the bass** to hear that line alone, with quiet backing and back in the mix. For chords, follow the lower voice and the upper voice separately. **What matches so far?** compares the current draft with the first saved check of that part. You can also return to the last saved take before any checks. The original count, key and listening tools stay with the project.
- **Work with your own recording.** Find the pulse and the first strong beat. Try **Hear count over recording**, **Low end** or **Find one note**. In **Tap a rhythm**, count one bar, listen to one bar and tap what you remember. Choose **Hold to next tap** for sustained notes. Write several bars in Strudel and give the notes their pitches. On a simple melody or bass line with one group per bar, Oak can also preview a change to just one bar using the pitches already there. Your own files stay on this device and you assess the results yourself.
- **Match the pitch.** In **Find one note**, use **Next bar** or **Previous bar** to compare the same beat in another bar. If your whole melody sounds high or low, open **Match the recording’s key**. Pick a written note and try moving it to the pitch you hear. Choose **Hear both** and check a second note before applying. If a sound seems to disappear, lower **Recording in Both** and listen again.
- **Turn a transcription into a reply.** Save a version, choose **Write in Studio** and open **Write an answer**. Start from silence or clear one part and keep the others. Hear the last two bars of both versions. Name your revision for what you hear.
- **Listening room.** In Practice, compare two takes without seeing the code. Solo the part that changes, choose by ear, then compare the two Strudel lines and try an edit in Studio. Every music unit has its own challenge, also available from the course map and the lesson recap.
- **Rebuild by ear.** Each of the 40 listening challenges has a second piece. Fill gaps in one Strudel line, play it with the band and check what you heard. On review days, the band leaves that part out. You can play the original for help. An unaided match brings the piece back after one, three, seven and eventually fourteen days. Practice between reviews leaves the date alone.
- **Write by ear.** Start with a rest in a Strudel line. Listen for the part in the band, then write what you hear. In **Practise one bar**, echo the part in a silent gap. For a single melody you can also follow it from the band into a solo and back, or hear your own rhythm tapped against the recording. On a fresh take after a match, find your first pitch before opening the cue. **Try the keys** plays individual pitches and shows their Strudel names. For a different line without any starting code or prompt, choose **New take from blank**. On a single voice, try **Check rhythm only** to work on the entrances. After a pitch miss, **Compare first notes** or **Compare this jump** plays the short passage on piano. Oak still supplies the band and tempo. A hint, solution or correction makes the take guided. Oak remembers any use of Solo, slower playback, bar practice, the reference piano or an optional opening cue. Those listening tools still count as working by ear.
- **Write a reply.** After a match, choose **Try this variation** or **Follow my own idea**. Edit a copy and press **Play both**. Choose **Keep A and try B** to compare two replies with their own lengths and notes. Both stay in the tab for that take. Edit the one you want, play it with your first line and save the pair in Studio. You can compare holds and rests separately without losing your reply.
- **Hear the band.** Try **Practise one bar → Compare with band** to hear the accompaniment alone, then under your first line and your reply. Each of the 40 challenges has six writing takes. In Studio, **Quick ear practice** next to Meter opens a local exercise that fits your time signature. Both kinds of 9/8 have their own music. Count three even groups in **The ferry bell**, then 2+2+2+3 in **One stone missing** at the same eighth-note speed. Compare the three beats of **The orchard gate** in 3/4 with the two sways of **Across the harbour** in 6/8. Oak offers a different take for your next review, on a separate schedule from gap fills.
- **Writing by ear in Progress.** Revisit the latest scheduled take for each exercise. Expand **First matches** to see how you first matched each of the six takes, including extra practice. Check whether you started blank, what help you used and when to try the next phrase. An early practice run keeps the review date.
- **Make.** In a lesson, open **Try writing by ear** to keep your current draft and work from a missing part or just the tempo. Compare both versions. Save the one you want to keep.
- **Goals.** Press G then G. Start with a track, write a project with your own steps or count lessons, practice days or sessions. Pin a goal to Today. Link a recording and a Studio sketch to work from a transcription to an original answer. Today reopens your work. Tick off the steps as you hear the change you wanted.
- **Compose from scratch.** Open a capstone with just the tempo, or keep the melody or chord changes the brief calls for. Tap over four bars of pulse, add an empty part and put the first sound in yourself. You can listen to Oak’s example without replacing your draft.
- **Capstones that become an album.** Each capstone is a track on your personal record, with cover art drawn as tree rings generated from the music, liner notes listing the theory you used, and a version history. Tracks export offline.
- **A transcription ladder.** Work from drum loops to bass lines, chord changes and melodies. Ten original scores let you practise on unfamiliar music in a blank editor. Start with a short tune, transcribe a blues in layers, then map a full arrangement. Repertoire exercises open when their answer keys have been checked. You can also practise with generated pieces or bring a recording of your own. Use slower playback and A–B loops to locate the first difference between the source and your Strudel version. On your own recording, mark the tempo and first downbeat, then try **Find one note**. Hear a single step, hum it and try a pitch against it. Try a bright or soft tone, then listen again with a pure tone. Step through the count to follow the melody, even in swing or compound time. **Compare two guesses** lets you hear a different note or chord over the same moment. It keeps your first guess for each step while the panel is open. Drag near a count line to loop from it, or hold Alt (Option) as you start dragging for free timing. For a recording that begins with a pickup, mark the first full downbeat and choose **Pickup before bar 1**. Write the opening notes at the end of bar 0. The mark stays in place when you compare drafts.
- **Ear training and singing.** Functional, in-key ear drills — degrees, intervals, chord quality, bass lines, schemas, modes, jazz, rhythm. You sing into a microphone and Oak grades your pitch with tolerances that tighten as you improve. **Quiet mode** turns the mic off, and singing never gates progress.
- **Spaced repetition that respects your time.** FSRS scheduling, with a governor that caps the daily warm-up. A 300-day simulation in CI checks that it stays within budget.
- **A toolbox that grows with you.** The course introduces each Strudel function, instrument and effect when a lesson needs it. For example, you voice inversions by hand before using `.voicing()` in a graded answer. You can experiment with it at any time in Studio.
- **The Oak.** The skill map is a tree. Each concept is a leaf, and it fades only when a review is genuinely overdue. Choose **What’s next** to open the suggested activity. The leaf count points to the skills it covers.
- **Streaks without guilt.** The main streak counts weeks in which you met your goal. Rest days are banked, and a missed day can be repaired within 48 hours.
- **Tutor and hints.** Ask what to listen for before changing a pattern, get help with the first mismatch or request a review of a finished piece. The four hints progress from a nudge through a pointer and a partial answer to a reveal. During checkpoints you work on your own.

## How it works

```mermaid
flowchart LR
    subgraph Desktop["Oak.app (optional)"]
        Shell["Electron shell<br/>Chromium window · login-shell PATH"]
    end
    UI["Web app (React SPA)<br/>Workbench · lessons · drills · tutor panel · album"]
    subgraph Server["Oak server (Bun, 127.0.0.1)"]
        API["Hono API<br/>SRS · mastery · unlocks · session plan · streak · backup"]
        Grader["Grader hosts<br/>worker: your code · subprocess: tutor's code"]
        Tutor["Tutor service<br/>hint ladder · reviews · MCP endpoint"]
    end
    DB[("~/.oak<br/>oak.db · audio · album · backups")]
    Pack[("sounds/pack<br/>mirrored sample pack")]
    ACP["Agent Client Protocol"]
    Codex["Codex CLI adapter"]
    AgY["Antigravity CLI"]
    CLI["Claude Code adapter"]
    Anthropic["Anthropic API"]
    Shell -- "starts bundled Bun on :8797" --> API
    Shell --> UI
    UI -- "/api · SSE · X-Oak: 1" --> API
    API --> Grader
    API --> Tutor
    API --> DB
    API -- "/sounds" --> Pack
    Tutor --> ACP
    ACP --> Codex
    ACP --> AgY
    ACP --> CLI
    CLI -- "/mcp/tutor (turn token)" --> Tutor
    ACP -- "Messages API adapter" --> Anthropic
```

- **Web app** (`app/src/main.tsx`) — a Vite + React SPA: the workbench, lessons, drills, tutor panel, studio, transcription and album. Strudel plays in the browser behind the `@oak/strudel` adapter, and the microphone's pitch tracking runs in an AudioWorklet.
- **Server** (`server/src/main.ts`) — Hono on `Bun.serve`, bound to `127.0.0.1` only (port 8787 from source, 8797 in the desktop app). It owns SQLite through `bun:sqlite` with migrations, the course services, the daily backup, and the self-hosted sound pack. Request and response shapes are zod contracts shared with the app through `@oak/api`.
- **Graders** (`server/src/grader/host.ts`, `packages/grader/`) — evaluate Strudel headlessly and match the result musically: rhythm F-measure, transposition-invariant melody alignment, chords by bass, root and quality, Roman numerals by degree (never by string), cadences, voice leading, swing ratio. Your own code runs in a Bun worker; code you didn't type (from the tutor, say) runs in a separate subprocess under a stricter lint profile. Both start with an empty environment and disable the `Function` constructor after setup.
- **Tutor** (`server/src/tutor/compose.ts`) shares one hint policy, transcript filter, tool executor and review validator across providers. The app receives SSE events. See [the tutor service](server/src/tutor/README.md) for ACP sessions, cancellation and provider setup.
- **Security** (`server/src/security.ts`) — the server checks `Host`, `Origin` and an `X-Oak` header on every API call and sets a strict CSP. Destructive endpoints require a single-use confirmation nonce (`server/src/confirm.ts`).
- **Desktop shell** (`desktop/main.cjs`) — Electron supplies Chromium, which Oak needs; a bundled Bun runs Oak's own server with `~/.oak` as the data folder. The window frame is drawn in Oak's theme.

### Stack

| Area | Choice |
|---|---|
| Runtime | Bun for the server, tests and grader; Node for frontend tooling; Electron for the desktop app |
| Frontend | Vite 8, React 19 with the React Compiler, TanStack Router and Query, Zustand, XState 5, Tailwind 4, MDX 3 |
| Music | Strudel 1.2/1.3 behind the `@oak/strudel` adapter; tonal for theory; abcjs for the staff; pitchy in an AudioWorklet for the mic; signalsmith-stretch and wavesurfer for transcription |
| Scheduling | ts-fsrs (FSRS) behind `@oak/srs`, with the review-load governor |
| Data | SQLite via `bun:sqlite`, with migrations and zod contracts shared through `@oak/api` |
| Tutor | Claude CLI, Anthropic API, Codex or Antigravity, with streamed responses over SSE |
| Quality | TypeScript 7, Biome with enforced import boundaries, `bun test`, Vitest browser mode, Playwright |

## Development

```bash
bun run dev
```

This runs three things side by side: the API server (`OAK_DEV=1`, watching for changes) on port 8787, Vite on <http://127.0.0.1:5173>, and the content compiler in watch mode. Dev mode adds `/dev/listen` (listen QA for examples), `/dev/telemetry` (real step times and review load) and `/dev/qa` (the "report a grading problem" queue).

Useful environment variables, which apply only with `OAK_DEV=1`:

| Variable | Effect |
|---|---|
| `OAK_TUTOR_FAKE=1` | A scripted tutor answers locally |
| `OAK_NOW=<ISO date>` | The dev clock starts at that instant, for testing streaks and schedules |
| `OAK_PORT`, `OAK_VITE_PORT` | Override the default ports (8787, 5173) |

### Checks

| Command | What it does |
|---|---|
| `bun run check` | Typecheck every project and package, Biome lint, and the unit tests |
| `bun run test` | Unit tests only (`bun test --isolate`): about 26,000 tests, and slow. Pass a path to narrow it, e.g. `bun test server/src/tutor` |
| `bun run test:content` | Content validation alone |
| `bun run e2e` | The Playwright browser suite with fake-microphone WAVs, run in parallel by area |
| `bun run lint` / `bun run format` | Biome |
| `bun run check:changed` | The spot check for a change: every typecheck, Biome on the changed files, then `test:changed` |
| `bun run test:changed` | Only the unit tests the change reaches through imports (`--list` prints the plan and why each test is in it) |
| `bun run e2e:changed` | Only the browser specs the change reaches: changed specs, specs that import a changed file, and the e2e folder of the changed file's area, at most 12 (`--max <n>`) |

The `:changed` commands take the files changed since the merge-base with `origin/main` plus everything uncommitted (staged, unstaged, untracked); `--base <ref>` picks another base and `--files a b c` names the files. A changed config that affects every test (a workspace `package.json`, `bun.lock`, a `tsconfig*.json`, `biome.json`, `bunfig.toml`) prints a warning; `--all-on-config` then runs everything. A test reaches a package file only through the names it imports from the package's barrel; `--coarse` selects by files alone. Run the whole `bun run check` and `bun run e2e` before a release. The rules are at the top of `scripts/changed.ts`.

Content validation is part of the unit tests. For every lesson it checks that:

- every code sample evaluates headlessly and isn't silent;
- every reference solution passes and every known-wrong answer fails with its expected feedback;
- IDs resolve, and every tool is unlocked before it's used;
- every sound exists and every effect control is audible;
- every notated example renders;
- every lesson fits its time budget.

A required rule checks what is *heard*, not which function was called. Each graded step carries a wrong answer that uses the right function, plus several different right answers.

### Authoring content

| Command | What it does |
|---|---|
| `bun run content:new` | Scaffolds a lesson |
| `bun run content:check <lesson-id>` | Validates one lesson |
| `bun run theory` | A CLI over `@oak/theory` for checking music-theory claims |

Each lesson folder holds `lesson.ts` (the typed truth: code, exercises, grading, unlocks) and `lesson.mdx` (prose only). Read [`content/AUTHORING.md`](content/AUTHORING.md) and [`content/STYLE.md`](content/STYLE.md) before writing. `STYLE.md` is the Strudel dialect spec that the lint enforces.

## Documentation

| Document | What it covers |
|---|---|
| [`docs/PLAN.md`](docs/PLAN.md) | The approved plan: the daily experience, the full curriculum, architecture, and the implementation waves |
| [`docs/design/contracts.md`](docs/design/contracts.md) | The binding contracts. Where any other doc disagrees, this one wins |
| [`docs/decisions.md`](docs/decisions.md) | The running log of decisions, defaults and gate results |
| [`docs/design/`](docs/design/) | Curriculum, exercises, UX and architecture designs, critiques, and per-wave seam docs |
| [`docs/design/retry.md`](docs/design/retry.md) | How every judged exercise can be retried |
| [`docs/spikes.md`](docs/spikes.md) | Toolchain facts verified during de-risking |
| [`server/src/tutor/README.md`](server/src/tutor/README.md) | The tutor service and ACP providers |

## Project layout

```
app/        Vite + React SPA: workbench, lessons, drills, tutor panel, studio, transcription, album
server/     Hono on Bun.serve: SQLite, course services, the headless grader host and the tutor
packages/   api, theory, grader, notation, pitch, drills, srs, content-kit (isomorphic); strudel, audio (browser only)
content/    core and advanced lessons, capstones, repertoire, the toolbox and skill graph, and validation
desktop/    the macOS app: Electron shell, icon, staging and packaging scripts
sounds/     pack.lock.json (committed); pack/ is the local mirror (ignored)
scripts/    content build, sound pack, e2e runner, backup
e2e/        Playwright browser specs and their support files
tests/      smoke tests
types/      ambient type declarations and the import-boundary test
patches/    a patch to a third-party dependency
docs/       the plan, binding contracts, design docs, decision log
```

## Known limitations

- **Chromium only:** audio worklets, the microphone path and the tests target Chrome, Arc and Edge. The desktop app brings its own Chromium.
- **Apple silicon only for the app:** the release is an arm64 build for macOS 13 or later. On an Intel Mac or Linux, run Oak from source.
- **Not notarised:** the app is ad hoc signed, so macOS asks before the first launch — right-click **Oak** → **Open**.
- **Single learner, single machine:** no accounts and no sync, by design. Back up `~/.oak` if your progress matters to you.
- **The sound pack is built from pinned public sources** on first setup (about 430 MB downloaded once into `sounds/pack/.sources/`), so that step needs the network. After that, Oak runs offline, apart from the tutor.
- **Building the sound pack needs exactly LAME 4.0:** the lock pins the bytes of every MP3, and other LAME versions write different ones (see step 2 for the way around it).
- **Repertoire** includes traditional melodies and songs published in 1930 or earlier. The transcription ladder also has original Oak scores.

## Credits and licences

Oak is built on, and redistributes, work from many projects; each keeps its own licence.

- **Music engine:** [Strudel](https://strudel.cc) (`@strudel/*` and `superdough`, AGPL-3.0-or-later; [source](https://codeberg.org/uzu/strudel)).
- **Music libraries:** [tonal](https://github.com/tonaljs/tonal) (MIT), [abcjs](https://abcjs.net) (MIT), [pitchy](https://github.com/ianprime0509/pitchy) (MIT), [signalsmith-stretch](https://www.npmjs.com/package/signalsmith-stretch) (MIT), [wavesurfer.js](https://wavesurfer.xyz) (BSD-3-Clause), [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) (MIT).
- **App and server:** [React](https://react.dev) (MIT), [CodeMirror](https://codemirror.net) (MIT), [Hono](https://hono.dev) (MIT), [Bun](https://bun.sh) (MIT), [Electron](https://www.electronjs.org) (MIT), the [Anthropic TypeScript SDK](https://github.com/anthropics/anthropic-sdk-typescript) (Apache-2.0). Fonts: Fraunces, Inter and JetBrains Mono (SIL OFL 1.1).
- **Sound pack (v5):** built by `bun run sounds:mirror` from pinned sources and redistributed under their licences — Salamander Grand Piano V3 by Alexander Holm (CC BY 3.0); jRhodes3d by Jeff Learman (CC BY 4.0); under CC0, the Versilian Community Sample Library and VSCO 2 Community Edition (Versilian Studios), Karoryfer Samples' Big Rusty Drums, Swirly Drums and Shinyguitar, D. Smolken's 1958 Otto Rubner double bass, Virtuosity Drums, FreePats' electric bass, clean guitar and drawbar organ, Sonic Pi's bundled samples, and the AKWF-FREE single-cycle waveforms by Kristoffer Ekstrand; uzu-drumkit (Unlicense); and General MIDI presets from webaudiofontdata (converted by Srgy Surkv, MIT; FluidR3 GM by Frank Wen, MIT, plus older presets kept under a dated exception, because their source SoundFonts' licences could not be verified). Oak's own renders — the oak808 and oak909 drum machines, the breaks, the tape bed and four wavetables — are released under CC0 1.0. Every source, its author, licence and Oak's changes are listed under **Settings → About** and in `sounds/pack/v4/CREDITS.md`, with the licence texts in `sounds/pack/v4/LICENSES/`.
- **Repertoire.** The historical songs are public domain. The ten original Oak transcription studies are separate.

Oak itself is licensed under [AGPL-3.0-or-later](https://www.gnu.org/licenses/agpl-3.0.html), the same licence as Strudel.

Built with [Claude Code](https://claude.com/claude-code).
