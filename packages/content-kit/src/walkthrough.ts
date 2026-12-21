// A walkthrough (spec docs/superpowers/specs/2026-11-26-walkthroughs-design.md §5.1): Oak's guided companion to a
// Strudel video on YouTube. The definition in the repo holds only Oak's own writing and facts about the video: its
// chapters, Oak's prose per step, and every local file (the video, the creator's helper script, sample packs, Oak's
// retyped step code) by relative path, source and SHA-256. The files themselves live in ~/.oak/walkthroughs/<id>/ and
// never enter the public repo. Facts derived from the step code (`toolsUsed`, `uncatalogued`) are committed, so a fresh
// clone builds and places the walkthrough without the local files.
import { ContentDefinitionError, type ContentIssue } from "./define.ts";
import { ID_PATTERNS, type UnitId, type WalkthroughId } from "./ids.ts";

export type WalkthroughFileKind = "video" | "helper" | "samples" | "soundfont" | "step";

/** One local file, relative to `~/.oak/walkthroughs/<id>/`. */
export interface WalkthroughFile {
  path: string;
  /** Where it comes from: a URL, or where Oak wrote it. */
  source: string;
  bytes: number;
  sha256: string;
  kind: WalkthroughFileKind;
  /** Kept in backups: small, hand-made files that cannot be fetched again (steps, the pinned helper). */
  backup: boolean;
}

export interface WalkthroughStep {
  /** 1-based, in order. */
  n: number;
  title: string;
  /** Index into `chapters` (0-based). */
  chapter: number;
  fromSec: number;
  toSec: number;
  /** Oak's prose, AUTHORING §21–22. */
  note: string;
  /** "steps/01.strudel" (local only); declared in `files` with kind "step". */
  file: string;
  sha256: string;
  /** Catalogued toolbox IDs the step code uses. */
  toolsUsed: string[];
  /** Names the step code uses that the toolbox does not know: each is a helper name or a `newNames` entry. */
  uncatalogued: string[];
  /** What Oak changed vs the video, and why. */
  changedByOak?: string;
}

/** The creator's helper script (`prebake.strudel`), pinned to one commit. */
export interface WalkthroughHelper {
  file: string;
  repo: string;
  commit: string;
  /** The names the script defines (`register`s or puts on `window`). */
  names: string[];
  /** Calls Oak's pinned copy replaces with no-ops (`midi(...)`, `audioin()`), and why. */
  stubs: { call: string; why: string }[];
}

export interface WalkthroughDef {
  id: WalkthroughId;
  title: string;
  creator: string;
  url: string;
  /** YYYY-MM-DD. */
  uploadedOn: string;
  durationSec: number;
  chapters: { title: string; startSec: number }[];
  helper: WalkthroughHelper | null;
  /** Paths relative to ~/.oak/walkthroughs/<id>/. */
  sampleMaps: { json: string; base: string }[];
  /** Names new in this walkthrough, each with a one-line plain explanation. */
  newNames: { name: string; what: string }[];
  files: WalkthroughFile[];
  steps: WalkthroughStep[];
  /** The unit the walkthrough's node sits in. */
  unit: UnitId;
}

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

/** A local path that stays inside the walkthrough's folder: relative, no `..` segment. */
function pathProblem(path: string): string | null {
  if (path === "") return "is empty";
  if (/^(?:[\\/]|[A-Za-z]:)/.test(path)) return `"${path}" is absolute`;
  if (path.split(/[\\/]/).includes("..")) return `"${path}" contains ".."`;
  return null;
}

/** Checks a walkthrough definition, then freezes it. Throws `ContentDefinitionError` listing every problem. */
export function defineWalkthrough(d: WalkthroughDef): WalkthroughDef {
  const issues: ContentIssue[] = [];
  const add = (path: string, rule: string, message: string) => issues.push({ path, rule, message });

  if (!ID_PATTERNS.walkthrough.test(d.id))
    add("id", "walkthrough.id", `"${d.id}" is not a walkthrough ID (wt.<slug>)`);

  d.files.forEach((f, i) => {
    const problem = pathProblem(f.path);
    if (problem)
      add(
        `files[${i}].path`,
        "walkthrough.file-path",
        `${problem}: files stay inside the walkthrough's folder`,
      );
  });
  const stepFiles = new Set(d.files.filter((f) => f.kind === "step").map((f) => f.path));
  const explained = new Set([...(d.helper?.names ?? []), ...d.newNames.map((n) => n.name)]);

  d.steps.forEach((s, i) => {
    const at = `steps[${i}]`;
    if (s.n !== i + 1)
      add(
        `${at}.n`,
        "walkthrough.step-order",
        `step ${s.n} is at position ${i + 1}: steps are numbered 1..n`,
      );
    if (s.fromSec >= s.toSec)
      add(
        `${at}.toSec`,
        "walkthrough.step-span",
        `step ${s.n} ends before it starts (${s.fromSec}s to ${s.toSec}s)`,
      );
    if (s.toSec > d.durationSec)
      add(
        `${at}.toSec`,
        "walkthrough.step-span",
        `step ${s.n} runs to ${s.toSec}s, past the end of the video (${d.durationSec}s)`,
      );
    if (!Number.isInteger(s.chapter) || s.chapter < 0 || s.chapter >= d.chapters.length)
      add(
        `${at}.chapter`,
        "walkthrough.chapter",
        `step ${s.n} names chapter ${s.chapter}; there are ${d.chapters.length}`,
      );
    if (!stepFiles.has(s.file))
      add(`${at}.file`, "walkthrough.step-file", `"${s.file}" is not declared in files with kind "step"`);
    for (const name of s.uncatalogued)
      if (!explained.has(name))
        add(
          `${at}.uncatalogued`,
          "walkthrough.uncatalogued",
          `"${name}" is neither a helper name nor listed in newNames with an explanation`,
        );
  });

  if (issues.length > 0) throw new ContentDefinitionError(`walkthrough ${d.id}`, issues);
  return deepFreeze(d);
}
