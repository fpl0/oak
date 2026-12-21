// What `bun run walkthrough:check <id>` checks (spec docs/superpowers/specs/2026-11-26-walkthroughs-design.md §7,
// "nothing plays silent"): every step of a walkthrough, read from its local files (~/.oak/walkthroughs/<id>/), against
// its definition and the pinned Strudel. Per step:
//   1. the step file's SHA-256 against `steps[].sha256`;
//   2. `stepFacts` re-derived against the committed `toolsUsed`/`uncatalogued`;
//   3. an offline render of CHECK_CYCLES cycles inside the walkthrough's scope (its sample maps and helper): any
//      `missing-sound`, any evaluation error, a silent take, fails;
//   4. one render per distinct sound the step played, the step's code with everything else filtered out
//      (`soundAudible`), each above the audibility floor.
// The renders run in a browser (check-browser.ts drives the page); this module holds everything else, so the CLI and
// the browser spec share it.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import type { WalkthroughDef, WalkthroughStep } from "@oak/content-kit";
import { toolbox } from "../../content/toolbox.ts";
import { indexToolbox, type ToolIndex } from "../../packages/grader/src/lint/toolbox.ts";
import { stepFacts } from "../../packages/grader/src/lint/walkthrough-facts.ts";

/** Cycles each step is rendered for: live-coded steps are loops with no form, so the check plays eight of them. */
export const CHECK_CYCLES = 8;

/** `WalkthroughScopeSpec` (packages/strudel/src/walkthrough-scope.ts), restated: the Bun project cannot import it. */
export interface ScopeSpec {
  publicRoot: string;
  sampleMaps: { json: string; base: string }[];
  helperSource: string | null;
  helperStubs: string[];
}

/** One step's render inside the scope: what played, or the renderer's typed refusal (`PieceRenderError`). */
export type StepRender =
  | {
      ok: true;
      sounds: string[];
      /** The voice a value with no `s` plays in the scope (superdough's `getDefaultValue("s")`). */
      defaultSound: string;
      cps: number;
      cycles: number;
    }
  | { ok: false; code: string; message: string; missing: string[] };

export interface SoundCheck {
  audible: boolean;
  /** RMS of the isolated sound, dBFS; null when it never rendered (or was bit-silent). */
  levelDb: number | null;
  error?: string;
}

/** The browser side: an offline render with `extra` and `cycles`, and the audibility harness with `extra`. */
export interface StepRenderer {
  render(code: string, spec: ScopeSpec, cycles: number): Promise<StepRender>;
  soundAudible(
    sound: string,
    code: string,
    spec: ScopeSpec,
    at: { cycles: number; cps: number },
  ): Promise<SoundCheck>;
}

export interface StepReport {
  n: number;
  title: string;
  failures: string[];
}

export interface CheckReport {
  ok: boolean;
  /** Problems with the walkthrough as a whole (its helper file), before any step. */
  setup: string[];
  steps: StepReport[];
  lines: string[];
}

/** A walkthrough's local folder: `$OAK_DATA_DIR/walkthroughs/<id>`, default ~/.oak (as server/src/config.ts, fetch.ts). */
export function walkthroughRoot(id: string, env: Record<string, string | undefined> = process.env): string {
  return join(resolve(env.OAK_DATA_DIR?.trim() || join(homedir(), ".oak")), "walkthroughs", id);
}

/** The server's files route for a walkthrough (`/api/walkthroughs/:id/files/:path`), ending in `/`. */
export const filesRoot = (id: string): string => `/api/walkthroughs/${encodeURIComponent(id)}/files/`;

/** `midi(...)` → `midi`: the name a stub binds (`def.helper.stubs[].call`). */
export function stubName(call: string): string {
  const name = /^\s*([A-Za-z_$][\w$]*)/.exec(call)?.[1];
  if (!name) throw new Error(`A helper stub must start with the name it binds: "${call}"`);
  return name;
}

/** The scope spec the page and the renderers enter for `def`, with the pinned helper's text. */
export function scopeSpecOf(def: WalkthroughDef, helperSource: string | null): ScopeSpec {
  return {
    publicRoot: filesRoot(def.id),
    sampleMaps: def.sampleMaps.map((m) => ({ json: m.json, base: m.base })),
    helperSource,
    helperStubs: [...new Set((def.helper?.stubs ?? []).map((s) => stubName(s.call)))],
  };
}

/** Single quotes: the transpiler reads a double-quoted string as mini-notation. */
const jsString = (s: string): string => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;

/**
 * The step's code playing only `sound`, keyed as superdough keys a value (`bank_s`, as `soundKeyOf` in
 * packages/strudel/src/preload.ts): a value with no `s` (a bare `note()`) plays `defaultSound`. `all()` is put first:
 * its transforms apply after the whole code has run, and the code's own last expression stays its result when nothing
 * is labelled.
 */
export function isolateSound(code: string, sound: string, defaultSound: string): string {
  const s = `(v.s === undefined ? ${jsString(defaultSound)} : v.s)`;
  const key = `(typeof v.bank === 'string' && v.bank.length > 0 ? v.bank + '_' + ${s} : ${s})`;
  return `all((x) => x.filterValues((v) => v != null && typeof v === 'object' && ${key} === ${jsString(sound)}));\n${code}`;
}

const sha256 = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

async function readLocal(root: string, path: string): Promise<Uint8Array | null> {
  try {
    return new Uint8Array(await readFile(join(root, path)));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

function listDiff(label: string, now: readonly string[], def: readonly string[]): string | null {
  const added = now.filter((x) => !def.includes(x));
  const removed = def.filter((x) => !now.includes(x));
  if (added.length || removed.length) {
    const parts = [
      ...(added.length ? [`now also ${added.join(", ")}`] : []),
      ...(removed.length ? [`no longer ${removed.join(", ")}`] : []),
    ];
    return `${label} differ from the def: ${parts.join("; ")}`;
  }
  if (now.join("\n") !== def.join("\n")) return `${label} differ from the def in order`;
  return null;
}

async function checkStep(
  step: WalkthroughStep,
  root: string,
  spec: ScopeSpec | null,
  renderer: StepRenderer,
  index: ToolIndex,
): Promise<StepReport> {
  const failures: string[] = [];
  const report = { n: step.n, title: step.title, failures };
  const bytes = await readLocal(root, step.file);
  if (!bytes) {
    failures.push(`missing file ${step.file}`);
    return report;
  }
  // 1. The file is the one the def was written from.
  const actual = sha256(bytes);
  if (actual !== step.sha256)
    failures.push(`changed: ${step.file} has sha256 ${actual.slice(0, 12)}…, not the def's`);

  // 2. The committed facts are this code's. `uncatalogued` lists the helper's names too (WalkthroughStep), so no
  //    helper names are passed.
  const code = new TextDecoder().decode(bytes);
  const facts = stepFacts(code, index, []);
  for (const diff of [
    listDiff("toolsUsed", facts.toolsUsed, step.toolsUsed),
    listDiff("uncatalogued", facts.uncatalogued, step.uncatalogued),
  ])
    if (diff) failures.push(diff);

  if (!spec) {
    failures.push("not rendered: the walkthrough's helper file is missing");
    return report;
  }
  // 3. Rendered offline inside the scope.
  const rendered = await renderer.render(code, spec, CHECK_CYCLES);
  if (!rendered.ok) {
    if (rendered.code === "missing-sound" && rendered.missing.length)
      for (const name of rendered.missing) failures.push(`missing-sound ${name}`);
    else failures.push(`${rendered.code}: ${rendered.message}`);
    return report;
  }
  // 4. Each sound it played, alone, is audible.
  for (const sound of rendered.sounds) {
    const row = await renderer.soundAudible(sound, isolateSound(code, sound, rendered.defaultSound), spec, {
      cycles: rendered.cycles,
      cps: rendered.cps,
    });
    if (!row.audible) failures.push(`silent ${sound}${row.error ? ` (${row.error})` : ""}`);
  }
  return report;
}

/** One line per step: `step 3 "A bass line": ok`, or `step 3: <failure>` for each failure. */
export function stepLines(step: StepReport): string[] {
  return step.failures.length
    ? step.failures.map((f) => `step ${step.n}: ${f}`)
    : [`step ${step.n} "${step.title}": ok`];
}

/** Checks every step of `def` from the files under `root` (`<data dir>/walkthroughs/<id>`). */
export async function checkWalkthrough(
  def: WalkthroughDef,
  root: string,
  renderer: StepRenderer,
  index: ToolIndex = indexToolbox(toolbox),
): Promise<CheckReport> {
  const setup: string[] = [];
  let spec: ScopeSpec | null = scopeSpecOf(def, null);
  if (def.helper) {
    const helper = await readLocal(root, def.helper.file);
    if (helper) spec = scopeSpecOf(def, new TextDecoder().decode(helper));
    else {
      setup.push(`helper: missing file ${def.helper.file}`);
      spec = null;
    }
  }
  const steps: StepReport[] = [];
  for (const step of def.steps) steps.push(await checkStep(step, root, spec, renderer, index));
  const lines = [...setup.map((s) => `${def.id}: ${s}`), ...steps.flatMap(stepLines)];
  return { ok: setup.length === 0 && steps.every((s) => s.failures.length === 0), setup, steps, lines };
}
