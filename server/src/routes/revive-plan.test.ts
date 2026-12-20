import { expect, test } from "bun:test";
import type { WarmupItem } from "@oak/api";
import { createSrs } from "@oak/srs";
import { realCourse } from "../testing/course.ts";
import { harness } from "../testing/harness.ts";
import { revivePlan } from "./practice.ts";

test("Revive shows exactly the sampled mixed members and time, including a graduated rhythm skill", async () => {
  const h = await harness({ content: await realCourse(), now: "2026-11-11T12:00:00.000Z" });
  try {
    const d = h.server.deps;
    const srs = await createSrs({ fuzz: 0 });
    const now = h.clock.now();
    const at = now.toISOString();
    const member = "fam.rhy.echo";
    const composite = "fam.mix.rhythm";
    const card = srs.createCard("family", member, now, "graduated");
    d.repos.srs.saveCard(card, { desiredRetention: 0.9 }, at);
    d.repos.srs.saveFamily({
      familyId: member,
      level: 3,
      promoDay: null,
      categoryStats: {},
      confusion: {},
      blockedRemaining: 0,
      compositeId: composite,
      graduatedAt: at,
      updatedAt: at,
    });
    const rated = srs.rate(srs.createCard("composite", composite, now), 3, now).card;
    d.repos.srs.saveCard(rated, { desiredRetention: 0.9 }, at);
    for (const id of ["U01.L01", "U01.L04", "U01.L09"]) {
      d.repos.lessons.saveProgress({ ...d.services.gates.lessonProgress(id), status: "completed" });
    }
    h.clock.advance(30 * 24 * 3600 * 1000);
    const mixed: WarmupItem = {
      id: "mixed",
      kind: "composite-set",
      familyId: composite,
      members: [member],
      cardIds: [composite],
      level: null,
      trials: 2,
      estSec: 35,
      mic: false,
      rated: true,
    };
    const gridOnly: WarmupItem = { ...mixed, members: ["fam.rhy.dictation"] };
    const plan = (item: WarmupItem) => revivePlan(d, [item], "E01", false);
    const missed = plan(gridOnly);
    expect(missed.map.nodes.find((n) => n.skillId === "E01")?.freshness).toBeLessThan(1);
    expect(missed.map.nodes.find((n) => n.skillId === "E01")?.drying).toBe(false);
    expect(missed.items).toEqual([]);
    expect(missed.map.reviveSec).toBe(0);
    const included = plan(mixed);
    expect(included.map.nodes.find((n) => n.skillId === "E01")?.drying).toBe(true);
    expect(included.items).toEqual([mixed]);
    expect(included.map.reviveSec).toBe(mixed.estSec);
    expect(revivePlan(d, [mixed], null, false).map.reviveSec).toBe(mixed.estSec);
  } finally {
    await h.close();
  }
});

test("Revive distinguishes an open skill from the topics in today's actual level, including repairs", async () => {
  const h = await harness({ content: await realCourse(), now: "2026-11-11T12:00:00.000Z" });
  try {
    const d = h.server.deps;
    const id = "fam.key.scale-spell";
    const now = h.clock.now();
    const srs = await createSrs({ fuzz: 0 });
    const rated = srs.rate(srs.createCard("concept", id, now), 3, now).card;
    d.repos.srs.saveCard(rated, { desiredRetention: 0.9 }, now.toISOString());
    const complete = (lesson: string) =>
      d.repos.lessons.saveProgress({ ...d.services.gates.lessonProgress(lesson), status: "completed" });
    for (const lesson of ["U03.L01", "U03.L07", "U10.L01", "U10.L06"]) complete(lesson);
    h.clock.advance(30 * 24 * 3600 * 1000);
    const set: WarmupItem = {
      id: "spell",
      kind: "concept-set",
      familyId: id,
      members: [],
      cardIds: [id],
      level: 3,
      trials: 4,
      estSec: 80,
      mic: false,
      rated: true,
    };
    const plan = (skill: string, item: WarmupItem) => revivePlan(d, [item], skill, false);
    expect(plan("S07", set).items).toHaveLength(1);
    expect(plan("S08", set).items).toHaveLength(0);
    complete("U10.L08");
    expect(plan("S08", { ...set, level: 2 }).items).toEqual([]);
    expect(plan("S08", set).items).toEqual([set]);
    const repair: WarmupItem = { ...set, level: 1, kind: "repair" };
    d.repos.checkpoints.setRepairs(
      "U10.CP",
      ["S08", "S07"].map((skillId) => ({ skillId, familyId: id, sets: 1 })),
      h.clock.now().toISOString(),
    );
    expect(plan("S07", repair).items).toEqual([]);
    expect(plan("S08", repair).items).toEqual([repair]);
  } finally {
    await h.close();
  }
});
