import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { lintOak } from "@oak/grader";
import { evalHeadless } from "@oak/grader/testing";
import { families } from "../../../content/families.ts";
import { toolbox } from "../../../content/toolbox.ts";
import { OAK_ALIASES } from "../../../scripts/sounds/pack.config.ts";
import { ROUTINE_PRESETS, WEEKLY_PROMPTS, weeklyPromptForDay } from "./routines.ts";

function validSoundNames(): Set<string> {
  const names = new Set<string>([
    ...Object.keys(OAK_ALIASES),
    "bd",
    "sd",
    "hh",
    "oh",
    "cp",
    "rim",
    "cr",
    "rd",
    "lt",
    "mt",
    "ht",
    "cb",
    "sine",
    "triangle",
    "sawtooth",
    "square",
    "piano",
  ]);
  for (const t of toolbox) {
    if (t.kind === "sound") {
      const m = t.id.match(/^snd\.(?:drum\.)?(.+)$/);
      if (m?.[1]) names.add(m[1]);
    }
  }
  const manifestPath = new URL("../../../sounds/pack/v5/manifest.json", import.meta.url);
  if (existsSync(manifestPath)) {
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
      aliases?: Record<string, unknown>;
      sampleAliases?: Record<string, unknown>;
      soundfonts?: Record<string, unknown>;
      kitGains?: Record<string, unknown>;
    };
    for (const k of [
      ...Object.keys(manifest.aliases ?? {}),
      ...Object.keys(manifest.sampleAliases ?? {}),
      ...Object.keys(manifest.soundfonts ?? {}),
      ...Object.keys(manifest.kitGains ?? {}),
    ]) {
      names.add(k);
    }
  }
  return names;
}

describe("ROUTINE_PRESETS and WEEKLY_PROMPTS", () => {
  test("every focus-families id in ROUTINE_PRESETS exists in the catalog", () => {
    const known = new Set(families.map((f) => f.id));
    for (const preset of ROUTINE_PRESETS) {
      for (const block of preset.blocks) {
        if (block.kind === "focus-families") {
          for (const fid of block.familyIds) {
            expect(known.has(fid)).toBe(true);
          }
        }
      }
    }
  });

  test("every weekly prompt passes lintOak, evaluates in Strudel, and uses valid sounds", async () => {
    const unlocked = new Set(toolbox.map((t) => t.id));
    const sounds = validSoundNames();

    for (const wp of WEEKLY_PROMPTS) {
      const lint = lintOak(
        wp.starterCode,
        { profile: "studio", unlocked, allowPreview: false, key: wp.key, meter: wp.meter },
        toolbox,
      );
      expect({ id: wp.id, ok: lint.ok, diagnostics: lint.diagnostics }).toEqual({
        id: wp.id,
        ok: true,
        diagnostics: [],
      });

      const res = await evalHeadless(wp.starterCode, 4);
      expect(res.events.length).toBeGreaterThan(0);

      for (const ev of res.events) {
        if (ev.s) {
          expect(sounds.has(ev.s)).toBe(true);
        }
      }
    }
  });

  test("weeklyPromptForDay is deterministic within a week and rotates week-to-week", () => {
    const mon = weeklyPromptForDay("2026-11-30");
    const wed = weeklyPromptForDay("2026-12-02");
    const sun = weeklyPromptForDay("2026-12-06");
    const nextMon = weeklyPromptForDay("2026-12-07");

    expect(mon).toEqual(wed);
    expect(mon).toEqual(sun);
    expect(nextMon.weekStart).not.toBe(mon.weekStart);
    expect(nextMon.id).not.toBe(mon.id);
  });
});
