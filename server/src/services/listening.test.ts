import { expect, test } from "bun:test";
import type { ListeningRecall, ListeningResult } from "@oak/api";
import { addDays } from "../lib/days.ts";
import { harness } from "../testing/harness.ts";

test("six first matches survive a second review cycle, including guided and by-ear reversals", async () => {
  const h = await harness();
  const path = "/api/listening/recall";
  const takes = async () => (await h.json("GET", "/api/listening/takes")).body;
  const post = async (
    take: number,
    result: ListeningResult["result"],
    supports: ListeningResult["supports"],
  ) =>
    (await h.json<ListeningRecall>("POST", path, { unit: "U01", setup: "starter", take, result, supports }))
      .body;
  try {
    // The second take is extra practice. The rest are on due days.
    // The sixth line needed help on day 33, resetting the interval.
    const date = (day: number) => addDays("2026-01-01", day - 1);
    for (const [take, day] of [8, 8, 9, 12, 19].entries()) {
      h.clock.set(`${date(day)}T12:00:00Z`);
      await post(take, "independent", []);
    }
    h.clock.set(`${date(33)}T12:00:00Z`);
    await post(5, "retry", ["tip"]);
    const last = await post(5, "guided", ["tip"]);
    expect(last).toMatchObject({ result: "guided", level: 0, nextDay: date(34) });
    const original = await takes();
    expect(original).toMatchObject({
      items: [
        ...Array.from({ length: 5 }, (_, take) => ({ take, result: "independent", supports: [] })),
        { take: 5, result: "guided", supports: ["tip"] },
      ],
    });
    let day = last.nextDay;
    for (const [take, gap] of [1, 3, 7, 14, 14, 14].entries()) {
      if (take === 5) expect(day).toBe(date(73));
      h.clock.set(`${day}T12:00:00Z`);
      const supports = take === 0 ? ["slow" as const] : [];
      const current = await post(take, "independent", supports);
      expect(current).toMatchObject({
        take,
        supports,
        result: "independent",
        level: Math.min(take + 1, 4),
        nextDay: addDays(day, gap),
      });
      if (take === 0) {
        expect(await post(take, "guided", ["example"])).toEqual(current);
      }
      day = current.nextDay;
    }
    expect(await takes()).toEqual(original);
    // An originally independent line can need a correction on its next
    // scheduled visit. Only the scheduled review changes.
    h.clock.set(`${day}T12:00:00Z`);
    await post(0, "retry", ["correction"]);
    const repaired = await post(0, "guided", ["slow"]);
    expect(repaired).toMatchObject({
      take: 0,
      result: "guided",
      supports: ["slow", "correction"],
      level: 0,
      nextDay: addDays(day, 1),
    });
    expect((await h.json("GET", path)).body).toEqual({ items: [repaired] });
    expect(await takes()).toEqual(original);
    const restored = await harness();
    try {
      restored.server.deps.services.backup.import(h.server.deps.services.backup.export(false).bytes);
      expect((await restored.json("GET", path)).body).toEqual({ items: [repaired] });
      expect((await restored.json("GET", "/api/listening/takes")).body).toEqual(original);
    } finally {
      await restored.close();
    }
  } finally {
    await h.close();
  }
});

test("an unfinished extra take keeps its earlier help when it becomes the next scheduled match", async () => {
  const h = await harness();
  const path = "/api/listening/recall";
  const submit = async (attempt: ListeningResult) =>
    (await h.json<ListeningRecall>("POST", path, attempt)).body;
  const clean: ListeningResult = {
    unit: "U02",
    take: 1,
    setup: "blank",
    supports: [],
    result: "independent",
  };
  try {
    h.clock.set("2026-11-11T12:00:00Z");
    const first = await submit({ ...clean, take: 0 });
    expect(first.level).toBe(1);
    expect(await submit({ ...clean, setup: "starter", supports: ["example"], result: "retry" })).toEqual(
      first,
    );
    h.clock.advanceDays(1);
    const resumed = await submit({ ...clean, supports: ["solo"] });
    expect(resumed).toMatchObject({
      take: 1,
      result: "guided",
      setup: "starter",
      supports: ["solo", "example"],
      level: 0,
      nextDay: "2026-11-13",
    });
    const takes = (await h.json("GET", "/api/listening/takes")).body;
    expect(takes).toMatchObject({
      items: [
        { take: 0, result: "independent" },
        {
          take: 1,
          result: "guided",
          setup: "starter",
          supports: ["solo", "example"],
          firstDay: "2026-11-11",
          matchedDay: "2026-11-12",
        },
      ],
    });
    h.clock.advanceDays(1);
    expect(await submit({ ...clean, take: 2 })).toMatchObject({ result: "independent", level: 1 });
    h.clock.advanceDays(1);
    expect(await submit(clean)).toMatchObject({ result: "independent", level: 2, supports: [] });
    expect((await h.json("GET", "/api/listening/takes")).body).toMatchObject({
      items: [
        { take: 0, result: "independent" },
        { take: 1, result: "guided", setup: "starter", supports: ["solo", "example"] },
        { take: 2, result: "independent" },
      ],
    });
  } finally {
    await h.close();
  }
});

test("guided repair, due-day recall and course restart keep a separate listening schedule", async () => {
  const h = await harness();
  const path = "/api/listening/recall";
  const record = async (result: ListeningResult["result"]) =>
    (await h.json<ListeningRecall>("POST", path, { unit: "J4", result })).body;
  try {
    h.clock.set("2026-11-11T12:00:00Z");
    const { repos } = h.server.deps;
    const ledger = repos.cando.current();
    const evidence = repos.mastery.allEvidence();
    expect(await record("retry")).toMatchObject({ level: 0, nextDay: "2026-11-12" });
    expect(await record("independent")).toMatchObject({ level: 0, result: "guided" });
    expect(repos.cando.current()).toEqual(ledger);
    expect(repos.mastery.allEvidence()).toEqual(evidence);
    h.clock.advanceDays(1);
    expect(await record("independent")).toMatchObject({ level: 1, nextDay: "2026-11-13" });
    h.clock.advanceDays(1);
    expect(await record("independent")).toMatchObject({ level: 2, nextDay: "2026-11-16" });
    h.clock.advanceDays(1);
    expect(await record("independent")).toMatchObject({ level: 2, nextDay: "2026-11-16" });
    h.clock.advanceDays(2);
    expect(await record("retry")).toMatchObject({ level: 0, nextDay: "2026-11-17" });
    expect((await h.req("POST", path, { unit: "U00", result: "independent" })).status).toBe(400);
    const old = (await h.json("GET", path)).body;
    expect(old).toMatchObject({ items: [{ unit: "J4", level: 0 }] });
    expect(repos.cando.current()).toEqual(ledger);
    expect(repos.mastery.allEvidence()).toEqual(evidence);
    h.server.deps.services.backup.restartCourse();
    expect((await h.json("GET", path)).body).toEqual({ items: [] });
  } finally {
    await h.close();
  }
});

test("filling gaps, writing from sound and repeating a revealed line give different evidence", async () => {
  const h = await harness();
  const path = "/api/listening/recall";
  const send = async (result: ListeningResult["result"], take?: number) =>
    (await h.json<ListeningRecall>("POST", path, { unit: "U01", result, take })).body;
  try {
    expect(await send("independent")).toMatchObject({ level: 1 });
    expect(await send("retry", 0)).toMatchObject({ level: 0, take: 0 });
    expect(await send("independent", 0)).toMatchObject({ level: 0, result: "guided" });
    h.clock.advanceDays(1);
    expect(await send("independent", 0)).toMatchObject({ level: 0, result: "guided" });
    expect(await send("independent")).toMatchObject({ level: 2 });
    h.clock.advanceDays(1);
    expect(await send("independent", 1)).toMatchObject({ level: 1, take: 1 });
    h.clock.advanceDays(1);
    expect(await send("independent", 2)).toMatchObject({ level: 2, take: 2 });
    expect((await h.json("GET", path)).body).toMatchObject({
      items: [
        { unit: "U01", level: 2 },
        { unit: "U01", level: 2, take: 2 },
      ],
    });
    expect((await h.req("POST", path, { unit: "U01", result: "independent", take: -1 })).status).toBe(400);
    h.server.deps.services.backup.restartCourse();
    expect((await h.json("GET", path)).body).toEqual({ items: [] });
  } finally {
    await h.close();
  }
});

test("chord, core and advanced meter studies keep independent dates through backup and restart", async () => {
  const h = await harness();
  const b = await harness();
  const path = "/api/listening/recall";
  try {
    const units = [
      "R2",
      "R2.L01",
      "R2.L02",
      "R2.L03",
      "U13",
      "U13.L04",
      "U07",
      "U07.L09",
      "U01.L08",
      "U13.L06",
      "R2.58",
      "R2.98",
      "R2.98i",
      "U05.L02",
      "U12.L02",
      "U16.L03",
    ];
    for (const unit of units) {
      for (const take of [undefined, 2]) {
        const row = await h.json<ListeningRecall>("POST", path, {
          unit,
          take,
          supports: take === undefined ? undefined : unit === "R2.L02" ? [] : ["bar", "solo", "cue", "keys"],
          result: unit === "R2.L01" ? "retry" : "independent",
        });
        expect(row.body).toMatchObject({ unit, level: unit === "R2.L01" ? 0 : 1 });
      }
    }
    for (const unit of ["R2.L04", "R2/L01", "R1.L01", "U13.L05"])
      expect((await h.req("POST", path, { unit, result: "independent" })).status).toBe(400);
    const old = (await h.json<{ items: ListeningRecall[] }>("GET", path)).body;
    expect(old.items).toHaveLength(units.length * 2);
    expect(old.items.find((row) => row.unit === "U07.L09" && row.take === 2)?.supports).toEqual([
      "solo",
      "bar",
      "keys",
      "cue",
    ]);
    const backup = await h.req("GET", "/api/backup/export?audio=0");
    expect(backup.status).toBe(200);
    const restored = await b.destructive(
      "POST",
      "/api/backup/import",
      "backup.import",
      "*",
      new Uint8Array(await backup.arrayBuffer()),
    );
    expect(restored.status).toBe(200);
    expect((await b.json("GET", path)).body).toEqual(old);
    const records = "/api/listening/takes";
    const original = (await h.json<{ items: unknown[] }>("GET", records)).body;
    expect(original.items).toHaveLength(units.length);
    expect((await b.json("GET", records)).body).toEqual(original);
    b.server.deps.services.backup.restartCourse();
    expect((await b.json("GET", records)).body).toEqual({ items: [] });
    expect((await b.json("GET", path)).body).toEqual({ items: [] });
    expect((await h.json("GET", path)).body).toEqual(old);
  } finally {
    await b.close();
    await h.close();
  }
});

test("a written take remembers how it was heard without charging for listening aids", async () => {
  const h = await harness();
  const path = "/api/listening/recall";
  const send = async (
    take: number,
    supports?: ListeningResult["supports"],
    result: ListeningResult["result"] = "independent",
  ) => {
    const row = await h.json<ListeningRecall>("POST", path, { unit: "J4", result, take, supports });
    expect(row.status).toBe(200);
    return row.body;
  };
  try {
    h.clock.set("2026-11-11T12:00:00Z");
    expect(await send(1, ["bar", "slow", "solo"])).toMatchObject({
      result: "independent",
      level: 1,
      supports: ["solo", "slow", "bar"],
    });
    expect(await send(1, ["example"], "retry")).toMatchObject({
      level: 1,
      supports: ["solo", "slow", "bar"],
    });
    h.clock.advanceDays(1);
    expect(await send(2, [])).toMatchObject({ level: 2, supports: [], nextDay: "2026-11-15" });
    h.clock.advanceDays(3);
    expect(await send(0, ["correction"], "retry")).toMatchObject({ level: 0, supports: ["correction"] });
    expect(await send(1, ["example"], "retry")).toMatchObject({ take: 0, supports: ["correction"] });
    expect(await send(0, ["tip"], "retry")).toMatchObject({
      result: "retry",
      supports: ["tip", "correction"],
    });
    const final = await send(0, ["slow"]);
    expect(final).toMatchObject({ result: "guided", level: 0, supports: ["slow", "tip", "correction"] });
    expect((await h.json("GET", path)).body).toEqual({ items: [final] });
    h.clock.advanceDays(1);
    expect(await send(1, ["rhythm"])).toMatchObject({
      result: "independent",
      level: 1,
      supports: ["rhythm"],
    });
    h.clock.advanceDays(1);
    expect(await send(0, ["correction", "rhythm", "jump"])).toMatchObject({
      result: "guided",
      level: 0,
      supports: ["correction", "rhythm", "jump"],
    });
    h.clock.advanceDays(1);
    expect(await send(1, ["example"])).toMatchObject({ result: "guided", level: 0 });
    h.clock.advanceDays(1);
    await send(2, ["tip"], "retry");
    expect(await send(0, ["bar"])).toMatchObject({ take: 2, result: "retry", supports: ["tip"] });
    h.clock.advanceDays(1);
    await send(1, undefined, "retry");
    expect(await send(1, [])).not.toHaveProperty("supports");
    expect(await h.json("GET", path)).not.toHaveProperty("body.items.0.supports");
    for (const body of [
      { supports: [] },
      { take: 0, supports: ["beat"] },
      { take: 0, supports: ["solo", "solo"] },
      { take: 2, supports: 3 },
      { take: 2, supports: null },
    ])
      expect((await h.req("POST", path, { unit: "J4", result: "independent", ...body })).status).toBe(400);
  } finally {
    await h.close();
  }
});

test("blank work, starters and older reviews stay distinct after a hint or stale retry", async () => {
  const h = await harness();
  const path = "/api/listening/recall";
  const send = async (setup: ListeningResult["setup"], result: "retry" | "independent", take = 1) => {
    const response = await h.json<ListeningRecall>("POST", path, {
      unit: "U10",
      take,
      supports: [],
      setup,
      result,
    });
    expect(response.status).toBe(200);
    return response.body;
  };
  try {
    expect(await send("blank", "retry")).toMatchObject({ setup: "blank" });
    await send("starter", "retry");
    expect(await send("blank", "independent")).toMatchObject({ setup: "starter", result: "guided" });
    h.clock.advanceDays(1);
    const answer = await send("blank", "independent", 2);
    expect(answer).toMatchObject({ setup: "blank", result: "independent" });
    expect((await h.json("GET", path)).body).toEqual({ items: [answer] });
    expect((await h.json("POST", path, { unit: "U01", result: "independent", setup: "blank" })).status).toBe(
      400,
    );
  } finally {
    await h.close();
  }
});

test("a blank sound design take keeps the first correction and a later piano comparison", async () => {
  const h = await harness();
  const path = "/api/listening/recall";
  try {
    const take = { unit: "A1", take: 1, setup: "blank" };
    await h.json("POST", path, { ...take, result: "retry", supports: ["solo", "slow", "bar", "keys"] });
    const result = await h.json<ListeningRecall>("POST", path, {
      ...take,
      result: "guided",
      supports: ["correction", "jump"],
    });
    expect(result.body).toMatchObject({
      ...take,
      result: "guided",
      supports: ["solo", "slow", "bar", "correction", "keys", "jump"],
    });
    expect((await h.json("GET", path)).body).toEqual({ items: [result.body] });
  } finally {
    await h.close();
  }
});

test("a fresh take can show unaided transfer on a retry day without changing the schedule or previous match", async () => {
  const h = await harness();
  try {
    const path = "/api/listening/recall";
    const takes = async () => (await h.json("GET", "/api/listening/takes")).body;
    const post = async (attempt: ListeningResult) =>
      (await h.json<ListeningRecall>("POST", path, attempt)).body;
    h.clock.set("2026-11-11T12:00:00Z");
    const fresh: ListeningResult = {
      unit: "A1",
      setup: "blank",
      take: 5,
      result: "independent",
      supports: [],
    };
    const due = await post({ ...fresh, setup: "starter", take: 3, result: "retry", supports: ["tip"] });
    expect(due.nextDay).toBe("2026-11-12");
    expect(await post(fresh)).toEqual(due);
    await post({ ...fresh, result: "retry", supports: ["example"] });
    await post({ ...fresh, take: 4, supports: ["example"] });
    await post({ ...fresh, take: 3, supports: ["bar"] });
    const dates = { firstDay: "2026-11-11", matchedDay: "2026-11-11" };
    const matches = {
      items: [
        { ...fresh, ...dates, setup: "starter", take: 3, supports: ["tip", "bar"], result: "guided" },
        { ...fresh, ...dates, take: 4, supports: ["example"], result: "guided" },
        { ...fresh, ...dates },
      ],
    };
    expect(await takes()).toEqual(matches);
    h.clock.advanceDays(1);
    expect(await post({ ...fresh, supports: ["keys"] })).toMatchObject({ level: 1 });
    expect(await takes()).toEqual(matches);
    await post({ unit: "J4", take: 3, result: "retry" });
    h.clock.advanceDays(1);
    await post({ ...fresh, unit: "J4", take: 3 });
    expect(await takes()).toEqual({
      items: [
        ...matches.items,
        {
          unit: "J4",
          take: 3,
          firstDay: "2026-11-12",
          matchedDay: "2026-11-13",
          result: "guided",
        },
      ],
    });
  } finally {
    await h.close();
  }
});

test("migrated unfinished retries and next-day retries keep earlier help consistent across recall and takes", async () => {
  const { writeZip } = await import("../lib/zip.ts");
  const h = await harness();
  const path = "/api/listening/recall";
  const post = async (attempt: ListeningResult) =>
    (await h.json<ListeningRecall>("POST", path, attempt)).body;
  try {
    // Import a v28 backup carrying an unfinished write retry (U01 take 2, starter + tip).
    const v28 = {
      format: "oak-backup",
      formatVersion: 1,
      schemaVersion: 28,
      contentVersion: null,
      exportedAt: "2026-11-11T00:00:00.000Z",
      tables: {
        listening_recall: [
          {
            unit: "U01",
            task: "write",
            take: 2,
            last_day: "2026-11-10",
            next_day: "2026-11-11",
            last_result: "retry",
            level: 0,
            supports_mask: 4, // "tip"
            start_mode: "starter",
          },
        ],
      },
    };
    const imp = await h.destructive(
      "POST",
      "/api/backup/import",
      "backup.import",
      "*",
      writeZip([{ name: "backup.json", data: new TextEncoder().encode(JSON.stringify(v28)) }]),
    );
    expect(imp.status).toBe(200);
    // Migration 0029 backfilled the unfinished retry into listening_takes.
    expect((await h.json("GET", "/api/listening/takes")).body).toEqual({
      items: [
        {
          unit: "U01",
          take: 2,
          firstDay: "2026-11-10",
          matchedDay: null,
          result: "retry",
          supports: ["tip"],
          setup: "starter",
        },
      ],
    });
    // Completing the take on the next day merges earlier supports and setup in both tables.
    h.clock.set("2026-11-11T12:00:00Z");
    const done = await post({
      unit: "U01",
      take: 2,
      setup: "blank",
      supports: ["slow"],
      result: "independent",
    });
    expect(done).toMatchObject({
      unit: "U01",
      take: 2,
      result: "guided",
      setup: "starter",
      supports: ["slow", "tip"],
      level: 0,
      lastDay: "2026-11-11",
      nextDay: "2026-11-12",
    });
    expect((await h.json("GET", "/api/listening/takes")).body).toEqual({
      items: [
        {
          unit: "U01",
          take: 2,
          firstDay: "2026-11-10",
          matchedDay: "2026-11-11",
          result: "guided",
          supports: ["slow", "tip"],
          setup: "starter",
        },
      ],
    });

    // Second-cycle next-day retry on an already-matched take keeps earlier help in listening_recall
    // while leaving the original first match in listening_takes untouched.
    h.clock.advanceDays(1); // 2026-11-12
    await post({
      unit: "U01",
      take: 2,
      setup: "starter",
      supports: ["correction"],
      result: "retry",
    });
    h.clock.advanceDays(1); // 2026-11-13
    const nextDayFix = await post({
      unit: "U01",
      take: 2,
      setup: "blank",
      supports: ["bar"],
      result: "independent",
    });
    expect(nextDayFix).toMatchObject({
      unit: "U01",
      take: 2,
      result: "guided",
      setup: "starter",
      supports: ["bar", "correction"],
      level: 0,
      lastDay: "2026-11-13",
      nextDay: "2026-11-14",
    });
    // First match in listening_takes did not change.
    expect((await h.json("GET", "/api/listening/takes")).body).toEqual({
      items: [
        {
          unit: "U01",
          take: 2,
          firstDay: "2026-11-10",
          matchedDay: "2026-11-11",
          result: "guided",
          supports: ["slow", "tip"],
          setup: "starter",
        },
      ],
    });
  } finally {
    await h.close();
  }
});
