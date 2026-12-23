// The review ledger is an index, not verification. Content checks run separately.
// Bun from the repository root. No solutions, personal data or profile reads.
import { flattenExercise } from "@oak/content-kit";
import { registries as r } from "../../content/index.ts";
import { loadCheckpointFiles, loadLessons } from "../../content/lib/load.bun.ts";
import { capstonesWithSongTests } from "../../content/validate/song-tests.ts";
import { exerciseCode } from "./generate.ts";

const lessons = (await loadLessons()).lessons.filter((f) => !f.sample);
const checkpoints = (await loadCheckpointFiles()).defs;
const projects = await capstonesWithSongTests(r.capstones);
const rows = [];
function row(surface, id, step, exercise, kind, skills, required = [], clips = 0, tests = []) {
  rows.push({
    surface,
    id,
    step,
    exercise,
    kind,
    skills: skills.join(" "),
    required: required.join(" "),
    clips,
    positive: tests.filter((t) => t.expect === "pass").length,
    negative: tests.filter((t) => t.expect === "fail").length,
    other: tests.filter((t) => t.expect !== "pass" && t.expect !== "fail").length,
  });
}
function inspect(surface, id, step, ex) {
  for (const e of flattenExercise(ex)) {
    const clips =
      exerciseCode(e).filter((c) => !c.what.startsWith("test:")).length +
      (e.answer?.options ?? []).filter((o) => o.audio).length;
    row(
      surface,
      id,
      step,
      e.id,
      e.kind,
      e.skills.map((s) => s.skill),
      e.rubric?.filter((r) => r.required).map((r) => r.id),
      clips,
      e.tests,
    );
  }
}
for (const unit of r.syllabus.units) {
  for (const l of unit.lessons) {
    const found = lessons.find((x) => x.def.id === l.id);
    if (!found) throw new Error(`Missing ${l.id}`);
    for (const s of found.def.steps) {
      if (s.example) row("demonstration", l.id, s.id, "", "example", [], [], 1);
      if (s.exercise) inspect("lesson", l.id, s.id, s.exercise);
      if (!s.example && !s.exercise) row("reading", l.id, s.id, "", s.kind ?? "text", []);
    }
  }
}
for (const cp of checkpoints) {
  for (const [i, e] of cp.authored.entries()) inspect("checkpoint", cp.id, `item ${i + 1}`, e);
  inspect("checkpoint", cp.id, "make", cp.make);
  for (const [skill, families] of Object.entries(cp.recipe.families))
    for (const family of families) row("generator", cp.id, "recipe", family, "drill", [skill]);
}
for (const c of projects) {
  if (c.brief) inspect("project", c.id, "brief", c.brief);
  for (const s of c.sessionDefs) {
    row(
      "session",
      c.id,
      s.id,
      s.title,
      c.kind,
      [],
      s.rubric?.filter((r) => r.required).map((r) => r.id),
      Number(Boolean(s.starter)),
    );
    if (s.formMap) row("transcription", c.id, s.id, "form", "form-map", []);
    for (const x of s.checks ?? [])
      row("transcription", c.id, s.id, x.id, x.layer, [], [x.pass], Number(Boolean(x.given?.rhythmSkeleton)));
  }
}
for (const song of r.unitSongs)
  for (const item of song.plan)
    row("song", song.id, item.lesson, song.title, item.kind, [], item.parts ?? []);
for (const f of r.families)
  row(
    "family",
    f.id,
    "",
    f.title,
    f.kind,
    f.skills.map((s) => s.skill),
  );
const quote = (cell) => `"${String(cell).replaceAll('"', '""')}"`;
const csv = `${[Object.keys(rows[0]), ...rows.map((r) => Object.values(r))].map((r) => r.map(quote).join(",")).join("\n")}\n`;
const file = process.argv[2];
if (!file) throw new Error("Supply a destination .csv path.");
await Bun.write(file, csv);
for (const surface of new Set(rows.map((r) => r.surface))) {
  const selection = rows.filter((r) => r.surface === surface);
  const total = (key) => selection.reduce((sum, r) => sum + r[key], 0);
  console.log(
    surface,
    selection.length,
    "rows",
    total("positive"),
    "passes expected",
    total("negative"),
    "misses expected",
    total("other"),
    "other",
    total("clips"),
    "score uses",
  );
}
