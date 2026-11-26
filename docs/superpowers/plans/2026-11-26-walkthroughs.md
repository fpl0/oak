# Walkthroughs (pilot) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Oak runs Strudel's newest source code, and one walkthrough (Switch Angel, "Coding Trance Music from Scratch (Again)") works end to end inside Oak:
- its video, helper script and sounds are kept locally;
- it sits on the tree and is offered on Today;
- the tutor knows it;
- it ends in a sketch that can go on the album;
- every step is checked to play with nothing silent.

**Architecture:** Three parts.
- **Part A** replaces the npm Strudel packages with tarballs packed from a pinned commit of `codeberg.org/uzu/strudel` `main`, and fixes what the move breaks.
- **Part B** adds the walkthrough content kind, the fetch script, a server service for the local files, and a *scope*: entering it loads the video's sample maps and the creator's helper script on top of Oak's pack; leaving it restores Oak exactly. The page, the grader worker and both renderers each enter the scope.
- **Part C** draws it on the tree, adds the page, Today offer, tutor subject and album link, then authors and checks the pilot.

The creator's video, code, helper and samples stay under `~/.oak/walkthroughs/<id>/`. The repo holds Oak's prose and derived facts.

**Tech Stack:** TypeScript, Bun (bun:test, isolated linker), React 19 + TanStack Router/Query, Strudel (pinned `main`), superdough, SQLite STRICT, Hono + zod contract, Biome, Playwright (`*.pw.ts`), yt-dlp + ffmpeg (Homebrew), pnpm (Strudel's own build).

**Spec:** `docs/superpowers/specs/2026-11-26-walkthroughs-design.md`. Read it with this plan. The seams below were mapped on 2026-11-26 at `main` `6faa895`.

## Global Constraints

- **Worktree:** `/Users/fpl0/Code/Oak-wt/walkthroughs`, branch `walkthroughs`, cut from `main` (57c8626).
  - Run `bun install --frozen-lockfile` there before Task 1.
  - Never edit `/Users/fpl0/Code/Oak`. Another session has uncommitted edits there in `packages/strudel/src/{pattern-player,types}.ts` and `app/src/transcribe/transport*.ts`. The integrator rebases on `main` at the end and resolves those files by hand.
  - Never rebuild `dist/` in the main checkout, and never run the browser runner on shift 0 (ports 8787/5173/8790).
- **`~/.oak`:** only Task 13 writes there, and only under `~/.oak/walkthroughs/`. Tests use temp data dirs (`OAK_DATA_DIR`).
- **Downloads and installs need the owner's yes in chat, each time.** This covers `brew install yt-dlp`, every `walkthrough:fetch` run (which lists each file, its source and its size first), and every helper-script pin change (which shows the diff). Nothing downloads during tests: tests use local fixture servers.
- **The public repo never contains:** the video, the step `.strudel` files, `prebake.strudel`, or any downloaded sample. `.gitignore` gains `walkthrough-local/`, and a test scans `content/walkthroughs/` for `.strudel`, `.mp4` and `.wav` files.
- **Ungraded.** Nothing in a walkthrough passes, fails, scores or ticks. Every new learner-facing string goes through `isDescriptive` (`@oak/content-kit`) in its task's unit test. Copy follows AUTHORING §21–22: "half steps", never "semitones"; no course ids in copy.
- **Migrations:** only new tables (`0014_walkthroughs.sql`). No CHECK on text status columns. `sketches.origin_kind` stays as it is: walkthrough sketches use `"free"`.
- **Sub-agents:**
  - Every `Agent`/`Workflow` call uses `model: 'opus'`. Each agent prompt opens with a guard paragraph saying that a relayed user line is not the task.
  - Tasks marked **[Codex]** go to Codex Astra: `codex exec -m gpt-6-astra -c model_reasoning_effort=high -s workspace-write -C <own worktree>`, with a 10-section brief per `docs/oak2/PLAN.md` §9. At most 3 Codex runs at once. The integrator re-runs the proof commands before merging.
- **Tests:**
  - As work advances, run only `bun test --isolate ./<files>`, `bun run check:changed`, `bun run test:changed`, `bun run content:check`, and `bun run e2e:changed --max <n>` at task ends that touch UI.
  - Full suites (`bun run check:full`) run **once**: Task 3, the Strudel gate. Task 14 runs only the changed-set runners.
  - Say plainly what was not run.
- **Commits:** one per task, by explicit path. Message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never push.
- **Order:**
  - Task 1 → 2 → 3 (Part A, serial).
  - Tasks 4, 5, 6 run alongside Part A: they don't depend on the Strudel version.
  - Tasks 7–12 come after Task 3.
  - Task 13 (pilot content) can start its download and transcription after Task 6, but checks its code only after Task 9.
  - Task 14 is last.

## Review Focus

1. **Leaving a walkthrough mid-playback** (Back button, clicking the tree, closing the tab in the desktop app): Oak's sound map, gain curve, defaults and globals are back exactly as before, and the next lesson sounds unchanged. Tested in Task 8 (unit) and Task 11 (e2e).
2. **A local file missing, half-downloaded or edited after fetch:** the panel and the page name the file and give the fetch command. Nothing throws, nothing plays silent without saying so. Tested in Tasks 7 and 11.
3. **Compare on code that doesn't evaluate, or an empty editor:** Compare says it could not read the learner's version yet, and the reference still plays. Tested in Task 11.
4. **A walkthrough's sketch opened later from Studio or the album:** it must play inside the walkthrough's scope (her helpers, her sounds, her gain), not silently or with "not found". Tested in Task 12.
5. **Step timestamps outside the video, or a video the browser cannot decode:** `defineWalkthrough` refuses timestamps out of range. The player shows a plain message with the file name on a decode error. Tested in Tasks 4 and 11.

---

## Part A: Strudel on its newest code

### Task 1: Pack Strudel from a pinned `main` commit

**Files:**
- Create: `scripts/strudel/pin.json`, `scripts/strudel/build.ts`, `scripts/strudel/bump.ts`, `scripts/strudel/build.test.ts`
- Create: `vendor/strudel/<shortsha>/*.tgz` (committed install inputs)
- Modify: `package.json`: `dependencies` and `overrides` for `@strudel/{core,mini,tonal,transpiler,draw,webaudio,soundfonts,codemirror}` and `superdough` → `file:vendor/strudel/<shortsha>/<pkg>.tgz`; scripts `strudel:build`, `strudel:bump`
- Modify: `.gitignore` (adds `vendor/strudel/.src/`), `bun.lock`

**Interfaces:**
- Produces: `pin.json` = `{ "repo": "https://codeberg.org/uzu/strudel", "commit": "<40-hex>", "date": "<ISO>", "packages": ["core","mini","tonal","transpiler","draw","webaudio","soundfonts","codemirror","superdough"] }`
- `bun run strudel:build` reads the pin:
  1. Downloads `<repo>/archive/<commit>.tar.gz` into `vendor/strudel/.src/<commit>/`.
  2. Runs `pnpm install --frozen-lockfile` and `pnpm -r --filter <each> build`.
  3. Rewrites each listed package's `version` to `<itsVersion>-main.<shortsha>`, and every inter-package `workspace:` range to that exact version.
  4. Runs `pnpm pack` into `vendor/strudel/<shortsha>/`.
  5. Prints each tarball's size.
- `bun run strudel:bump [sha]` sets the pin (default: the newest `main` via `GET https://codeberg.org/api/v1/repos/uzu/strudel/commits?limit=1`), runs `strudel:build`, rewrites `package.json`, runs `bun install`, then `bun run check:changed`. It never commits.

- [ ] **Step 1: Write the failing test** `scripts/strudel/build.test.ts`, test `"rewriteVersions pins workspace ranges to the -main.<sha> versions"`. Over a fixture of two `package.json` objects it asserts:
  - `core.version === "1.2.6-main.b8b59d9"`;
  - `webaudio.dependencies["@strudel/core"] === "1.2.6-main.b8b59d9"`;
  - non-Strudel dependencies are unchanged.
- [ ] **Step 2:** `bun test --isolate ./scripts/strudel/build.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `rewriteVersions(pkgs: Record<string, PackageJson>, shortSha: string): Record<string, PackageJson>` in `scripts/strudel/build.ts`, plus the build steps above. `superdough` lives at `packages/superdough` in the Strudel repo; check every listed package exists at the pinned commit and fail loudly naming any that doesn't.
- [ ] **Step 4:** Rerun the test. Expected: PASS.
- [ ] **Step 5: Pin and build.**
  - Run `bun run strudel:bump`, with the newest `main` (on 2026-11-26: `b8b59d911f`).
  - Expected: nine tarballs. **If they add up to more than 10 MB, stop and report to the owner** before committing them.
  - Then `bun install` and `bun scripts/check-deps.ts`. Expected: `singletons ok`, with exactly one `@strudel/core` and one `superdough`, both at `-main.<sha>`.
  - Update the `patchedDependencies` key for `@kabelsalat/web` to the version the new core resolves. If the dist entry is already right, drop the patch and say so.
- [ ] **Step 6: Commit** `scripts/strudel/`, `vendor/strudel/<shortsha>/`, `package.json`, `bun.lock`, `.gitignore`, `patches/` with the message "Strudel from source: pinned uzu/strudel main <shortsha>, packed tarballs, strudel:bump".

### Task 2: Make Oak run on it

**Files:** each one named in the spec §4 list and in the seam map:
- `packages/strudel/src/editor.ts:141` (`defaultOutput` → `onSchedule`), `packages/strudel/src/types.ts`, `types/strudel.d.ts`
- `app/vite.config.ts` (`optimizeDeps.include`, the `define`)
- `server/src/testing/harness.ts:69` (`strudelVersion` read from `scripts/strudel/pin.json`)
- the 1.2.6-measured tables, only where their tests fail: `packages/theory/src/{chord-table,chords,scales,rhythm}.ts`, `packages/grader/src/lint/chords.ts`, `packages/grader/src/runtime/realm.ts`, `packages/grader/src/testing.ts`, `packages/strudel/src/{mutes,transport,plain-sounds,editor-theme}.ts`, `packages/grader/src/rubric/corrections-rules.ts`, `content/toolbox.ts` `SILENT_CONTROLS`, `packages/strudel/src/pack.ts` gotcha comments
- Docs: `docs/spikes.md` (a new "s-main: Strudel main <shortsha>" section), `docs/decisions.md` (a decision row)

**Interfaces:**
- Produces: the same exports as before. `knownStrudelNames` now reflects `main`.
- Produces: `STRUDEL_PIN` exported from `packages/strudel/src/version.ts` = `{ commit, date }`, read from `scripts/strudel/pin.json` at build time.

- [ ] **Step 1:** `bun run typecheck`. Record every error. Fix the rename and type-surface errors first.
- [ ] **Step 2:** Run `bun test --isolate ./packages/theory ./packages/grader ./packages/strudel ./content/validate`. For each failure, decide:
  - **Real Strudel change:** re-derive the table. Add a `docs/spikes.md` line saying what changed and the commit.
  - **Oak bug the change exposed:** fix Oak.
  
  Never loosen a test to pass.
- [ ] **Step 3: Re-check the `pack.ts` gotchas on `main`.** Write a short probe test, `packages/strudel/src/pack-main.test.ts`, that asserts:
  - whether `samples(url)` still registers `_base`;
  - whether `registerSoundfonts` still registers all 125 `gm_*` names;
  - whether `aliasBank` still copies at call time.

  Keep each workaround if its probe still shows the problem. Remove it and update its comment if not.
- [ ] **Step 4: Check whether superdough 1.3.0-era controls are still silent** (`SILENT_CONTROLS`), with the probes in `packages/strudel/src/probes-pinned.test.ts` re-pointed at the new superdough source paths.
- [ ] **Step 5:** `bun run check:changed`. Expected: green.
- [ ] **Step 6: Commit** with the message "Oak on Strudel main <shortsha>: onSchedule, types, re-derived tables, probes".

### Task 3: Strudel gate (the one full-suite run)

- [ ] **Step 1:** Check the load: `ps -A -o %cpu | awk '{s+=$1} END {print s}'` and `lsof -i :8787`. Use a non-zero port shift for e2e.
- [ ] **Step 2: Songs loudness harness** (`SONGS_CALIBRATE` unset): `bun x playwright test packages/strudel/e2e/songs.pw.ts`. Expected: pass. If a Band or kit level moved, re-measure with `SONGS_CALIBRATE=1` only after reading why. Record the numbers in `docs/decisions.md`.
- [ ] **Step 3:** `bun run check:full`, in the background. Fix what it finds. Re-run only the failing files with the changed-set runners.
- [ ] **Step 4:** Add to the Listen list in `docs/decisions.md`: "Strudel main <shortsha>: listen to one unit song and two Bands".
- [ ] **Step 5: Commit** fixes and docs, with the message "Strudel gate: full suites green on main <shortsha>".

---

## Part B: Walkthrough machinery

### Task 4: The walkthrough content kind and the sample walkthrough

**Files:**
- Create: `packages/content-kit/src/walkthrough.ts`, `content/walkthroughs/index.ts`, `content/walkthroughs/_sample/def.ts`, `content/validate/walkthroughs.test.ts`
- Modify: `packages/content-kit/src/ids.ts` (`ID_PATTERNS.walkthrough`, `SUBJECT_KINDS` += `"walkthrough"`), `server/src/tutor/types.ts` (the duplicate list), `packages/content-kit/src/index.ts`, `content/index.ts` (`registries.walkthroughs`), `scripts/content/generate.ts` (`collectIds`, `TYPE_NAMES`), `content/ids.lock.json` (via `content:build`), `.gitignore`

**Interfaces:**
- Produces (in `packages/content-kit/src/walkthrough.ts`):
```ts
export type WalkthroughId = `wt.${string}`;            // ID_PATTERNS.walkthrough = /^wt\.[a-z0-9-]+$/
export type WalkthroughFileKind = "video" | "helper" | "samples" | "soundfont" | "step";
export interface WalkthroughFile { path: string; source: string; bytes: number; sha256: string; kind: WalkthroughFileKind; backup: boolean }
export interface WalkthroughStep {
  n: number; title: string; chapter: number; fromSec: number; toSec: number;
  note: string;                 // Oak's prose, AUTHORING §21–22
  file: string;                 // "steps/01.strudel" (local only)
  sha256: string; toolsUsed: string[]; uncatalogued: string[];
  changedByOak?: string;        // what Oak changed vs the video, and why
}
export interface WalkthroughHelper { file: string; repo: string; commit: string; names: string[]; stubs: { call: string; why: string }[] }
export interface WalkthroughDef {
  id: WalkthroughId; title: string; creator: string; url: string; uploadedOn: string; durationSec: number;
  chapters: { title: string; startSec: number }[];
  helper: WalkthroughHelper | null;
  sampleMaps: { json: string; base: string }[];   // paths relative to ~/.oak/walkthroughs/<id>/
  newNames: { name: string; what: string }[];
  files: WalkthroughFile[]; steps: WalkthroughStep[]; unit: UnitId;
}
export function defineWalkthrough(d: WalkthroughDef): WalkthroughDef;
```
- `defineWalkthrough` throws on any of:
  - an id not matching the pattern;
  - steps not numbered 1..n;
  - `fromSec >= toSec`, or `toSec > durationSec`;
  - a chapter index out of range;
  - a step `file` not listed in `files` with kind `"step"`;
  - a `files[].path` that is absolute or contains `..`;
  - any `uncatalogued` name that is neither in `helper.names` nor in `newNames`.
- `content/walkthroughs/_sample/def.ts`: `wt.sample`, written by Oak.
  - Three steps building a four-bar loop with Oak's own sounds (`bd`, `hh`, `sd`, `plainbass`).
  - `helper: null`, `sampleMaps: []`.
  - Its step files and a 9-second test video (`ffmpeg -f lavfi -i testsrc=duration=9:size=320x180:rate=10 -f lavfi -i sine=duration=9 -c:v libx264 -c:a aac`) are **generated by a test fixture** (`content/walkthroughs/_sample/fixture.ts` `writeSampleWalkthrough(dir: string): Promise<void>`), never committed.

- [ ] **Step 1: Write failing tests** in `content/walkthroughs.test.ts`:
  - `"defineWalkthrough refuses a step past the video"` (`toSec: 400`, `durationSec: 302`) → throws `/past the end of the video/`.
  - `"refuses an uncatalogued name nobody explains"`.
  - `"refuses ../ in a file path"`.
  - `"wt.sample is registered and its id is locked"`.
  - `"no creator files in the repo"`: walks `content/walkthroughs/` and expects zero files ending `.strudel|.mp4|.webm|.wav|.mp3|.ogg|.flac`.
- [ ] **Step 2:** `bun test --isolate ./content/validate/walkthroughs.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the types, `defineWalkthrough`, the registry, the id pattern and the subject kind. Then add the `walkthrough` case to `applyPolicyFor` (`server/src/tutor/tools/propose.ts`) with the same policy as `sketch`, and to `subject()` (`server/src/tutor-adapters/lessons.ts`) with the walkthrough's title and `tutorOpen: true`. Both are exhaustive switches, so the build fails until they're handled.
- [ ] **Step 4:** `bun run content:build && bun test --isolate ./content/validate/walkthroughs.test.ts ./packages/api/src/tutor-align.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit**, with the message "Walkthroughs: content kind, id, tutor subject kind, Oak's sample walkthrough".

### Task 5 [Codex]: Facts, placement and access

**Files:**
- Create: `packages/grader/src/lint/walkthrough-facts.ts` + `.test.ts`, `content/walkthroughs/derive.ts` + `content/walkthroughs/derive.test.ts`
- Modify: `packages/grader/src/index.ts` (one export line), `packages/grader/src/lint/oak.ts` (`LintCtx.extraNames?: readonly string[]`, treated as known: no `code.uncatalogued` for them)

**Interfaces:**
- Consumes: `toolsUsed`, `lintOak`, `indexToolbox` (`@oak/grader`), `toolboxById` and `unlockSites` (`content/toolbox.ts`), `syllabus`.
- Produces:
```ts
// packages/grader/src/lint/walkthrough-facts.ts
export function stepFacts(code: string, toolbox: ToolIndex, helperNames: readonly string[]): { toolsUsed: string[]; uncatalogued: string[] };
// content/walkthroughs/derive.ts
export function placementUnit(toolsUsed: readonly string[]): UnitId;          // unit of the latest unlock-site lesson in syllabus order
export function walkthroughAccess(def: WalkthroughDef, unlocked: ReadonlySet<string>, completedLessons: ReadonlySet<string>): { open: boolean; knowFirst: LessonId[] };
```
- `uncatalogued` is the sorted, de-duplicated names from `code.uncatalogued` diagnostics, minus `helperNames`, in source order.
- `walkthroughAccess`: `open` holds when every tool in the union of the steps' `toolsUsed` is unlocked. `knowFirst` is the earliest unlock-site lesson of each locked tool, de-duplicated, minus `completedLessons`, in syllabus order.

- [ ] **Step 1: Failing tests:**
  - `stepFacts('note("c e g").s("sawtooth").lpf(800).acidenv(0.5)', tb, ["acidenv"])` → `toolsUsed` contains `tb.note`, `tb.lpf`, and the sawtooth sound id; `uncatalogued` is `[]`.
  - The same call with `helperNames: []` gives `uncatalogued: ["acidenv"]`.
  - `placementUnit([<a tool unlocked in U01>, <a tool unlocked in U05>])` → `"U05"`.
  - `walkthroughAccess` with one locked tool → `open: false`, and `knowFirst` is that tool's unlock lesson. With every tool unlocked → `open: true, knowFirst: []`.
  - Every assertion runs on real code through `lintOak`, not hand-built diagnostics.
- [ ] **Step 2:** `bun test --isolate ./packages/grader/src/lint/walkthrough-facts.test.ts ./content/walkthroughs/derive.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Rerun. Expected: PASS. Then `bun run check:changed`.
- [ ] **Step 5: Commit**, with the message "Walkthroughs: step facts, placement, access".

### Task 6 [Codex]: `walkthrough:fetch`

**Files:**
- Create: `scripts/walkthroughs/fetch.ts`, `scripts/walkthroughs/fetch-lib.ts`, `scripts/walkthroughs/fetch.test.ts`
- Modify: `package.json` (script `walkthrough:fetch`)

**Interfaces:**
- Consumes: `WalkthroughDef` (Task 4).
- Produces:
```ts
export interface FetchItem { path: string; source: string; bytes: number | null; kind: WalkthroughFileKind; state: "missing" | "ok" | "corrupt" }
export async function planFetch(def: WalkthroughDef, root: string, fetchImpl?: typeof fetch): Promise<FetchItem[]>;  // HEAD for sizes; local hash for state
export async function runFetch(items: FetchItem[], root: string, opts: { confirm: (items: FetchItem[]) => Promise<boolean>; ytDlp: string; fetchImpl?: typeof fetch }): Promise<{ written: string[] }>;
export async function resolveGithubSamples(spec: string, fetchImpl?: typeof fetch): Promise<{ json: unknown; files: { url: string; path: string }[] }>;  // "github:user/repo[/branch]" → strudel.json + its files
```
- **CLI:** `bun run walkthrough:fetch <id> [--verify]`.
  - It prints a table of path, source, size and state, plus the total size.
  - It asks `Download N files (X MB) into ~/.oak/walkthroughs/<id>/? [y/N]`. Anything but `y` downloads nothing.
  - Video items run `yt-dlp -f "bv*[vcodec^=avc1][height<=1080]+ba[acodec^=mp4a]/b[ext=mp4]" --merge-output-format mp4 -o <path> <source>`. Everything else uses `fetch`.
  - After writing, every file's sha256 is checked. A mismatch is reported by path and the bad file is deleted.
  - When `def.files[].sha256` is `""` (first fetch while authoring), it prints the computed hash for the author to commit, and never trusts an empty hash as "ok".
  - `--verify` only hashes the local files.
  - **Helper pin changes:** when the def's `helper.commit` differs from the commit recorded in the local `deps/.helper-commit`, it prints the unified diff between the two script versions and asks `Use this helper version? [y/N]` before replacing the file.
- **Root:** `process.env.OAK_DATA_DIR ?? ~/.oak`, then `walkthroughs/<id>`.

- [ ] **Step 1: Failing tests** against a local `Bun.serve` fixture:
  - `planFetch` marks absent files `missing`, a tampered file `corrupt`, and a good file `ok`.
  - `runFetch` with `confirm → false` writes nothing.
  - `runFetch` writes only `missing|corrupt` items and checks the hashes.
  - `resolveGithubSamples("github:x/y")` maps `strudel.json`'s `_base` plus its relative entries to concrete URLs (the fixture serves both).
  - Paths with `..` are refused.
- [ ] **Step 2:** `bun test --isolate ./scripts/walkthroughs/fetch.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. `yt-dlp` is passed in, so tests stub it with a script that writes a fixture mp4.
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5: Commit**, with the message "Walkthroughs: fetch script (lists, asks, downloads, verifies)".

### Task 7: Server: local files, progress, backup

**Files:**
- Create: `server/src/db/migrations/0014_walkthroughs.sql`, `server/src/db/repos/walkthroughs.ts`, `server/src/services/walkthroughs.ts`, `server/src/services/walkthroughs.test.ts`, `server/src/routes/walkthroughs.ts`
- Modify:
  - `server/src/config.ts` (`dataPaths().walkthroughs`)
  - `server/src/services/audio-store.ts` (`MIME_OF.mp4 = "video/mp4"`; `mediaType()` allows `video/mp4` and `video/webm` when `opts.video`; `serveFile(abs, req, { mime, cacheControl, media, video? })`)
  - `server/src/db/repos/index.ts`, `server/src/services/index.ts`, `server/src/app.ts`
  - `packages/api/src/contract.ts`, `packages/api/src/dto.ts`
  - `server/src/services/backup.ts` (adds `walkthroughs/<id>/` files whose def entry has `backup: true`; the backup screen's note "Walkthrough videos and sound packs are not in backups: `walkthrough:fetch` gets them again.")
- Migration:
```sql
CREATE TABLE walkthrough_progress (
  walkthrough_id TEXT PRIMARY KEY, sketch_id TEXT NOT NULL REFERENCES sketches(id),
  step INTEGER NOT NULL, started_at TEXT NOT NULL, finished_at TEXT, updated_at TEXT NOT NULL) STRICT;
CREATE TABLE walkthrough_tracks (
  track_id TEXT PRIMARY KEY REFERENCES album_tracks(id), walkthrough_id TEXT NOT NULL) STRICT;
```

**Interfaces:**
- Produces (contract, all under `/api`):
  - `walkthroughs.list` GET `/walkthroughs` → `WalkthroughStatus[]`
  - `walkthroughs.file` GET `/walkthroughs/:id/files/*` → binary, ranges, `video: true` for `kind: "video"`
  - `walkthroughs.start` POST `/walkthroughs/:id/start` → `{ sketchId }`. Creates the sketch `originKind: "free", originId: id, title: def.title`, idempotent.
  - `walkthroughs.step` PUT `/walkthroughs/:id/step` `{ step }`
  - `walkthroughs.finish` POST `/walkthroughs/:id/finish`
  - `walkthroughs.release` POST `/walkthroughs/:id/release` → `{ trackId }`, through the shelf path (`side: "Bside"`), plus a `walkthrough_tracks` row
```ts
export interface WalkthroughStatus { id: string; fetched: boolean; missing: string[]; corrupt: string[]; progress: { sketchId: string; step: number; finishedAt: string | null } | null; trackId: string | null }
```
- `fetched` = no `missing` and no `corrupt` file. Hashes are computed once per server start and on `?recheck=1`, and cached by `(path, mtime, size)`.

- [ ] **Step 1: Failing tests** (`walkthroughs.test.ts`, harness with a temp data dir and `writeSampleWalkthrough`):
  - `list` reports `wt.sample` fetched. After deleting one step file it reports `missing: ["steps/02.strudel"]`; after editing one, `corrupt`.
  - `file` returns 206 with `Content-Range` for `Range: bytes=0-99` on the video, with type `video/mp4`.
  - `file` refuses `../` and any path not listed in the def (404).
  - `start` twice returns the same `sketchId`.
  - `release` makes a B-side track and a `walkthrough_tracks` row.
  - A backup zip contains the step files and not the video.
- [ ] **Step 2:** `bun test --isolate ./server/src/services/walkthroughs.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. Validate the id with `isId("walkthrough", …)` and the path with `safeFile` from `server/src/static.ts`.
- [ ] **Step 4:** Rerun, plus `./server/src/security.test.ts ./server/src/adversarial.test.ts ./server/src/services/backup.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit**, with the message "Walkthroughs: server files, progress, release link, backup rules".

### Task 8: The walkthrough scope (page and grader worker)

**Files:**
- Create: `packages/strudel/src/walkthrough-scope.ts`, `packages/strudel/src/walkthrough-scope.test.ts`, `packages/strudel/e2e/walkthrough-scope.pw.ts`
- Modify: `packages/strudel/src/index.ts` (export), `packages/strudel/src/pack.ts` (factor out `loadSampleMap(json: string, base: string): Promise<void>` from `prebake`, reused by the scope), `packages/grader/src/runtime/realm.ts` (`setRealmBase`), `packages/grader/src/runtime/analyze.ts` (worker message), `app/src/studio/piece-read.ts` (`readPiece(code, opts?: { prelude?: string })`)

**Interfaces:**
```ts
// packages/strudel/src/walkthrough-scope.ts
export interface WalkthroughScopeSpec { publicRoot: string; sampleMaps: { json: string; base: string }[]; helperSource: string | null; helperStubs: string[] }
export async function enterWalkthroughScope(spec: WalkthroughScopeSpec): Promise<() => void>;   // awaits prebakeOnce first; idempotent leave
export function scopeFingerprint(): string;   // sorted soundMap keys + gain-curve probe values at 0.25/0.5/1 + defaults JSON + registered-function names; tests only
// packages/grader/src/runtime/realm.ts
export async function setRealmBase(prelude: string | null): Promise<void>;   // restoreRealm resets to this base until set back to null
```
- **Entering the scope:**
  1. Snapshot `soundMap.get()`, the gain curve, `getDefaults` (or whatever `main` exposes; Task 2 records which), the `window` own keys, and the registered pattern-method names.
  2. Load each sample map with `assertLocal` (URLs under `/api/walkthroughs/<id>/files/`).
  3. Evaluate the helper source with each `helperStubs` call name bound to a no-op (`midi`, `audioin`).
- **Leaving** restores every snapshotted item and deletes `window` keys and methods that were added.
- `prelude` = the helper source plus the sample-map loading. The worker evaluates it once per distinct prelude hash.

- [ ] **Step 1: Failing tests:**
  - Unit test: enter with a fixture helper that does `register('acidenv', …)`, `setGainCurve(x=>x**2)`, `window.foo = 1` and a one-sound sample map. Then assert:
    - `scopeFingerprint()` differs while inside;
    - `evaluate('s("x").acidenv(0.5)')` succeeds inside;
    - after leave, the fingerprint equals the value before entering;
    - `evaluate` of the same code fails with an unknown `acidenv`.
  - Worker test: `readPiece('n("0 2").s("sawtooth").acidenv(.5)', { prelude })` returns a `PieceView` with notes. Then `readPiece` with no prelude on the same code returns its error, proving the base was reset.
  - Browser test `walkthrough-scope.pw.ts`: renders Oak's `U01` unit song before entering and after leaving. The two RMS readings match within 0.1 dB.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Rerun. The `.pw.ts` runs alone: `bun x playwright test packages/strudel/e2e/walkthrough-scope.pw.ts`. Expected: PASS.
- [ ] **Step 5: Commit**, with the message "Walkthroughs: scope (sounds, helper, gain) entered and restored exactly; worker realm base".

### Task 9: Renderers and `walkthrough:check`

**Files:**
- Modify: `packages/strudel/src/audibility/render-frame.ts` (`RenderRequest.extra?: WalkthroughScopeSpec`), `packages/strudel/src/offline/types.ts` + `frame.ts` (`FrameRequest.extra?`, `FrameRequest.cycles?: number`), `packages/strudel/src/offline/bounds.ts` (when `cycles` is set, the `arrange()` length bound is replaced by `cycles`, capped at `WALKTHROUGH_MAX_CYCLES = 64`, Oak's call)
- Create: `scripts/walkthroughs/check.ts`, `packages/strudel/e2e/walkthrough-check.pw.ts`, `package.json` script `walkthrough:check`

**Interfaces:**
- `bun run walkthrough:check <id>` loads the def and its local files, then for every step:
  1. Hashes the step file against `steps[].sha256`.
  2. Re-derives `stepFacts` and compares them with the committed `toolsUsed`/`uncatalogued`.
  3. Renders 8 cycles with `extra`, and fails on `missing-sound`.
  4. For each distinct sound the step uses, runs `soundAudible(sound, code)` under the scope.
- It prints one line per step (`step 3 "Bass": ok`, or the named failures) and exits non-zero on any failure.

- [ ] **Step 1: Failing test** `walkthrough-check.pw.ts`, on `wt.sample` from the fixture:
  - all steps `ok`;
  - after replacing step 2's `bd` with an undeclared sound `nosuch`, the check reports `step 2: missing-sound nosuch`;
  - after setting step 3's `plainbass` gain to 0, it reports `step 3: silent plainbass`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Thread `extra` into each frame before evaluate (`enterWalkthroughScope` inside the iframe, after `prebake`).
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5: Commit**, with the message "Walkthroughs: renderers take a scope and a cycle count; walkthrough:check".

---

## Part C: Inside Oak

### Task 10: On the tree

**Files:**
- Modify: `content/oak.layout.ts` (`OAK_WALKTHROUGH_UNITS: Readonly<Record<string, string>>`, starting as `{}`, filled by Task 13), `app/src/map/illustrated/layout.ts` (walkthrough slots appended **after** the fallen-acorn loop at `:259`), `app/src/map/illustrated/TreeDrawing.tsx` (`renderWalkthrough`), `app/src/map/illustrated/IllustratedOakMap.tsx`, `app/src/map/OakTree.tsx` (selection becomes `{ kind: "leaf" | "walkthrough"; id: string }`)
- Create: `app/src/walkthrough/WalkthroughPanel.tsx`, `app/src/walkthrough/queries.ts` (`useWalkthroughs()` over `walkthroughs.list`), `app/src/walkthrough/panel.test.tsx`, `app/src/map/illustrated/walkthrough-layout.test.ts`

**Interfaces:**
- Consumes: `walkthroughAccess` (Task 5), `WalkthroughStatus` (Task 7).
- Layout output gains `walkthroughs: { id: string; x: number; y: number }[]`. A walkthrough is drawn only when its status is `fetched`, or has `missing`/`corrupt` entries (it was fetched once). One with no local files at all is not drawn (spec §5.1).
- **Panel content** (all strings pass `isDescriptive`):
  - Title, then "by <creator>", plus the YouTube link.
  - "Know first:" lessons, each linking to `/learn/<lessonId>`, only those not done.
  - The file state ("Files: ready", or "Missing: steps/02.strudel. Run `bun run walkthrough:fetch wt.…`").
  - The primary button: "Start" / "Continue", enabled only when open and fetched.

- [ ] **Step 1: Failing tests:**
  - The layout test adds one walkthrough at `U05` and asserts every existing acorn and B-side position is unchanged (the existing pins in `illustrated/layout.test.ts:88-91` stay green), and that the walkthrough slot sits at its unit with no overlap.
  - The panel test renders the panel for an open walkthrough, a locked one (two know-first lessons listed, button disabled), and a corrupt one (file named).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Mark: an open-reel shape in the leaf colours, the same in both themes. Keyboard roving includes walkthrough marks after leaves.
- [ ] **Step 4:** Rerun, plus the existing map tests and `bun run e2e:changed --max 4`. Expected: PASS. Visual snapshots change only where a walkthrough is drawn: none in the dev seeds, so none change.
- [ ] **Step 5: Commit**, with the message "Walkthroughs: on the tree, with a panel".

### Task 11: The walkthrough page

**Files:**
- Create: `app/src/routes/walkthrough/$id.tsx`, `app/src/walkthrough/WalkthroughPage.tsx`, `app/src/walkthrough/StepPlayer.tsx`, `app/src/walkthrough/compare.ts`, `app/src/walkthrough/compare.test.ts`, `app/src/walkthrough/use-scope.ts`, `app/src/walkthrough/e2e/walkthrough.pw.ts`
- Modify: `app/src/routeTree.gen.ts` (generated)

**Interfaces:**
```ts
// app/src/walkthrough/use-scope.ts
export function useWalkthroughScope(def: WalkthroughDef | null): "loading" | "ready" | { error: string };  // enter on mount, leave on unmount and on route change; sets readPiece prelude
// app/src/walkthrough/compare.ts
export function describeCompare(mine: PieceView | null, oak: PieceView): string;
```
- `describeCompare` returns:
  - "Your version and Oak's sound alike in sound, rhythm, notes, harmony and form." when `diffDimensions` is empty;
  - "Yours differs from Oak's in <dims joined by 'and'>." otherwise;
  - "Oak can't read your version yet: run it first." for `null`.
- **Page layout:**
  - Left: the `<video>` from `walkthroughs.file`. `StepPlayer` bounds it to `[fromSec, toSec]` (pause at `toSec`), with Replay. On a decode error it shows "This video won't play here: <path>."
  - Right: the editor bound to the walkthrough sketch (the Studio editor component with that sketch id).
  - Below: the step list by chapter, the step note, Compare (play Oak's / play mine / A-B), and "Use Oak's code for this step" (one undoable `applyCode`).
  - Next/Previous call `walkthroughs.step`. The last step's Next becomes "Finish", which calls `walkthroughs.finish` and offers "Put it on the album" (`walkthroughs.release`).
  - It sets the tutor subject `{ subjectKind: "walkthrough", subjectId: id, code, sketchId }`.
  - The editor's lint context gets `extraNames: def.helper?.names ?? []` (Task 5), so her helpers raise no "uncatalogued" notes.
  - Under the video: a credit line, "By <creator>, watch it on YouTube", linking `def.url`.
  - It reads Oak's step code from `walkthroughs.file` (`steps/NN.strudel`).

- [ ] **Step 1: Failing tests:**
  - `compare.test.ts` covers the three `describeCompare` cases on `readPiece` of real code, with every string through `isDescriptive`.
  - `walkthrough.pw.ts` (dev seed plus `writeSampleWalkthrough` into the e2e data dir):
    - open `wt.sample` from the tree, Start;
    - the video pauses at step 1's `toSec`;
    - type step 1, then Compare shows "sound alike";
    - "Use Oak's code" fills step 2;
    - navigate Back to the tree mid-playback, then the scope fingerprint (exposed on `window.__oakScope` in dev only) equals the pre-entry value;
    - delete `steps/03.strudel`, reload: the page names it.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Rerun, including `bun x playwright test app/src/walkthrough/e2e/walkthrough.pw.ts`. Expected: PASS, with each test under 90 s.
- [ ] **Step 5: Commit**, with the message "Walkthroughs: the page (bounded video, steps, editor, describe-only compare)".

### Task 12: Today, tutor context, Studio and the album

**Files:**
- Modify: `app/src/session/today/studio-offers.ts` (`StudioOffer` += `{ kind: "walkthrough"; id: string; resume: boolean }`), `app/src/session/today/StudioOffers.tsx`, `studio-offers.test.ts`, `server/src/tutor/context.ts` (walkthrough lines), `server/src/tutor/prepare.ts`, `app/src/studio/SketchEditor.tsx` (enter the scope when the sketch is a walkthrough's), the album player and export call sites that render a track version (pass `extra` when `track.walkthroughId`), `packages/api/src/dto.ts` (album track gains `walkthroughId: string | null`), `server/src/services/library.ts` (join `walkthrough_tracks`)

**Interfaces:**
- **`studioOffers` input** gains `walkthroughs: { id: string; open: boolean; fetched: boolean; inProgress: boolean; finished: boolean }[]`.
  - Output: a `walkthrough` offer for the first in-progress one (`resume: true`, any day). Otherwise, on a light day, the first open, fetched, never-started one (`resume: false`).
  - Copy: "Continue the walkthrough: <title>" / "A walkthrough is open: <title>, by <creator>".
- **Tutor context lines** (only for `subjectKind === "walkthrough"`):
  - `walkthrough: "<title>" by <creator>, step <n> of <N> "<step title>" (<chapter title>)`
  - `oak's note: <note>`
  - `oak's code for this step:` then the code
  - `helpers from the creator: <names>`
- **Studio:** `SketchEditor` looks up `walkthroughs.list` for a `progress.sketchId` equal to its sketch, and uses `useWalkthroughScope` for it. The album does the same through `track.walkthroughId`.

- [ ] **Step 1: Failing tests:**
  - The offers test covers resume over new, light-day gating, and none when not fetched.
  - A tutor context test (`server/src/tutor/context.test.ts`) asserts the four lines.
  - A Studio test: opening the walkthrough's sketch from the sketchbook plays with her helper and no `not found` log.
  - An album test: a released walkthrough track's version renders through the offline renderer with no `missing-sound`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Rerun, then `bun run check:changed` and `bun run e2e:changed --max 6`. Expected: PASS.
- [ ] **Step 5: Commit**, with the message "Walkthroughs: Today offer, tutor context, Studio and album play in the walkthrough's scope".

### Task 13: Author the pilot

**Files:**
- Create: `content/walkthroughs/switch-angel-trance-again/def.ts` (`wt.switch-angel-trance-again`), registered in `content/walkthroughs/index.ts`
- Modify: `content/oak.layout.ts` (`OAK_WALKTHROUGH_UNITS["wt.switch-angel-trance-again"] = placementUnit(...)`, pinned by a test)
- Local only: `~/.oak/walkthroughs/wt.switch-angel-trance-again/{video.mp4, deps/prebake.strudel, deps/<packs>, steps/NN.strudel}`

- [ ] **Step 1: Ask the owner** to approve `brew install yt-dlp`. Install only on a yes.
- [ ] **Step 2: Pin the helper.** Use `git log --before=2025-11-10 -1 -- prebake.strudel` in a scratch clone of `github.com/switchangel/strudel-scripts`. Record the commit in `def.helper`.
  - List every top-level call the script makes that is not `register`/`window.x =`: expected `setGainCurve`, `setDefault`, `getSuperdoughAudioController`, `midi`, `audioin`, and any `samples(...)`.
  - `samples(...)` calls become `sampleMaps` entries.
  - `midi` and `audioin` become `stubs`.
  - Show the owner the pinned file's path and size before it is used.
- [ ] **Step 3: First fetch.** Fill `files` for the video and helper with `sha256: ""`. Run `bun run walkthrough:fetch wt.switch-angel-trance-again`. The owner answers `y` or `N` to the printed list. Commit the printed hashes.
- [ ] **Step 4: Frames.** `ffmpeg -i video.mp4 -vf "fps=1/3" <scratchpad>/frames/%04d.png`, plus one frame at each chapter start. Read the frames, and retype the code at the end of each chapter stretch into `steps/NN.strudel`, one step per chapter (6 steps; split a chapter only if its code changes in two clear moves).
  - Every `samples(...)` in the video becomes a `sampleMaps` entry and a `samples` file, fetched with a second `walkthrough:fetch` (the owner confirms again).
  - Where a frame is unreadable, write Oak's best reading and put it in that step's `changedByOak`.
  - Cross-check each step against the narration: pull the English auto-captions with `yt-dlp --skip-download --write-auto-subs --sub-langs en`, saved to the scratchpad. Also check against the community retyping of her sibling video (gist `cosimo/b0843897efb5f23b4594cb5082be1a85`), which shares her idioms.
- [ ] **Step 5: Notes.** Write each step's `note`: what she does, why it sounds that way, and links to the lessons or tools that taught it. Write `newNames` for every uncatalogued name that isn't hers (one plain line each). Fill `toolsUsed`/`uncatalogued`/`sha256` from `stepFacts`. Set `unit` with `placementUnit`.
- [ ] **Step 6:** Add the test `"committed facts match the local step files"` to `content/validate/walkthroughs.test.ts`. For every walkthrough whose local `steps/` exist under `OAK_DATA_DIR ?? ~/.oak`, it re-derives `stepFacts` and each step's sha256 and compares them with the def. When the files are absent it is skipped, with the reason in its name. Also add a test pinning `OAK_WALKTHROUGH_UNITS` to `placementUnit` of the union of `toolsUsed`. Then run `bun run content:build && bun test --isolate ./content/validate/walkthroughs.test.ts`. Expected: PASS.
- [ ] **Step 7: Commit** `def.ts`, `index.ts`, `oak.layout.ts` and the test, with the message "Walkthroughs: the pilot, Switch Angel, Coding Trance Music from Scratch (Again)". Confirm `git status` shows no file from `~/.oak`.

### Task 14: Pilot check and close

- [ ] **Step 1:** `bun run walkthrough:check wt.switch-angel-trance-again`. For each failure, edit the step so it runs on the pinned Strudel and write what changed in `changedByOak` (spec §5.5). For a missing sound, find its source and fetch it (the owner confirms). Re-run until every step is `ok`.
- [ ] **Step 2: Open it in the app.**
  - Build in the worktree only.
  - Start the server on a non-zero port shift, with `OAK_DATA_DIR` set to a temp copy that has `walkthroughs/` symlinked to the real one.
  - Walk all 6 steps once in the in-app browser. Check that the tree, panel, Today offer, tutor and album release all work.
  - Screenshot the tree node and the page.
- [ ] **Step 3:** `bun run check:changed`, `bun run test:changed`, `bun run e2e:changed --max 10`. Expected: green. List what was not run (full suites: run once at Task 3 only).
- [ ] **Step 4: Docs.**
  - `docs/decisions.md`: a decision row for each spec §9 call, plus the owner's two picks.
  - Listen list: "wt.switch-angel-trance-again: every step, against the video".
  - A "Walkthroughs" section in `content/AUTHORING.md`: how to add the next one (fetch, frames, notes, facts, check).
- [ ] **Step 5: Rebase** `walkthroughs` on `main`. Resolve the other session's `packages/strudel/src/{pattern-player,types}.ts` changes by hand, if they landed. Re-run `bun run check:changed`. Commit.
- [ ] **Step 6:** Report to the owner. Merging into `main` is their call.
