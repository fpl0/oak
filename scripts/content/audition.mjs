// Bun from the repository root. See docs/reviews/oak-3 for a local, offline run.
// Never publish this temporary manifest. It contains authored reference answers.

import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { flattenExercise, stripMarkers } from "@oak/content-kit";
import { bindFamily, createRng, DEFAULT_PROFILE, gradeAnswer, trialAudio } from "@oak/drills";
import { tempoLine } from "@oak/theory";
import { puzzles } from "../../app/src/listen/rebuild/puzzles.ts";
import { studies, take } from "../../app/src/listen/studies.ts";
import { writingSong } from "../../app/src/listen/write/phrase.ts";
import { writingStudies } from "../../app/src/listen/write/pieces.ts";
import { callParts } from "../../app/src/studio/composition/model.ts";
import { STARTER_SONGS } from "../../app/src/studio/templates.ts";
import { bandMeter } from "../../content/bands/index.ts";
import { registries as r } from "../../content/index.ts";
import { loadCheckpointFiles, loadLessons } from "../../content/lib/load.bun.ts";
import { compositions } from "../../content/studio/composition.ts";
import { capstonesWithSongTests } from "../../content/validate/song-tests.ts";
import { arrangedTotal, sectionsFromAst } from "../../packages/grader/src/lint/ast.ts";
import { OAK_STUDIES } from "../../server/src/services/studies.ts";
import { exerciseCode } from "./generate.ts";

const out = process.env.OAK_AUDITION;
if (!out) throw new Error("Set OAK_AUDITION to an empty temporary directory outside the course.");
const store = new Map();
function add(id, code, meter = "4/4", bars = 1) {
  const form = sectionsFromAst(code);
  const span = arrangedTotal(form) ?? form?.performanceBars ?? bars;
  if (!Number.isInteger(span) || span < 1 || span > 128)
    throw new RangeError(`${id} has no safe render span (${span})`);
  const obj = { code, meter, loopBars: span };
  const hash = createHash("sha256").update(JSON.stringify(obj)).digest("hex").slice(0, 20);
  if (store.has(hash)) store.get(hash).uses.push(id);
  else store.set(hash, { hash, uses: [id], obj });
}
for (const c of compositions) add(`piece-${c.after}`, c.code, c.meter, c.bars);
for (const c of compositions)
  if (callParts(c).length > 1)
    for (const p of callParts(c)) add(`solo-${c.after}-${p.label}`, p.code, c.meter, c.bars);
for (const [n, study] of studies.entries())
  for (const changed of [true, false])
    for (const solo of [true, false]) {
      const t = take(study, changed, solo);
      add(`listen-${n}-${t.id}`, t.code, t.meter, t.bars);
    }
// Each composite samples its member families. Exercise one deterministic
// draw of every declared category at each level of those families directly.
let trials = 0,
  plans = 0,
  answers = 0;
for (const family of r.families) {
  if (family.id.startsWith("fam.mix.")) continue;
  const generator = bindFamily(family);
  const openCategories = family.categories.map((c) => c.id);
  for (const [level, settings] of family.levels.entries()) {
    for (const [index, category] of settings.categories.entries()) {
      const id = `${family.id}/${level + 1}/${category}`;
      const t = generator.generate(createRng(25 + 17 * level + index), settings, level + 1, DEFAULT_PROFILE, {
        category,
        openCategories,
      });
      trials++;
      const { cue, stimulus, resolution } = trialAudio(t, t.params.key);
      for (const plan of [cue, stimulus, resolution]) {
        if (plan?.events.some((e) => !(e.dur > 0 && e.at >= 0 && Number.isFinite(e.at + e.dur))))
          throw Error(`${id} invalid timing`);
      }
      if (t.events.length && !stimulus.events.length) throw Error(`${id} lost the stimulus`);
      if (stimulus.events.length) {
        plans++;
        add(id, t.code, t.params.meter ?? "4/4", t.params.bars ?? 1);
      }
      // Other trials expect a performance, handled by their own grader.
      if (t.expected && Object.keys(t.expected).length) {
        if (!gradeAnswer(t, { answer: t.expected, rtMs: 1000, replays: 0 }, family).correct)
          throw Error(`${id} rejected its own answer`);
        answers++;
      }
    }
  }
}
console.log(`${trials} practice draws, ${plans} sounding scores, ${answers} answer checks`);
for (const s of OAK_STUDIES) add(s.id, s.answerKey.code, s.meter, s.answerKey.bars);
for (const s of STARTER_SONGS) add(s.id, s.code, s.meter, s.bars);
for (const b of r.bands)
  for (const [f, c] of Object.entries(b.code)) {
    const m = bandMeter(b.id);
    add(
      `${b.id}-${f}`,
      `${tempoLine(m === "7/8" ? 180 : 100, m)}\n${c.replaceAll("{{key}}", "C4:major")}`,
      m,
      b.bars,
    );
  }
for (const c of await capstonesWithSongTests(r.capstones))
  if (c.brief) {
    // Free-running patterns have no explicit arrangement. Hear at least one requested span,
    // including the long, two-chorus tasks. Explicit forms always take precedence.
    const bars = {
      C0: 8,
      C1: 4,
      C2: 8,
      C3: 32,
      C4: 16,
      C5: 24,
      C6: 16,
      C7: 32,
      "CF-A": 32,
      JC1: 16,
      JC2: 24,
      JC3: 32,
      JC4: 32,
      RC1: 8,
      RC2: 8,
      AC1: 32,
      AC2: 8,
    }[c.id];
    add(`${c.id}-starter`, exerciseCode(c.brief)[0].code, c.meter, bars);
    for (const s of c.sessionDefs)
      if (s.starter) add(`${s.id}-starter`, stripMarkers(s.starter).code, c.meter, bars);
    let i = 0;
    for (const t of c.brief.tests)
      if (t.expect === "pass" && t.response.code)
        add(
          `${c.id}-piece${++i}`,
          t.response.code,
          c.meter,
          t.context?.song === "song.st-louis-blues" ? 12 : bars,
        );
  }
for (const c of r.capstones)
  for (const session of c.sessionDefs)
    for (const item of session.checks ?? [])
      if (item.given?.rhythmSkeleton)
        add(`${session.id}-${item.id}-rhythm`, item.given.rhythmSkeleton, c.meter, 4);
for (const entry of r.repertoire) {
  const p = `./content/repertoire/${entry.id.slice(5)}/song.ts`;
  if (!existsSync(p)) continue;
  const s = (await import(process.cwd() + p.slice(1))).default;
  add(s.id, s.answerKey.code, s.meter, s.answerKey.bars);
}
for (const [id, study] of writingStudies)
  for (const [i, line] of study.lines.entries()) {
    const s = writingSong(puzzles.get(id), study, line);
    add(`dictation-${id}-${i}`, s.code, s.meter, s.bars);
  }
function inspect(id, meter, ex) {
  for (const e of flattenExercise(ex)) {
    for (const o of e.answer?.options ?? [])
      if (o.audio) add(`${id}/${e.id}/card-${o.id}`, o.audio, e.meter ?? meter, o.audioBars ?? 1);
    for (const c of exerciseCode(e))
      if (!c.what.startsWith("test:"))
        add(
          `${id}/${e.id}/${c.what}`,
          c.code,
          e.meter ?? meter,
          Array.isArray(e.bars) && e.kind === "code-make" ? e.bars[0] : c.bars,
        );
    if (e.kind === "code-make") {
      const t = e.tests.find((t) => t.expect === "pass" && t.response.code);
      if (t) add(`${id}/take`, t.response.code, e.meter ?? meter, e.bars[0]);
    }
  }
}
for (const cp of (await loadCheckpointFiles()).defs)
  for (const e of [...cp.authored, cp.make]) inspect(cp.id, "4/4", e);
for (const l of (await loadLessons()).lessons)
  if (!l.sample)
    for (const s of l.def.steps) {
      if (s.example) add(`${l.def.id}/${s.id}/example`, s.example.code, l.def.meter, s.example.bars);
      if (s.exercise) inspect(`${l.def.id}/${s.id}`, l.def.meter, s.exercise);
    }
console.log(`${store.size} scores, ${[...store.values()].reduce((n, s) => n + s.uses.length, 0)} uses`);
await Bun.write(`${out}/scores.json`, JSON.stringify([...store.values()]));
