import { expect, test } from "bun:test";
import type { DrillSession } from "@oak/api";
import { skillOf } from "@oak/content-kit";
import {
  createRegistry,
  DEFAULT_PROFILE,
  FAMILIES,
  lessonFocus,
  repairFocus,
  trialSkills,
} from "@oak/drills";
import { syllabus } from "../../../content/syllabus.ts";
import { inflightKey } from "./inflight.ts";
import { plannedSource, staircaseSource } from "./sources.ts";

const registry = createRegistry(FAMILIES, []);
const lessons = syllabus.units.flatMap((u) => u.lessons.map((l) => String(l.id)));
const through = (lesson: string) => (id: string) =>
  lessons.indexOf(id) >= 0 && lessons.indexOf(id) <= lessons.indexOf(lesson);
const scales = "fam.key.scale-spell";

test("the open scale family only offers the scales taught so far", () => {
  const { def } = registry.family(scales);
  const target = (skill: string, last: string) => lessonFocus(def, skill, through(last));
  expect(target("S07", "U10.L06")?.targets).toEqual(["harmonic-minor"]);
  expect(target("S07", "U10.L06")?.contrasts).not.toContain("melodic-minor");
  expect(target("S08", "U10.L07")).toBeNull();
  expect(target("S08", "U10.L08")?.level).toBe(3);
  expect(target("S09", "U11.L01")?.level).toBe(4);
  expect(target("S10", "U11.L01")).toBeNull();
  expect(target("S10", "U11.L02")?.targets).toEqual(["minor-pentatonic"]);
  expect(target("S10", "U11.L02")?.contrasts).not.toContain("blues");
  expect(target("S11", "U11.L03")?.targets).toEqual(["blues"]);
  expect(lessonFocus(registry.family("fam.jzz.ii-v").def, "J06", through("J2.L01"))).toBeNull();
  expect(lessonFocus(registry.family("fam.jzz.guide").def, "J07", () => true, 4)?.level).toBe(1);
});

test("focused maps and repairs regenerate the same topics, with real contrasts in unpredictable places", () => {
  for (const [id, skill, last] of [
    [scales, "S08", "U10.L08"],
    [scales, "S10", "U11.L02"],
    ["fam.int.in-key", "P01", "U04.L02"],
    ["fam.chd.spell", "C03", "U05.L03"],
    ["fam.chd.spell", "C06", "U11.L04"],
    ["fam.rhy.meter", "R16", "R2.L02"],
    ["fam.rhy.read", "N08", "U13.L03"],
    ["fam.rhy.read", "R09", "U13.L03"],
    ["fam.rhy.dictation", "N08", "U13.L06"],
    ["fam.har.bass", "B02", "U08.L05"],
    ["fam.har.bass", "B03", "U08.L05"],
    ["fam.har.bass", "B02", "U10.L04"],
    ["fam.har.bass", "B03", "U10.L04"],
    ["fam.har.bass", "B05", "J3.L04"],
    ["fam.code.functions", "F06", "U09.L06"],
    ["fam.snd.params", "D02", "A1.L04"],
    ["fam.snd.params", "D06", "A1.L05"],
    ["fam.snd.params", "D07", "A1.L06"],
    ["fam.snd.roles", "D10", "A2.L05"],
    ["fam.jzz.ii-v", "J06", "J2.L02"],
    ["fam.jzz.ii-v", "J10", "J4.L01"],
    ["fam.frm.blues", "J12", "J4.L03"],
    ["fam.jzz.guide", "J07", "J1.L04"],
    ["fam.jzz.guide", "V06", "J1.L04"],
    ["fam.deg.fet-major", "E05", "U03.L10"],
  ] as const) {
    const family = registry.family(id);
    const { def } = family;
    const done = through(last);
    const focus = lessonFocus(def, skill, done);
    if (!focus) throw Error(`${skill} after ${last}`);
    const open = def.categories.filter((c) => done(c.unlockAt)).map((c) => c.id);
    const orders = new Set<string>();
    const profile = { ...DEFAULT_PROFILE, quiet: skill !== "V06" };
    for (let i = 0; i < 8; i++) {
      const session: DrillSession = {
        id: "test",
        sessionId: null,
        setId: `test-${i}`,
        familyIds: [id],
        purpose: "practice",
        focus: { [id]: null },
        levels: { [id]: focus.level },
        openCategories: { [id]: open },
        trialsPlanned: def.trialsPerSet,
        startedAt: "2026-10-12T12:00:00Z",
        finishedAt: null,
      };
      const practice = () => staircaseSource(family, session, profile, focus.level, focus.level, 0, skill);
      const source = practice();
      const reload = practice();
      const repair = plannedSource(
        { registry, states: new Map(), profile, easyFirst: false, sungResolutions: 0 },
        family,
        { ...session, purpose: "repair", focus: { [id]: repairFocus(skill) } },
      );
      const own = Array.from({ length: source.total }, (_, idx) => {
        const { trial, spec } = source.at(idx, []);
        expect(open).toContain(trial.category);
        expect(spec).toEqual(reload.at(idx, []).spec);
        expect(spec).toEqual(repair.at(idx, []).spec);
        expect(trial.level).toBe(focus.level);
        return trialSkills(def, trial.category, trial.params).map(skillOf).includes(skill);
      });
      orders.add(own.join(""));
      expect(own.filter(Boolean).length).toBe(
        focus.contrasts.length ? Math.ceil(source.total / 2) : source.total,
      );
    }
    if (focus.contrasts.length) expect(orders.size).toBeGreaterThan(1);
  }
});

test("C3 chord spelling stays varied after a reload into the middle of free practice", () => {
  const id = "fam.chd.spell";
  const family = registry.family(id);
  const session: DrillSession = {
    id: "spelling",
    setId: "natural",
    purpose: "practice",
    sessionId: null,
    familyIds: [id],
    levels: { [id]: 1 },
    openCategories: { [id]: ["triad-naturals"] },
    focus: { [id]: null },
    trialsPlanned: 6,
    startedAt: "2026-10-12T12:00:00Z",
    finishedAt: null,
  };
  const source = () => staircaseSource(family, session, DEFAULT_PROFILE, 1, 1);
  const start = source();
  const prompts = Array.from({ length: 6 }, (_, i) => start.at(i, []).trial);
  expect(new Set(prompts.map((t) => t.params.prompt)).size).toBe(6);
  expect(source().at(5, []).trial).toEqual(prompts[5] as NonNullable<(typeof prompts)[5]>);
});

test("topics never overwrite each other's answer drafts or a broad set", () => {
  const key = (practiceSkill: string | null) =>
    inflightKey({ warmupItemId: null, purpose: "practice", familyIds: [scales], practiceSkill });
  expect(key(null)).toBe("practice:fam.key.scale-spell");
  expect(new Set([key("S07"), key("S08"), key(null)]).size).toBe(3);
});
