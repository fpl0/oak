import { describe, expect, test } from "bun:test";
import type { CourseProgress } from "@oak/api";
import { milestoneById, milestones } from "../../../content/milestones.ts";
import {
  albumStripSlotsAB,
  coreSessionCounts,
  ledger,
  ledgerCounts,
  milestoneEvidence,
  milestonesReached,
  milestoneTimeline,
} from "./progress-model.ts";

const rows = milestones.map((m) => ({
  id: m.id,
  title: m.title,
  description: m.description,
  reachedAt: null as string | null,
}));

describe("milestones (ux §5.5, defined in content)", () => {
  test("nothing reached: the first one is next, the rest are later", () => {
    const t = milestoneTimeline(rows);
    expect(t.reached).toEqual([]);
    expect(t.next?.id).toBe("ms.01");
    expect(t.next?.title).toBe("You can make a beat.");
    expect(t.ahead).toHaveLength(milestones.length - 1);
  });

  test("C0 and C1 released: both reached in date order; the next is the first one still open", () => {
    const r = rows.map((m) =>
      m.id === "ms.02"
        ? { ...m, reachedAt: "2026-11-09T10:00:00.000Z" }
        : m.id === "ms.01"
          ? { ...m, reachedAt: "2026-10-30T10:00:00.000Z" }
          : m,
    );
    const t = milestoneTimeline(r);
    expect(t.reached.map((m) => m.id)).toEqual(["ms.01", "ms.02"]);
    // U07.CP (ms.04) precedes C2 (ms.03) in true course progression order.
    expect(t.next?.id).toBe("ms.04");
  });

  test("the Coda banner: only milestones reached since the session started", () => {
    const r = rows.map((m) =>
      m.id === "ms.02"
        ? { ...m, reachedAt: "2026-11-11T09:20:00.000Z" }
        : m.id === "ms.01"
          ? { ...m, reachedAt: "2026-10-30T10:00:00.000Z" }
          : m,
    );
    expect(milestonesReached(r, "2026-11-11T09:00:00.000Z").map((m) => m.id)).toEqual(["ms.02"]);
    expect(milestonesReached(r, "2026-11-12T09:00:00.000Z")).toEqual([]);
  });
});

describe("ledger counts are honest", () => {
  test("shown = any evidence (fading included); solid = solid or strong now", () => {
    const at = (d: number) => `2026-11-0${d}T10:00:00.000Z`;
    const entry = (candoId: string, status: "emerging" | "solid" | "strong" | "fading", d: number) => ({
      candoId: candoId as never,
      status,
      evidenceKind: "lesson" as const,
      evidenceId: "U01.L01",
      at: at(d),
    });
    const l = ledger([
      entry("a", "emerging", 1),
      entry("a", "solid", 3),
      entry("b", "fading", 2),
      entry("c", "strong", 2),
    ]);
    expect(l.get("a")?.latest.status).toBe("solid");
    expect(l.get("a")?.firstAt).toBe(at(1));
    const report = ledger([{ ...entry("a", "solid", 3), firstAt: at(1) }]);
    expect(report.get("a")?.firstAt).toBe(at(1));
    expect(report.get("a")?.latest.at).toBe(at(3));
    expect(ledgerCounts([{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }], l)).toEqual({
      total: 4,
      shown: 3,
      solid: 2,
    });
  });
});

describe("Wave 7: the album strip goes on with Side B once Side A is complete", () => {
  const ids = ["C0", "C1", "C2", "X1", "C3", "C4", "C5", "X2", "C6", "C7", "CF-T", "CF-A"];
  const b = ["JC1", "JC2", "JC3", "JC4", "RC1", "RC2", "AC1", "AC2"];
  const caps = [...ids, ...b].map((id) => ({ id }));
  const order = [...ids.map((id) => `${id}.S1`)];
  test("Side A unfinished, or Side B not begun: Side A as before; then released Side B in release order, then the next", () => {
    expect(albumStripSlotsAB(caps, order, new Set(["C0"]), new Map(), b, 3).map((c) => c.id)).toEqual([
      "C0",
      "C1",
      "C2",
    ]);
    const released = new Set([...ids, "RC1", "JC1"]);
    const at = new Map([
      ["RC1", "2027-01-02T00:00:00Z"],
      ["JC1", "2027-02-01T00:00:00Z"],
    ]);
    expect(albumStripSlotsAB(caps, order, released, at, b, 3).map((c) => c.id)).toEqual([
      "RC1",
      "JC1",
      "JC2",
    ]);
    // Side A complete, nothing on Side B yet: the record's last tracks, never three empty optional slots.
    expect(albumStripSlotsAB(caps, order, new Set(ids), new Map(), b, 3).map((c) => c.id)).toEqual([
      "C7",
      "CF-T",
      "CF-A",
    ]);
  });
});

describe("coreSessionCounts and milestoneEvidence", () => {
  const emptyCourse = (patch: Partial<CourseProgress> = {}): CourseProgress => ({
    lessons: [],
    checkpoints: [],
    capstones: [],
    gym: [],
    next: null,
    mapDone: 0,
    mapTotal: 0,
    ...patch,
  });

  test("coreSessionCounts counts only defaultOrder core items and excludes track/side lessons", () => {
    const order = ["U01.L01", "U01.CP", "C0.S1", "C3.S1", "C3.S2"];
    const c = emptyCourse({
      lessons: [
        { lessonId: "U01.L01", status: "completed" } as never,
        { lessonId: "A1.L01", status: "completed" } as never,
      ],
      checkpoints: [{ cpId: "U01.CP", status: "passed" } as never],
      capstones: [
        { capstoneId: "C0", status: "released", sessionsDone: 1, sessionsTotal: 1 } as never,
        { capstoneId: "C3", status: "released", sessionsDone: 1, sessionsTotal: 2 } as never,
      ],
      mapDone: 6,
      mapTotal: 270,
    });
    expect(coreSessionCounts(order, c)).toEqual({ done: 5, total: 5 });
  });

  test("milestoneEvidence respects c.ladder.after and never marks met from a pre-after pass", () => {
    const ms08 = milestoneById.get("ms.08")?.when ?? {};
    const titleOf = (id: string) => (id === "J1.L01" ? "Swing Feel & the Ride" : id);
    // Before J1.L01 is completed: an earlier L6 pass (e.g. X2) must NOT mark ms.08's ladder condition as met.
    const beforeAfter = milestoneEvidence(ms08, {
      course: emptyCourse(),
      gradedPasses: { "6": 1 },
      reached: false,
      titleOf,
    });
    expect(beforeAfter[0]).toMatchObject({
      met: false,
      detail: "starts after J1.L01 Swing Feel & the Ride",
    });

    // J1.L01 completed, but server says unreached (the only L6 pass happened before J1.L01): still not met.
    const preAfterPassOnly = milestoneEvidence(ms08, {
      course: emptyCourse({ lessons: [{ lessonId: "J1.L01", status: "completed" } as never] }),
      gradedPasses: { "6": 1 },
      reached: false,
      titleOf,
    });
    expect(preAfterPassOnly[0]?.met).toBe(false);
    expect(preAfterPassOnly[0]?.detail).toContain("after J1.L01 Swing Feel & the Ride");

    // J1.L01 completed and server says reached: met!
    const reached = milestoneEvidence(ms08, {
      course: emptyCourse({ lessons: [{ lessonId: "J1.L01", status: "completed" } as never] }),
      gradedPasses: { "6": 2 },
      reached: true,
      titleOf,
    });
    expect(reached[0]?.met).toBe(true);
  });

  test("milestoneEvidence evaluates c.canDos against canDoShown", () => {
    const when = { canDos: ["cd.hear.pulse", "cd.write.beat"] };
    const items = milestoneEvidence(when, {
      course: emptyCourse(),
      gradedPasses: null,
      canDoShown: new Set(["cd.hear.pulse"]),
      titleOf: (id) => id,
    });
    expect(items).toEqual([
      { id: "cd.hear.pulse", kind: "cando", label: "cd.hear.pulse", met: true, detail: "shown" },
      { id: "cd.write.beat", kind: "cando", label: "cd.write.beat", met: false, detail: "ahead" },
    ]);
  });
});
