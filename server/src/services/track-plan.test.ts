import { beforeAll, describe, expect, test } from "bun:test";
import { loadContent } from "../content/loader.ts";
import type { ContentSource } from "../content/types.ts";
import { CONTENT_DIR } from "../testing/course.ts";
import { harness } from "../testing/harness.ts";

const NOW = "2027-06-15T12:00:00.000Z";
let full: ContentSource;
beforeAll(async () => {
  full = await loadContent({ contentDir: CONTENT_DIR });
});

describe("TrackPlanService.offers", () => {
  test("honors opts.except so a session already planned as the New block is omitted from trackOffers", async () => {
    const h = await harness({ content: full, now: NOW });
    try {
      const { repos, services } = h.server.deps;
      // Open Jazz (J.main -> U13.CP) and Rhythm (R.main -> U13.CP).
      for (const cp of ["U01.CP", "U02.CP", "U03.CP", "U05.CP", "U07.CP", "U09.CP", "U11.CP", "U13.CP"]) {
        repos.checkpoints.start(cp, 1, NOW, []);
        repos.checkpoints.finish(cp, 1, {
          finishedAt: NOW,
          score: 1,
          passed: true,
          softPass: false,
          perSkill: [],
          detail: { learnerDay: NOW.slice(0, 10) },
        });
      }
      services.tracks.recordGates("U13.CP");
      services.trackPlan.setFocus("J");

      const all = services.trackPlan.offers(20, { day: NOW.slice(0, 10) });
      const ids = all.map((o) => o.next.mapItemId);
      expect(ids).toContain("J1.L01");
      expect(ids).toContain("R1.L01");
      expect(all[0]?.trackId).toBe("J");

      const filtered = services.trackPlan.offers(20, { day: NOW.slice(0, 10), except: "J1.L01" });
      expect(filtered.map((o) => o.next.mapItemId)).not.toContain("J1.L01");
      expect(filtered.map((o) => o.next.mapItemId)).toContain("R1.L01");
    } finally {
      await h.close();
    }
  });

  test("TracksService.gateStates formats lesson requirements with human lesson titles instead of raw IDs", async () => {
    const h = await harness({ content: full, now: NOW });
    try {
      const gates = h.server.deps.services.tracks.gateStates();
      const side = gates.find((g) => g.gateId === "A.side");
      const forms = gates.find((g) => g.gateId === "J.forms");
      expect(side?.requires[0]?.label).toBe("“Degrees in Code” completed");
      expect(forms?.requires[0]?.label).toBe("“Hearing Secondaries” completed");
    } finally {
      await h.close();
    }
  });
});
