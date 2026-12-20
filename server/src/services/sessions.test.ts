import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createSrs } from "@oak/srs";
import { type Harness, harness } from "../testing/harness.ts";

let h: Harness;

beforeEach(async () => {
  h = await harness();
  const { repos } = h.server.deps;
  repos.profile.patch({ timezone: "UTC", inputKind: "builtin" });
  const scheduler = await createSrs({ timeZone: "UTC" });
  const now = h.clock.now();
  repos.srs.saveCard(
    scheduler.createCard("fact", "fact.treble.C4", now, "active"),
    { desiredRetention: scheduler.desiredRetention("fact") },
    now.toISOString(),
  );
});

afterEach(async () => {
  await h.close();
});

describe("SessionsService.end keep-alive qualification", () => {
  test("qualifies today when a keep-alive completes a fact-set review in under 2 minutes and skips the riff", async () => {
    const { services } = h.server.deps;
    const session = services.sessions.start({
      kind: "keepalive",
      mapItemId: null,
      targetMinutes: 15,
    });
    h.clock.advance(20_000);
    const res = await h.req("POST", "/api/srs/review", {
      cardId: "fact.treble.C4",
      drillSessionId: null,
      outcome: {
        meanCredit: 1,
        medianRtMs: 900,
        extraReplays: 0,
        hintRung: 0,
        revealed: false,
        playedLevel: null,
        meanAbsCents: null,
      },
    });
    expect(res.status).toBe(200);
    h.clock.advance(10_000);

    const summary = services.sessions.end(session.id, {
      wrappedEarly: false,
      phaseMs: { warmup: 30_000, main: 0, make: 0, coda: 0 },
    });
    expect(summary.streak.todayQualified).toBe(true);
  });

  test("does not qualify today for a sub-2-minute keep-alive with neither drills nor fact reviews", () => {
    const { services } = h.server.deps;
    const session = services.sessions.start({
      kind: "keepalive",
      mapItemId: null,
      targetMinutes: 15,
    });
    h.clock.advance(20_000);

    const summary = services.sessions.end(session.id, {
      wrappedEarly: false,
      phaseMs: { warmup: 20_000, main: 0, make: 0, coda: 0 },
    });
    expect(summary.streak.todayQualified).toBe(false);
  });
});
