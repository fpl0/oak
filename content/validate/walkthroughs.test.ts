// The walkthrough content kind (spec docs/superpowers/specs/2026-11-26-walkthroughs-design.md §5.1): what
// `defineWalkthrough` refuses, the registry and its ID ledger, Oak's sample walkthrough and its fixture, and the rule
// that the creator's files (video, step code, samples) never enter the public repo.
import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  defineWalkthrough,
  ID_PATTERNS,
  type IdKind,
  isDescriptive,
  type WalkthroughDef,
} from "@oak/content-kit";
import { stepFacts } from "@oak/grader";
import { indexToolbox } from "../../packages/grader/src/lint/toolbox.ts";
import { registries } from "../index.ts";
import { OAK_WALKTHROUGH_UNITS } from "../oak.layout.ts";
import { toolbox } from "../toolbox.ts";
import { SAMPLE_WALKTHROUGH } from "../walkthroughs/_sample/def.ts";
import { writeSampleWalkthrough } from "../walkthroughs/_sample/fixture.ts";
import { placementUnit } from "../walkthroughs/derive.ts";
import { walkthroughById, walkthroughs } from "../walkthroughs/index.ts";

const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

/** A valid two-step definition; each test breaks exactly one thing. */
const base = (): WalkthroughDef => ({
  id: "wt.test-video",
  title: "A test video",
  creator: "Someone",
  url: "https://example.com/watch",
  uploadedOn: "2025-11-09",
  durationSec: 302,
  chapters: [
    { title: "Drums", startSec: 0 },
    { title: "Bass", startSec: 120 },
  ],
  helper: {
    file: "deps/prebake.strudel",
    repo: "https://example.com/helper.git",
    commit: "0123456789abcdef0123456789abcdef01234567",
    names: ["acidenv"],
    stubs: [],
  },
  sampleMaps: [],
  newNames: [{ name: "trancegate", what: "cuts the sound into rhythmic slices" }],
  files: [
    {
      path: "video.mp4",
      source: "https://example.com/watch",
      bytes: 1000,
      sha256: "a".repeat(64),
      kind: "video",
      backup: false,
    },
    {
      path: "deps/prebake.strudel",
      source: "https://example.com/prebake.strudel",
      bytes: 10,
      sha256: "b".repeat(64),
      kind: "helper",
      backup: true,
    },
    {
      path: "steps/01.strudel",
      source: "oak",
      bytes: 10,
      sha256: "c".repeat(64),
      kind: "step",
      backup: true,
    },
    {
      path: "steps/02.strudel",
      source: "oak",
      bytes: 10,
      sha256: "d".repeat(64),
      kind: "step",
      backup: true,
    },
  ],
  steps: [
    {
      n: 1,
      title: "Kick",
      chapter: 0,
      fromSec: 0,
      toSec: 120,
      note: "A kick on every beat.",
      file: "steps/01.strudel",
      sha256: "c".repeat(64),
      toolsUsed: ["tb.s"],
      uncatalogued: ["acidenv"],
    },
    {
      n: 2,
      title: "Bass",
      chapter: 1,
      fromSec: 120,
      toSec: 300,
      note: "A bass under it.",
      file: "steps/02.strudel",
      sha256: "d".repeat(64),
      toolsUsed: ["tb.note"],
      uncatalogued: ["trancegate"],
    },
  ],
  unit: "U02",
});

const refuses = (def: WalkthroughDef, message: RegExp) =>
  expect(() => defineWalkthrough(def)).toThrow(message);

describe("defineWalkthrough", () => {
  test("accepts a valid definition", () => {
    expect(defineWalkthrough(base()).id).toBe("wt.test-video");
  });

  test("defineWalkthrough refuses a step past the video", () => {
    const def = base();
    def.steps[1] = { ...(def.steps[1] as WalkthroughDef["steps"][number]), toSec: 400 };
    expect(def.durationSec).toBe(302);
    refuses(def, /past the end of the video/);
  });

  test("refuses an uncatalogued name nobody explains", () => {
    const def = base();
    def.steps[0] = { ...(def.steps[0] as WalkthroughDef["steps"][number]), uncatalogued: ["acidenv", "dsd"] };
    refuses(def, /"dsd"/);
  });

  test("refuses ../ in a file path", () => {
    const def = base();
    def.files.push({
      path: "deps/../../.ssh/id_rsa",
      source: "x",
      bytes: 1,
      sha256: "e".repeat(64),
      kind: "samples",
      backup: false,
    });
    refuses(def, /\.\./);
  });

  test("refuses an absolute file path", () => {
    const def = base();
    def.files.push({
      path: "/etc/passwd",
      source: "x",
      bytes: 1,
      sha256: "e".repeat(64),
      kind: "samples",
      backup: false,
    });
    refuses(def, /absolute/);
  });

  test("refuses an id outside the grammar", () => {
    refuses({ ...base(), id: "wt.Bad_Id" as WalkthroughDef["id"] }, /wt\.Bad_Id/);
  });

  test("refuses steps not numbered 1..n", () => {
    const def = base();
    def.steps[1] = { ...(def.steps[1] as WalkthroughDef["steps"][number]), n: 3 };
    refuses(def, /numbered/);
  });

  test("refuses a step that ends before it starts", () => {
    const def = base();
    def.steps[0] = { ...(def.steps[0] as WalkthroughDef["steps"][number]), fromSec: 120, toSec: 120 };
    refuses(def, /ends before it starts/);
  });

  test("refuses a chapter index out of range", () => {
    const def = base();
    def.steps[1] = { ...(def.steps[1] as WalkthroughDef["steps"][number]), chapter: 2 };
    refuses(def, /chapter/);
  });

  test("refuses a step file not declared as a step file", () => {
    const missing = base();
    missing.steps[1] = { ...(missing.steps[1] as WalkthroughDef["steps"][number]), file: "steps/09.strudel" };
    refuses(missing, /steps\/09\.strudel/);
    const wrongKind = base();
    wrongKind.steps[0] = { ...(wrongKind.steps[0] as WalkthroughDef["steps"][number]), file: "video.mp4" };
    refuses(wrongKind, /video\.mp4/);
  });
});

/** Every learner-facing string of a walkthrough, with where it sits. */
const copyOf = (w: WalkthroughDef): [string, string][] => [
  [`${w.id} title`, w.title],
  ...w.chapters.map((c, i): [string, string] => [`${w.id} chapters[${i}].title`, c.title]),
  ...w.steps.flatMap((s, i): [string, string][] => [
    [`${w.id} steps[${i}].title`, s.title],
    [`${w.id} steps[${i}].note`, s.note],
    ...(s.changedByOak === undefined
      ? []
      : [[`${w.id} steps[${i}].changedByOak`, s.changedByOak] as [string, string]]),
  ]),
  ...w.newNames.map((n, i): [string, string] => [`${w.id} newNames[${i}].what`, n.what]),
];

// Course IDs never appear in learner copy (AUTHORING §21–22). Capstone IDs (C0–C7) and track units (J1, R2, A1) are left
// out: they are spelled like note names (C4, A1), which a walkthrough's prose names all the time.
const COURSE_ID_KINDS: readonly IdKind[] = [
  "lesson",
  "checkpoint",
  "capstoneSession",
  "gymSession",
  "step",
  "exercise",
  "example",
  "skill",
];
const CORE_UNIT = /^U\d{2}$/;
/** The course IDs in `text`: each word-like token (IDs keep their `.`, `/` and `@`) tested against the ID grammar. */
const courseIdsIn = (text: string): string[] =>
  (text.match(/[A-Za-z0-9][A-Za-z0-9.@/-]*/g) ?? [])
    .map((t) => t.replace(/[.-]+$/, ""))
    .filter((t) => CORE_UNIT.test(t) || COURSE_ID_KINDS.some((k) => ID_PATTERNS[k].test(t)));

describe("walkthrough copy", () => {
  test("the course-ID scan finds IDs in prose and leaves note names alone", () => {
    expect(courseIdsIn("Open in U02.L06, then U02. See U01.CP and R06.")).toEqual([
      "U02.L06",
      "U02",
      "U01.CP",
      "R06",
    ]);
    expect(courseIdsIn('Add `note("<c2 a1 f1 g1>")`: C4, A1 and G2 on Oak\'s plain bass.')).toEqual([]);
  });

  test("every walkthrough's learner-facing copy is descriptive and names no course ID", () => {
    expect(walkthroughs.length).toBeGreaterThan(0);
    for (const w of walkthroughs)
      for (const [where, text] of copyOf(w)) {
        expect([where, isDescriptive(text)]).toEqual([where, true]);
        expect([where, courseIdsIn(text)]).toEqual([where, []]);
      }
  });
});

describe("the walkthrough registry", () => {
  test("wt.sample is registered and its id is locked", () => {
    expect(registries.walkthroughs).toBe(walkthroughs);
    expect(walkthroughById.get("wt.sample")).toBe(SAMPLE_WALKTHROUGH);
    const lock = JSON.parse(readFileSync(join(import.meta.dir, "..", "ids.lock.json"), "utf8")) as {
      ids: { id: string; kind: string }[];
    };
    expect(lock.ids.find((e) => e.id === "wt.sample")).toEqual({ id: "wt.sample", kind: "walkthrough" });
  });

  test("ids are unique", () => {
    expect(new Set(walkthroughs.map((w) => w.id)).size).toBe(walkthroughs.length);
  });

  test("no creator files in the repo", () => {
    const found: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(strudel|mp4|webm|wav|mp3|ogg|flac)$/i.test(name)) found.push(p);
      }
    };
    walk(join(import.meta.dir, "..", "walkthroughs"));
    expect(found).toEqual([]);
  });
});

describe("Oak's sample walkthrough", () => {
  test("is Oak's own: no helper, no sample maps, nothing uncatalogued", () => {
    expect(SAMPLE_WALKTHROUGH.helper).toBeNull();
    expect(SAMPLE_WALKTHROUGH.sampleMaps).toEqual([]);
    expect(SAMPLE_WALKTHROUGH.newNames).toEqual([]);
    expect(SAMPLE_WALKTHROUGH.steps.map((s) => s.uncatalogued)).toEqual([[], [], []]);
  });

  test("the fixture writes exactly the files the definition declares, byte for byte", async () => {
    const dir = mkdtempSync(join(tmpdir(), "oak-wt-sample-"));
    try {
      await writeSampleWalkthrough(dir);
      for (const f of SAMPLE_WALKTHROUGH.files) {
        const bytes = new Uint8Array(readFileSync(join(dir, f.path)));
        expect([f.path, bytes.byteLength, sha256(bytes)]).toEqual([f.path, f.bytes, f.sha256]);
      }
      for (const s of SAMPLE_WALKTHROUGH.steps)
        expect([s.file, sha256(new Uint8Array(readFileSync(join(dir, s.file))))]).toEqual([s.file, s.sha256]);
      const written: string[] = [];
      const walk = (d: string, rel = "") => {
        for (const name of readdirSync(d)) {
          const p = join(d, name);
          if (statSync(p).isDirectory()) walk(p, `${rel}${name}/`);
          else written.push(`${rel}${name}`);
        }
      };
      walk(dir);
      expect(written.sort()).toEqual(SAMPLE_WALKTHROUGH.files.map((f) => f.path).sort());
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("the test video stays small", () => {
    const video = SAMPLE_WALKTHROUGH.files.find((f) => f.kind === "video");
    expect(video?.bytes).toBeLessThanOrEqual(100_000);
  });
});

/** Validation only. Never mix a partial set of steps with files from another source. */
function stepSource(
  id: string,
  env: Record<string, string | undefined> = process.env,
  fixtures = resolve(import.meta.dir, "../../walkthrough-local"),
) {
  const explicit = env.OAK_WALKTHROUGH_FIXTURES?.trim();
  if (explicit) return { root: resolve(explicit, id), skip: false };
  const data = resolve(env.OAK_DATA_DIR?.trim() || join(homedir(), ".oak"));
  const profile = join(data, "walkthroughs", id);
  if (existsSync(join(profile, "steps"))) return { root: profile, skip: false };
  const local = join(fixtures, id);
  return { root: local, skip: !existsSync(local) };
}

describe("the walkthroughs' committed facts", () => {
  const index = indexToolbox(toolbox);
  test("the trance walkthrough links the short orbit and attack calls to their Toolbox entries", () => {
    const pilot = walkthroughs.find((w) => w.id === "wt.switch-angel-trance-again");
    expect(pilot?.steps).toHaveLength(7);
    for (const step of pilot?.steps ?? []) {
      const probe = step.n < 6 ? 's("bd").o(2)' : 's("bd").o(2).att(.03)';
      const facts = stepFacts(probe, index, []);
      for (const id of ["tb.orbit", "tb.adsr"]) {
        expect(step.toolsUsed.includes(id), step.file).toBe(facts.toolsUsed.includes(id));
      }
      expect(step.uncatalogued).not.toContain("o");
      expect(step.uncatalogued).not.toContain("att");
    }
  });

  test("an isolated profile can use private steps, but a missing explicit source or partial profile fails", () => {
    const dir = mkdtempSync(join(tmpdir(), "oak-wt-source-"));
    try {
      const id = "wt.example";
      const env = { OAK_DATA_DIR: join(dir, "data") };
      const fixtures = join(dir, "private");
      const local = join(fixtures, id);
      const profile = join(env.OAK_DATA_DIR, "walkthroughs", id);
      expect(stepSource(id, env, fixtures).skip).toBe(true);
      mkdirSync(join(local, "steps"), { recursive: true });
      expect(stepSource(id, env, fixtures)).toEqual({ root: local, skip: false });
      mkdirSync(join(profile, "steps"), { recursive: true });
      expect(stepSource(id, env, fixtures)).toEqual({ root: profile, skip: false });
      const explicit = join(dir, "missing");
      expect(stepSource(id, { ...env, OAK_WALKTHROUGH_FIXTURES: explicit }, fixtures)).toEqual({
        root: join(explicit, id),
        skip: false,
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // The sample's files are written by its fixture (tested above). Other steps stay private.
  for (const w of walkthroughs.filter((x) => x.id !== "wt.sample")) {
    const { root, skip } = stepSource(w.id);
    const name = skip
      ? `committed facts match the local step files (${w.id}: missing private steps, see docs/development.md)`
      : `committed facts match the local step files (${w.id})`;
    test.skipIf(skip)(name, () => {
      for (const step of w.steps) {
        const bytes = new Uint8Array(readFileSync(join(root, step.file)));
        // `uncatalogued` lists the helper's names too (WalkthroughStep), so no helper names are passed.
        const facts = stepFacts(new TextDecoder().decode(bytes), index, []);
        expect([step.file, sha256(bytes), facts.toolsUsed, facts.uncatalogued]).toEqual([
          step.file,
          step.sha256,
          step.toolsUsed,
          step.uncatalogued,
        ]);
        const declared = w.files.find((f) => f.path === step.file);
        expect([step.file, declared?.sha256, declared?.bytes]).toEqual([
          step.file,
          step.sha256,
          bytes.byteLength,
        ]);
      }
    });
  }

  test("each walkthrough's place on the tree is placementUnit of its tools, pinned in OAK_WALKTHROUGH_UNITS", () => {
    const placed = walkthroughs;
    expect(Object.keys(OAK_WALKTHROUGH_UNITS).sort()).toEqual(placed.map((w) => w.id).sort());
    for (const w of placed) {
      const unit = placementUnit([...new Set(w.steps.flatMap((s) => s.toolsUsed))]);
      expect([w.id, w.unit, OAK_WALKTHROUGH_UNITS[w.id]]).toEqual([w.id, unit, unit]);
    }
    expect(OAK_WALKTHROUGH_UNITS["wt.switch-angel-trance-again"]).toBe("A2");
  });
});
