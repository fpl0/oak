import { expect, test } from "bun:test";
import type { DrillSession } from "@oak/api";
import { reviewSetId } from "@oak/drills";
import { realCourse } from "../testing/course.ts";
import { harness } from "../testing/harness.ts";
import { SimLearner } from "../testing/learner.ts";

test("only new single-family, post-introduction L1 listening reviews change their sampler", async () => {
  const content = await realCourse();
  const h = await harness({ content, dev: true });
  try {
    const me = new SimLearner(h, content);
    await me.api("POST", "/api/dev/seed", { point: "U04.CP due" });
    const sessionId = (await me.startSession(await me.today())).id;
    const family = "fam.deg.fet-major";
    const { srs } = h.server.deps.repos;
    const state = srs.family(family);
    if (!state) throw Error("missing family");
    const route = "/api/drills/sessions";
    const start = (warmupItemId: string, purpose: DrillSession["purpose"] = "srs", familyIds = [family]) =>
      me.api<DrillSession>("POST", route, { sessionId, purpose, familyIds, warmupItemId });
    const original = (s: DrillSession) => expect(s.setId).toBe(s.id);
    srs.saveFamily({ ...state, level: 1, blockedRemaining: 1, compositeId: null });
    const old = await start("first");
    original(old);
    srs.saveFamily({ ...state, level: 1, blockedRemaining: 0, compositeId: null });
    // A get or repeated Start must retain a previous set's exact seed.
    expect(await start("first")).toEqual(old);
    const next = await start("second");
    expect(next.setId).toBe(reviewSetId(next.id, family, 1, 0));
    expect(next.setId).not.toBe(next.id);
    for (const set of [old, next]) {
      const saved = await me.api<{ session: DrillSession }>("GET", `${route}/${set.id}`);
      expect(saved.session).toEqual(set);
    }
    for (const purpose of ["anchor", "practice", "keepalive", "repair"] as const)
      original(await start(purpose, purpose));
    original(await start("mix", "srs", [family, "fam.pit.steps"]));
    srs.saveFamily({ ...state, level: 2, blockedRemaining: 0, compositeId: null });
    original(await start("higher"));
  } finally {
    await h.close();
  }
});
