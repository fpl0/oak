import { describe, expect, test } from "bun:test";
import { NAV_ITEMS } from "../../lib/nav.ts";
import { NAV_GATES, navItemState } from "./nav-state.ts";

describe("NavRail states", () => {
  test("Transcribe says when the gym opens until tb.feature.transcribe", () => {
    expect(navItemState("transcribe", "Transcribe", new Set(), true)).toEqual({
      pending: true,
      label: "Transcribe: the Transcription Gym opens with U07 · Melody",
    });
    expect(navItemState("transcribe", "Transcribe", new Set(["tb.feature.transcribe"]), true)).toEqual({
      pending: false,
      label: "Transcribe",
    });
  });

  test("Album is ready for Studio sketches before the first course project", () => {
    expect(navItemState("album", "Album", new Set(["tb.feature.studio"]), true).pending).toBe(false);
    expect(navItemState("album", "Album", new Set(["tb.feature.album"]), true).pending).toBe(false);
  });

  test("a unit song may precede the first capstone, but only C0 earns the beat milestone", async () => {
    const { toolboxById } = await import("../../../../content/toolbox.ts");
    const { capstoneById } = await import("../../../../content/capstones.ts");
    const { milestones } = await import("../../../../content/milestones.ts");
    const intro = capstoneById.get("C0");
    const milestone = milestones.find((m) => m.id === "ms.01");
    expect(navItemState("album", "Album", new Set(), true).pending).toBe(false);
    expect(intro?.opensAfter.checkpoints).toEqual(["U01.CP"]);
    expect(milestone?.when.capstones).toEqual(["C0"]);
    expect(toolboxById.get("tb.feature.album")?.code).toMatch(/capstone/i);
    expect(intro?.objective).toContain("Side A");
    expect(intro?.sessionDefs[0]?.goal).toBe(intro?.objective ?? "");
    expect(milestone?.description).not.toContain("first album track");
  });

  test("nothing is marked before the unlock list loads", () => {
    expect(navItemState("transcribe", "Transcribe", new Set(), false).pending).toBe(false);
  });

  test("the other destinations are never marked", () => {
    for (const item of NAV_ITEMS)
      if (!NAV_GATES[item.id]) expect(navItemState(item.id, item.label, new Set(), true).pending).toBe(false);
  });

  test("the gates name real toolbox rows at the course points the contracts give", async () => {
    const { toolboxById } = await import("../../../../content/toolbox.ts");
    expect(toolboxById.get("tb.feature.transcribe")?.unlock.at).toBe("U07.L01");
    expect(toolboxById.get("tb.feature.album")?.unlock).toMatchObject({ at: "C0.S1", when: "start" });
  });
});
