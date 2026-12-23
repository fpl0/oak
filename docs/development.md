# Developing Oak

[Install from source](../README.md#run-from-source) · [Checks](#checks) · [Authoring](#authoring-content) · [Desktop](#desktop-builds) · [Releases](#releases)

Follow the source setup through the sound mirror, then run `bun run dev`. It starts the Bun API on port 8787, Vite at [127.0.0.1:5173](http://127.0.0.1:5173) and the content compiler in watch mode. The [dev routes](../app/src/routes/dev/) include `/dev/workbench`, `/dev/kit` and `/dev/glance`.

For an isolated learner with a scripted tutor, run the following from the repository root. Keep the directory path if you want to resume that profile.

```sh
export OAK_DATA_DIR="$(mktemp -d)"
echo "$OAK_DATA_DIR"
OAK_TUTOR_FAKE=1 bun run dev
```

| Variable | Effect |
| --- | --- |
| `OAK_DATA_DIR` | Selects a data directory. Defaults to `~/.oak`. |
| `OAK_PORT` | Sets the Bun server port, normally 8787. |
| `OAK_API_PORT` | Sets the API port Vite proxies to. Match `OAK_PORT` if you change it. |
| `OAK_VITE_PORT` | Sets the Vite port, normally 5173. |
| `OAK_TUTOR_FAKE=1` | Uses the local scripted tutor in development. |
| `OAK_NOW` | Starts the development clock at an ISO date for scheduling and streak tests. |

## How it works

```mermaid
flowchart TD
    Shell["Optional Electron shell"] --> UI["React app"]
    Shell -->|"starts bundled Bun"| API
    UI -->|"local HTTP and SSE"| API["Hono on Bun"]
    UI --> Music["Strudel, piano roll, staff and pitch tracking"]
    API --> DB[("SQLite, audio and backups")]
    API --> Pack["Local sound pack"]
    API --> Grader["Grading workers and subprocesses"]
    API --> Tutor["Optional tutor service"]
    Tutor --> ACP["Agent Client Protocol"]
    ACP --> Claude["Claude Code or Anthropic API"]
    ACP --> Other["Codex or Antigravity"]
```

| Area | Entry points and responsibilities |
| --- | --- |
| Web app | [React entry](../app/src/main.tsx), Vite, TanStack Router and Query, XState, Zustand, Tailwind and MDX. [Workbench](../app/src/workbench/) links the editor, piano roll and staff. |
| Music | [Strudel adapter](../packages/strudel/), [audio](../packages/audio/), [pitch](../packages/pitch/), [notation](../packages/notation/) and [theory](../packages/theory/). The app uses abcjs for staff notation, pitchy in an AudioWorklet, WaveSurfer and signalsmith-stretch for transcription. |
| Server | [Bun entry](../server/src/main.ts), [configuration](../server/src/config.ts), [API contracts](../packages/api/) and [SQLite migrations](../server/src/db/migrations/). The server binds to loopback. Its [request checks](../server/src/security.ts) include host, origin and an Oak header, with separate rules for same-origin media. |
| Course | [Registry](../content/index.ts), [schemas](../packages/content-kit/), [drills](../packages/drills/) and [spaced repetition](../packages/srs/). The scheduler limits the load of daily FSRS reviews. |
| Grading | The [host](../server/src/grader/host.ts) runs learner code in a worker and tutor code in a subprocess. [Graders](../packages/grader/) compare musical events, including note starts, melodic intervals, chord quality, bass motion and swing. |
| Tutor | [Composition](../server/src/tutor/compose.ts) and [provider guide](../server/src/tutor/README.md). Providers share a hint policy, transcript filtering, tool execution and review validation. |
| Desktop | [Electron main process](../desktop/main.cjs) starts the bundled Bun server on port 8797. The log lives at `~/Library/Logs/Oak/server.log`. The login shell’s `PATH` supplies CLI tutor commands. |

The Strudel workspace uses [pinned tarballs](../vendor/strudel/) and a [source revision](../scripts/strudel/pin.json). A normal install needs no upstream checkout. The [build scripts](../scripts/strudel/) maintain these packages.

## Checks

Install the Playwright browser once with `bunx playwright install chromium`. Start at the repository root with the sound pack in place. If you haven’t built the app, run `bun run content:build` to generate the course index first.

| Command | Coverage |
| --- | --- |
| `bun run check` | All TypeScript projects and packages, Biome, isolated Bun tests and Node desktop tests |
| `bun run check:full` | Everything in `check` followed by the browser suite |
| `bun run test` | Isolated unit tests, including the content validators |
| `bun test --isolate server/src/tutor` | One directory |
| `bun run test:content` | Lesson, curriculum, music and authoring checks |
| `bun run test:desktop` | Desktop shell, packaging and installation tests |
| `bun run sounds:check` | Verify the mirrored sounds against the lock without network access |
| `bun run e2e` | Playwright in parallel by area, using disposable learners and microphone fixtures |
| `bun run e2e --jobs 4 --file app/src/onboarding/e2e/quiet.pw.ts` | One browser spec with a worker limit |
| `bun run lint` / `bun run format` | Check with Biome / rewrite formatting |
| `bun run check:changed` | Typecheck, lint changed files and run affected unit tests |
| `bun run test:changed --list` | Explain which unit tests the change reaches |
| `bun run e2e:changed` | Select affected browser specs, up to 12 by default |

The [change selector](../scripts/changed.ts) includes committed work since the merge base with `origin/main`, plus staged, unstaged and untracked files. Use `--base <ref>` or `--files a b c` to set the comparison. `--coarse` follows every importer of a changed file. `--all-on-config` expands shared configuration changes to the full suite. `--max <n>` adjusts the browser spec limit.

The [browser runner](../scripts/e2e-parallel.ts) writes logs to `test-results/e2e-logs/`. It reruns failures alone with tracing. A test that passes only on retry still fails the run. [Time budgets](../e2e/budgets.json) cover groups of projects and the full suite.

## Authoring content

A lesson folder contains `lesson.ts` for examples, exercises, grading and unlocks, and `lesson.mdx` for prose. Start with the [authoring guide](../content/AUTHORING.md) and [Strudel style guide](../content/STYLE.md). For a concrete example, compare [U03.L09’s prose](../content/core/U03/L09/lesson.mdx) with [its musical checks](../content/core/U03/L09/lesson.ts).

- `bun run content:new <lesson-id>` scaffolds a lesson from the syllabus.
- `bun run content:check U03.L09 --verbose` shows the grade, feedback and advice for each test answer.
- `bun run content:build` regenerates the index and updates the ID ledger.
- `bun run theory` opens the command-line interface for the theory package.

The validators exercise reference solutions, valid alternatives and near misses. They also check unlock order, example playback, sound names, notation and time budgets. The [course review](reviews/course-practice.md) describes where a human listening or learning check is still needed.

## Walkthrough files

The [Switch Angel walkthrough](../content/walkthroughs/switch-angel-trance-again/def.ts) expects nine files under `$OAK_DATA_DIR/walkthroughs/wt.switch-angel-trance-again/`, normally in `~/.oak`. The source checkout and the packaged app omit these files.

```sh
bun run walkthrough:fetch wt.switch-angel-trance-again --verify
bun run walkthrough:check wt.switch-angel-trance-again
```

The first command reports missing or changed files without downloading anything. The second renders each step in headless Chromium. Without `--verify`, the fetcher asks before retrieving remote sources and uses `yt-dlp` for video. The seven step files have `oak:` sources and require an existing local copy or backup. The fetcher alone cannot recreate them.

The [walkthrough test](../content/validate/walkthroughs.test.ts) only needs the seven step files. To require this check in an isolated profile, point it at the `walkthroughs` folder of an existing local backup. This reads the step files in place and leaves the learner database untouched.

```sh
OAK_WALKTHROUGH_FIXTURES="/path/to/backup/data/walkthroughs" bun test --isolate content/validate/walkthroughs.test.ts
```

An explicit path makes missing files a failure. Without it, the test first looks for the profile's `steps/` folder, then for a private copy under `walkthrough-local/wt.switch-angel-trance-again/steps/` at the checkout root. Keep the entire set together. The test checks each file's size, hash and Toolbox entries and never fills gaps from another copy. A checkout without either source reports a skip. Git ignores `walkthrough-local/`, and the desktop build excludes it.

## Desktop builds

On an Apple silicon Mac, start from the repository root after installing dependencies and mirroring the pack.

```sh
bun run build
npm --prefix desktop ci
bun run desktop:dist
node desktop/scripts/smoke.cjs
```

The [staging script](../desktop/scripts/stage.sh) packages the built app, production dependencies, Bun and the locked sound pack. `OAK_SRC=<checkout>` selects another source tree. The DMG, ZIP and app appear in `desktop/release/`.

The [smoke test](../desktop/scripts/smoke.cjs) uses a temporary learner and browser profile. It checks audio, editing, Quiet mode, saving and reopening a sketch, transcription, Studio and the map. It also restores a backup and checks that one right-arrow press saves the font size exactly once and that the size and High contrast survive a reload. Pass another path to `Oak.app` to check that bundle.

## Releases

Update the version in [desktop/package.json](../desktop/package.json) and [desktop/package-lock.json](../desktop/package-lock.json), then commit and push. The [release script](../desktop/scripts/release.sh) checks the selected commit, version, tags, sound pack and GitHub CLI login. Preview the plan from the root with a version newer than the latest tag.

```sh
version=$(node -p "require('./desktop/package.json').version")
desktop/scripts/release.sh "$version" --dry-run --no-blog --no-install
```

Remove `--dry-run` to build the pushed commit in a clean worktree, package it and run the smoke test against the resulting app. A publishing run also checks the lead sheets, the two jazz scores, JC3, JC4 and all seven private walkthrough steps. It reads the steps from `OAK_WALKTHROUGH_FIXTURES`, the original checkout’s `walkthrough-local/` or the profile’s `walkthroughs/`, in that order. Missing steps fail the publishing run. Local builds with `--no-publish` do not require private files. A failure stops the release before checksums or publication. Review the notes and assets before confirming publication. Use `--notes-file <path>` for custom notes and `--sha <commit>` to select a commit. For a build you can inspect before publishing, add `--no-publish --keep-worktree`.

The blog edit and replacement of `/Applications/Oak.app` are separate optional steps. Keep `--no-blog --no-install` to skip them. The script asks before each outward action unless you pass `--yes`.

## Design references

[Project plan](PLAN.md) · [Contracts](design/contracts.md) · [Design notes](design/) · [Retries](design/retry.md) · [Decisions](decisions.md) · [Toolchain experiments](spikes.md)
