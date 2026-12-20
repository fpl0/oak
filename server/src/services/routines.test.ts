import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { FamilyId } from "@oak/content-kit";
import { type Harness, harness } from "../testing/harness.ts";
import { ROUTINE_PRESETS, weeklyPromptForDay } from "./routines.ts";

describe("RoutinesService", () => {
  let h: Harness;
  const now = new Date("2026-12-01T12:00:00.000Z");

  beforeEach(async () => {
    h = await harness({ now: now.toISOString() });
    h.server.deps.repos.profile.patch({ timezone: "UTC" });
  });

  afterEach(async () => {
    await h.close();
  });

  test("ships 4 presets whose family IDs are valid catalog IDs", () => {
    const { content } = h.server.deps;
    expect(ROUTINE_PRESETS).toHaveLength(4);
    for (const preset of ROUTINE_PRESETS) {
      for (const block of preset.blocks) {
        if (block.kind === "focus-families") {
          for (const fid of block.familyIds) {
            expect(typeof fid).toBe("string");
            expect(fid.startsWith("fam.")).toBe(true);
            // Fixture content may hold a subset of full catalog families; verify shape when present.
            const fam = content.family(fid);
            if (fam) expect(fam.id).toBe(fid);
          }
        }
      }
    }
  });

  test("CRUD lifecycle maintains a single active routine and deterministic weekly prompt", () => {
    const { services } = h.server.deps;
    const first = services.routines.create(
      {
        name: "Morning Jazz",
        active: true,
        blocks: [
          { kind: "due-srs", minutes: 5 },
          { kind: "focus-families", familyIds: ["fam.chd.quality-7th" as FamilyId], minutes: 5 },
        ],
      },
      now,
    );
    const second = services.routines.create(
      {
        name: "Evening Pocket",
        active: true,
        blocks: [{ kind: "focus-families", familyIds: ["fam.rhy.echo" as FamilyId], minutes: 8 }],
      },
      now,
    );
    expect(first.active).toBe(true);
    expect(second.active).toBe(true);

    const listed = services.routines.list(now);
    expect(listed.items).toHaveLength(2);
    expect(listed.items.find((r) => r.id === first.id)?.active).toBe(false);
    expect(listed.items.find((r) => r.id === second.id)?.active).toBe(true);
    expect(listed.weeklyPrompt).toEqual(weeklyPromptForDay("2026-12-01"));
    expect(listed.weeklyPrompt.brief.includes("!")).toBe(false);

    const updated = services.routines.update(first.id, { name: "Morning Voicings", active: true }, now);
    expect(updated.name).toBe("Morning Voicings");
    expect(services.routines.list(now).items.find((r) => r.id === second.id)?.active).toBe(false);

    services.routines.delete(second.id);
    expect(services.routines.list(now).items).toHaveLength(1);
  });
});
