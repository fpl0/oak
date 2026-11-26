# Walkthroughs: design (pilot)

Date: 2026-11-26. Status: approved in conversation ("Yes, write it up"), awaiting the owner's read of this document.

## 1. Intent

A walkthrough is Oak's guided companion to a well-known Strudel video. The learner watches a master build a track, stretch by stretch, rebuilds each stretch in Oak's editor, and Oak explains what happened and ties it back to what the course already taught. The aim is to see how people who really know Strudel work, once the tree says the learner knows enough to follow.

The owner's words: walkthroughs by "masters of Strudel", "go for most popular rather than my choices", "Download the videos so we keep them!", "Tie everything within the Oak system!", "most of these tutorials don't use regular Strudel sounds" (so their dependencies must be present), "keep Strudel on the latest version", and "start small. Find one video and build one walkthrough".

The long-term idea is 10 walkthroughs hung on different levels of the tree. **This design covers the pilot: one video, end to end, plus the shared machinery the other nine will reuse.**

## 2. The pilot video

**Switch Angel, "Coding Trance Music from Scratch (Again)"**: https://www.youtube.com/watch?v=iu5rnQkfO6M. 5:02, uploaded 2025-11-09, narrated in English, 6 chapters (lead sound, percussion and ducking, bass, breakdown, risers and effects, arrangement). It has 1,272,562 views (read 2026-11-26), the most of any Strudel video that builds a track on screen. The full ranking of 33 candidates, with sources, is kept in the session scratchpad (`strudel-videos.md`); its top 10 is the pool for the next walkthroughs.

What it builds (from the narration; the exact code is unconfirmed because nobody has retyped this video): an acid sawtooth lead `n(...)` in G minor on a slider-driven filter (`acidenv`), `_pianoroll`/`_scope`, the lead ducked by the kick (`duck`, depth 0.8, attack 160 ms), a supersaw bass cloned from the lead with random detune, a top loop with `fit`, a chord progression added into lead and bass with `<>`/`@`, `delay`, a white-noise riser with a long attack, a clap, FM on the lead with white noise as modulator, random `pan`.

Its dependencies, as known so far:
- **Switch Angel's helper script** `prebake.strudel` (github.com/switchangel/strudel-scripts, 34 KB, **no licence**): `register`s `acidenv`, `trancegate`, `o`, `rlpf`, `rhpf`, `grab`, `fill`, `pg` and about 30 more; some also go on `window`.
- Synths `sawtooth`, `supersaw`, `white`, `pulse`; FM; ducking controls (`duckorbit`/`duckdepth`/`duckattack`).
- Sample sounds: the kick, clap and the "top" loop. Which packs they come from is **unknown until the video's frames are read** (§5.3).
- Visuals `_pianoroll`, `_scope`, and `slider(...)`.

## 3. Goals, non-goals, anti-goals

**Goals**
1. Oak runs Strudel's newest code, the same Strudel strudel.cc runs, and can be moved forward on purpose (§4).
2. One walkthrough for the pilot video, fully inside Oak: on the tree, offered on Today, tutor-aware, ending in a Studio sketch the learner can put on the album (§6).
3. Everything the video needs is kept locally: the video, its helper script, its sample packs (§5).
4. Nothing in the walkthrough plays silent: every step's code is rendered and every sound found and heard (§7).
5. The machinery (content format, fetch script, sound scope, checks) works for any later video without changes.

**Non-goals (pilot)**
- The other nine walkthroughs.
- Grading. Walkthroughs are follow-along and ungraded: Oak describes how the learner's version differs from Oak's at that step and never passes or fails. This was my call, made when the owner passed over the question twice. It fits Oak 2.0's rule that Studio describes and never scores (docs/oak2/PLAN.md §2).
- Counting walkthroughs as skill evidence or SRS reviews.
- A YouTube embed. The CSP blocks iframes, and the point is to keep the video locally.

**Anti-goals** (a failure even if it works)
- A creator's video, code, helper script or samples land in the public repo, a commit or a desktop release.
- A walkthrough's sounds or helpers leak out: Oak's own pack, kits and retired-bank aliases sound different anywhere outside a walkthrough.
- Oak's existing lessons, songs or Bands change sound or verdict because of the Strudel upgrade without that being found and fixed.
- Anything is downloaded without the owner first seeing each file, its source and its size.

## 4. Part A: Strudel on its newest code

**Facts.** Oak pins `@strudel/core|mini|tonal|transpiler|draw` 1.2.6 and `@strudel/webaudio|soundfonts|codemirror` and `superdough` 1.3.0. These are the newest npm releases (17–18 Jan 2026). strudel.cc is built from Strudel's source on Codeberg (`codeberg.org/uzu/strudel`, branch `main`), which is about 10 months ahead (last change 2026-11-25). "Latest" therefore means building from that source.

**Decided**
- Oak builds its Strudel packages from a **pinned commit** of `uzu/strudel` `main`. The pin lives in one file, read by a fetch-and-build script.
- A `bun run strudel:bump [sha]` script moves the pin (default: the newest `main`), rebuilds, and runs the relevant checks. Moving forward is always an explicit, committed act, never automatic at install.
- The singleton guard (`scripts/check-deps.ts`) keeps holding: exactly one `@strudel/core` and one `superdough`.
- Known breakages to fix in the move:
  - `defaultOutput` → `onSchedule` (`packages/strudel/src/editor.ts:141`, noted in `types.ts:3`).
  - The `@kabelsalat/web` patch key.
  - `vite.config.ts` `optimizeDeps`.
  - `server/src/testing/harness.ts:69` `strudelVersion`.
  - The `types/strudel.d.ts` surface.
- Everything Oak measured on 1.2.6 is re-checked by its existing tests, and re-derived only where a test fails and the difference is real: the chord table, scales, euclid, location whitespace, superdough probes, `SILENT_CONTROLS`, the repl label/mute re-implementation in the grader, and the `pack.ts` gotchas. Re-check the gotchas in `docs/spikes.md`; record what changed there and in `docs/decisions.md`.
- Because the upgrade touches every sound, the songs loudness harness (`packages/strudel/e2e/songs.pw.ts`) and the audibility suite must pass, and **this part ends with the full suites run once**, the one place this work runs them (memory: relevant tests as work advances, full suites at the end of a big piece).
- Strudel is AGPL-3.0, as before. Nothing changes in how Oak ships it.

**Left to the builder:** the mechanics. A vendored source tarball versus a git checkout, where the build output lives (ignored by git), and how `bun install` resolves the packages (`file:`/`link:` to built packages is the likely route; Bun installing monorepo sub-packages from git is unverified). Also how the desktop build picks them up.

## 5. Part B: Fetching and keeping a video's dependencies

### 5.1 Where things live

| What | Where | In git? |
|---|---|---|
| Walkthrough definition: id, title, creator, YouTube URL, chapters with timestamps, Oak's step prose, unit, declared dependencies (names, sources, sizes, hashes) | `content/walkthroughs/<id>/` | **Yes**: Oak's own writing and facts about the video |
| The video file | `~/.oak/walkthroughs/<id>/video.mp4` | No |
| The creator's helper script (`prebake.strudel`) | `~/.oak/walkthroughs/<id>/deps/` | No |
| Sample packs, drum banks, soundfonts the video loads | `~/.oak/walkthroughs/<id>/deps/` | No |
| Oak's retyped code for each step (the creator's work) | `~/.oak/walkthroughs/<id>/steps/NN.strudel` | No |
| A sample walkthrough Oak writes itself (its own short tune, its own CC0 sounds), for tests and e2e | `content/walkthroughs/_sample/` plus test fixtures | Yes |

The repo's walkthrough definition declares each local file by relative path, source URL and SHA-256, so Oak can tell "not fetched yet" from "fetched and intact" and say which.

**Facts derived from the step code are committed** (my call, from the builder check): the definition carries, per step, the `toolsUsed` list, the uncatalogued names, and the step file's SHA-256. The content build, the opens-when check and the placement read these committed facts, so a fresh clone and the test runs work without the local files. A test re-derives the facts and compares them whenever the local step files are present (on the owner's machine).

**Who it is for.** The owner is the only user (memory, 2026-11-24). On a machine without the walkthrough's local files, the node, Today offer and route are hidden, not shown as locked. Nothing here is built for other installs of the public app.

### 5.2 Fetch script

- `bun run walkthrough:fetch <id>` reads the definition and lists every file: name, source URL, size (asked from the source before downloading). It asks y/N, downloads into `~/.oak/walkthroughs/<id>/`, and checks the hashes. Run against an already-fetched walkthrough, it only verifies.
- The video comes via `yt-dlp`, installed with Homebrew (not present today; `ffmpeg` is). The format is H.264/AAC MP4 at 1080p or less, so Chromium/Electron plays it natively.
- YouTube's terms allow saving only through its own offline feature. The owner asked for the download and the files stay on their machine; the walkthrough page always credits and links the original.
- `github:` sample sources are resolved the way Strudel resolves them (a repo's `strudel.json`), and the pack's JSON plus every file it lists are downloaded.

### 5.3 Authoring the pilot's code (done once, by Claude, before Part C's content)

1. Download the video.
2. Extract frames with `ffmpeg`: one per chapter boundary, plus one every few seconds of typing.
3. Read the code off the frames, and retype it as one `NN.strudel` file per step, so each step is the code at the end of that stretch.
4. Cross-check against the narration (YouTube captions) and the sibling video's community retyping (same idioms).
5. Every `samples(...)` line in the video becomes a declared dependency in the definition, not code. Retyped step files contain no `samples()` calls.
6. Where frames are unreadable, write it down in the definition as "Oak's reconstruction", never pass it off as the creator's.

### 5.4 Sound and helper scope (only inside a walkthrough)

- A new `packages/strudel/src/pack.ts` export loads a walkthrough's sample maps **after** `prebakeOnce`, with the same fetch, strip `_base`, `samples(obj, base)` steps and `assertLocal`. It works on a snapshot of `webaudio.soundMap` and returns a disposer that restores the snapshot on leaving. While inside, real bank names (e.g. `RolandTR909`) and the video's packs override Oak's aliases; outside, Oak's pack is exactly as before.
- **The whole helper script runs** (owner's pick, 2026-11-26, over running only the functions the video uses, or Oak rewriting them). It is Oak's pinned copy (§5.5), evaluated as strudel.cc's prebake is, before learner code runs. It runs in two places:
  - **The walkthrough page.**
  - **The grader worker**, as part of that walkthrough's starting realm, so `readPiece`/Compare can read step code that uses `acidenv`, `trancegate` and the rest. The worker's `restoreRealm` resets to the walkthrough's starting realm, not Oak's plain one, while a walkthrough is open, and back to Oak's on leaving. The strict lint profile's refusal of `register`/`window` applies to learner code, not to the host-loaded helper.
- **Her global sound settings apply inside the walkthrough** (owner's pick: "sound like the video"): `setGainCurve`, `setDefault` and anything else the script sets globally. Leaving the walkthrough restores everything: the functions it `register`s or puts on `window`, the gain curve, the defaults and the sound map are all snapshotted on entry and restored on exit. A test proves Oak's own playback is identical before entering and after leaving a walkthrough.
- **Loudness checks.** The songs loudness harness and Oak's Band levels never run with her settings. Walkthrough renders (§7) run with them, and their audibility floor is measured under them. The album copy of a finished walkthrough keeps her mix: album playback and export load her settings through the same scope.
- Sounds the script mentions but never declares (`dsd`, `wt_ana`, `wt_digital`, `bstab`, `one`) only matter if a step uses them. The check (§7) finds those, and the fetch step looks for their sources.
- The lint knows the helper names inside a walkthrough, so they are not `code.uncatalogued` noise. Base safety still refuses remote URLs; learner `samples()` calls stay refused as today.
- The files are served same-origin under `/api/walkthroughs/:id/...` (CSP `connect-src 'self'`, and the service worker caches everything outside `/api`).
- **The helper script is third-party code with full page access.** It runs only after the owner has read the pinned copy, which `walkthrough:fetch` shows when it is first downloaded. Any later change to the pin shows the diff and asks again.

### 5.5 Old video, new Strudel (my call, from the builder check)

There is one Strudel for all of Oak: the pinned `main` (§4). Part A lands before the pilot's content is checked. If a step or the helper does not run or sounds wrong on it, Oak edits the step code to run, and the step's note says what was changed and why ("Oak's reconstruction"). Oak never keeps a second, older Strudel for walkthroughs, and never holds back the upgrade for one video.

The helper script is pinned to its last version on or before the video's upload date (2025-11-09), taken from the repo's git history, not to its newest version. Calls that reach outside the page (`midi(...)`, `audioin()`) are replaced by no-ops in Oak's pinned copy, and each change is listed in the definition.

## 6. Part C: The walkthrough inside Oak

### 6.1 Opening and place on the tree

- **Opens when** every catalogued tool the step code uses (`toolsUsed`) is unlocked (`UnlocksService.ids()`).
- **Uncatalogued names** are handled by a content-build rule. Every name the code uses that the toolbox does not know must be either one of the creator's helpers (declared in the definition) or listed in the definition as "new in this walkthrough" with a one-line plain explanation. Otherwise the content build fails. New names never gate; they are taught in the step prose.
- **Placement** is computed, not hand-picked: the unit of the latest lesson among the unlock sites of the tools used. The result is written into `content/oak.layout.ts` as an `OAK_WALKTHROUGH_UNITS` entry and pinned by a test, so the node never moves on its own (spatial-memory rule).
- **Drawing.** It is drawn after every existing acorn and B-side, so their positions do not move (`app/src/map/illustrated/layout.ts:259`). It has its own mark, the same in both themes. Once the local files are present, it is visible whether locked or open (§5.1).
- **Panel.** Selecting it opens a walkthrough panel in the node-panel slot. It shows:
  - Title and creator.
  - "Know first": the lessons not yet done, each linking to its lesson, and only those.
  - Fetched or not.
  - Start / Continue.

### 6.2 The walkthrough page

Route `/walkthrough/:id`. Video on one side, editor on the other, steps listed by chapter. Each step:
1. **Watch** the stretch (the player is bounded to the step's timestamps, with replay).
2. **Oak's note:** what she did and why, in Oak's sound-first voice (AUTHORING §21–22). Concepts link to the lesson or toolbox entry that taught them, and the "new in this walkthrough" names are explained here.
3. **Rebuild** in the editor, on top of the learner's previous step.
4. **Compare** (ungraded): Oak reads both the learner's code and Oak's step code (`readPiece`) and describes which dimensions differ (`diffDimensions`: sound, rhythm, notes, harmony, form), in plain words. The learner can play Oak's version alone, theirs alone, or A/B. They can also take Oak's code for this step and move on. Nothing passes or fails.

If the video or dependencies are not fetched, the page says which and gives the command; it never fails silently.

### 6.3 Sketch, progress, album

- **Sketch.** Starting a walkthrough creates a Studio sketch: `originKind: "free"`, because the `sketches.origin_kind` CHECK cannot be widened. Every Run saves a version, as in Studio.
- **Progress.** A new table holds walkthrough id, current step, sketch id, and started/finished times. It is new tables only, per the migration rules, and is included in backups.
- **Backups.** Video files and downloaded packs are excluded (large and re-fetchable); the backup screen says so. The hand-written `steps/` files and the pinned helper script are small and cannot be fetched again, so they **are** backed up.
- **Album.** Finishing offers "Put it on the album" through the existing shelf path (B-side). The album version records which walkthrough's dependencies it needs, and album playback and export load them through the same scope (§5.4). Otherwise the offline renderer reports `missing-sound`.

### 6.4 Today and the tutor

- **Today:** a fourth `StudioOffer` kind, "walkthrough". It is offered once the walkthrough is open and fetched, and becomes "Continue <title>" while one is in progress. It is never a required slot.
- **Tutor:**
  - A new subject kind, `walkthrough` (`SUBJECT_KINDS`, the server duplicate, `applyPolicyFor`, the `subject()` switch).
  - Context lines: video title and creator, current step and chapter, Oak's note, and Oak's step code. The tutor may see the step code: nothing is graded.
  - Tutor open.

## 7. Part D: Nothing silent

- `RenderRequest` (audibility) and `FrameRequest` (offline renderer) gain an `extraMaps` field, loaded after `prebake`, plus the helper script.
- The offline renderer's bound that requires an `arrange()` length gets a "render N cycles" mode for walkthrough checks, because live-coded steps are loops.
- A check (`bun run walkthrough:check <id>`) renders every step from the local files and fails on:
  - Any `missing-sound`.
  - Any sound a step uses that renders below the audibility floor (`soundAudible`, one render per sound).
  - Any step code that does not evaluate on the pinned Strudel.
- It runs against `_sample` in CI-style unit/e2e runs, and against the pilot locally (its files are not in the repo).
- The owner listens to every step once. "Nobody has listened yet" goes on the Listen list in `docs/decisions.md` until they do.

## 8. Approaches considered

| | Shape | Trade-off | Chosen |
|---|---|---|---|
| A | **Follow-along, ungraded**: watch, rebuild, Oak describes differences | Fits "Studio describes, never scores". Light to author, so it scales to 10 videos. No skill evidence | **Yes** (my call; the owner passed over the question) |
| B | Graded like lessons | Skill evidence and SRS. Each graded step needs corrections-standard pins (a wrong-but-close answer that must fail, right answers that must pass), about a unit's worth of rules. Improvised music grades badly | No |
| C | Link out to YouTube only, no local copies | Simplest. Breaks "keep them" and the CSP, and sounds would be missing | No |

Also decided with the owner:
- Most popular over the owner's genres.
- Strudel masters (not "Oak masters": nobody on YouTube uses Oak).
- Oak authors the walkthroughs itself.
- Downloads kept locally.
- Start with one.
- Strudel on its newest code.

## 9. Calls I made (for the owner to check)

1. Ungraded follow-along (§8).
2. The creator's code, helper script, video and samples stay in `~/.oak`, never in the public repo. The repo holds Oak's prose, facts and hashes.
3. `uzu/strudel` `main` at a pinned commit, moved by `strudel:bump`, rather than following `main` live.
4. Placement computed from the tools used, then pinned.
5. Names unknown to the toolbox never gate; they are explained in the walkthrough.
6. Sketches use `originKind: "free"` plus a progress table.
7. `~/.oak/walkthroughs/` is excluded from backups.
8. The pilot is rank 1 by views, even though its code is unconfirmed and must be read off the video frames. The rank-4 video has a community retyping and would be easier.
9. Derived facts (tools used, new names, step hashes) are committed so builds work without the local files (§5.1).
10. On a machine without the local files, walkthroughs are hidden (§5.1).
11. One Strudel for everything. Steps that break on it are edited and labelled as Oak's reconstruction (§5.5).
12. The helper is pinned to its version from the video's date; `midi`/`audioin` become no-ops (§5.5).

Owner's picks after the builder check (2026-11-26): run the whole helper script, and make walkthroughs sound like the video (§5.4).

## 10. Left to the builder

- The Strudel build mechanics (§4).
- The visual mark for a walkthrough node.
- Page layout details, within AUTHORING and the Night studio theme.
- How the video player bounds a step.
- The frame-extraction interval.
- Exact copy for the Today offer and the panel.
- How the helper script's registrations are tracked and removed.
