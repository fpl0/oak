import { describe, expect, test } from "bun:test";
import { SketchCreateSchema } from "@oak/api";
import { lintOak } from "@oak/grader";
import { evalHeadless, midisOf } from "@oak/grader/testing";
import { toolbox } from "../../../content/toolbox.ts";
import { ceremonyTimeline } from "../session/ceremony-model.ts";
import { featureDestination, startFromTool, toolClip, toolMaterial, unlockExample } from "./material.ts";
import { hasPattern, memoryPrompt, memoryStart } from "./practice.ts";

function row(id: string) {
  const found = toolbox.find((t) => t.id === id);
  if (!found) throw new Error(id);
  return found;
}

describe("carrying unlocks into Studio", () => {
  test("a kit retains the eight-bar span and a learner's edited tempo", () => {
    const tool = row("tb.template.four-chord-pop");
    const example = unlockExample(tool);
    const opened = startFromTool(
      tool,
      [{ title: "Four-chord pop" }],
      null,
      example.code.replace("100/4", "93/4"),
    );
    expect(opened).toMatchObject({
      bars: 8,
      body: {
        title: "Four-chord pop 2",
        key: { tonic: "G", mode: "major" },
        bpm: 93,
        meter: "4/4",
        sessionId: null,
      },
    });
    expect(example.code).toContain('chord("<G D Em C>")');
    expect(example.cps).toBeCloseTo(100 / 240);
  });
  test("the Band accompanies a distinct percussion part", () => {
    const { body, bars } = startFromTool(row("tb.feature.band"), [], null);
    expect(body.band).toEqual({ bandId: "band.two-chord-vamp", flavour: "flavour.pop", mutes: [] });
    expect(body.code).toContain("perc: ");
    expect(bars).toBe(2);
  });
  test("two bars count the written beats in each meter", () => {
    expect(ceremonyTimeline("setcpm(60/2)", "6/8").demoMs).toBeCloseTo(4000);
    expect(ceremonyTimeline("setcpm(90/3)", "3/4").demoMs).toBeCloseTo(4000);
  });
  test("every catalog row has a real destination or valid, nonempty material", () => {
    for (const t of toolbox) {
      const destination = featureDestination(t.id);
      if (destination) {
        expect(t.kind).toBe("feature");
        continue;
      }
      const { body, bars } = startFromTool(t, [], null);
      expect(body.code.trim().length, t.id).toBeGreaterThan(0);
      expect(body.code).toBe(toolMaterial(t).code);
      expect(bars).toBeGreaterThan(0);
      expect(SketchCreateSchema.safeParse(body).success, t.id).toBe(true);
    }
    expect(featureDestination("tb.feature.tutor")?.link.to).toBe("/settings/tutor");
  });
});

describe("writing from memory", () => {
  test("every code, sound, scale and chord gets a private blank attempt without answer text", () => {
    for (const t of toolbox) {
      const exercise = ["tool", "sound", "scale", "chord"].includes(t.kind);
      expect(!!memoryPrompt(t), t.id).toBe(exercise);
      if (!exercise) continue;
      const source = toolMaterial(t);
      const start = memoryStart(t, source.code);
      expect(hasPattern(source.code), t.id).toBe(true);
      expect(hasPattern(start), t.id).toBe(false);
      if (t.id === "tb.setcpm" || t.id.startsWith("tb.meter.")) expect(start).toBe("");
      else expect(start, t.id).toBe(`${source.code.split("\n")[0]}\n\n`);
    }
    expect(hasPattern("setcpm(101/4)\n\n// trying a melody")).toBe(false);
    expect(hasPattern('setcpm(101/4)\n\n// trying a melody\nmel: note("f4")')).toBe(true);
    expect(featureDestination("tb.feature.transcribe")?.link.to).toBe("/transcribe");
  });

  test("each task names its own musical goal, with a shared comparison for drum kits", () => {
    const prompts = new Set<string>();
    for (const t of toolbox) {
      const task = memoryPrompt(t);
      if (!task || (t.kind === "sound" && t.catalog.signature.includes("bank("))) continue;
      expect(prompts.has(task), t.id).toBe(false);
      prompts.add(task);
    }
    expect(memoryPrompt(row("scale.dorian"))).toContain("natural 6");
    expect(memoryPrompt(row("tb.mini.euclid"))).toContain("3, 3, 2");
    expect(memoryPrompt(row("tb.compressor"))).toContain("accent");
  });

  test("a written key travels to Studio even from a tool with its own example key", () => {
    const entry = row("snd.horns");
    expect(startFromTool(entry, [], null).body.key).toEqual({ tonic: "C", mode: "major" });
    const code = "mel: n('0 2 4').scale('eb4:minor').s('horns')";
    expect(startFromTool(entry, [], null, code).body.key).toEqual({ tonic: "Eb", mode: "minor" });
  });

  test("a longer edited pattern keeps its notes, tempo and span on the way to Studio", () => {
    const code = 'setcpm(100/4)\n\ndrums: s("<bd sd hh sd>")';
    const out = startFromTool(row("tb.s"), [], null, code);
    expect(out).toMatchObject({ bars: 4, body: { bpm: 100, code, meter: "4/4" } });
    expect(toolClip(row("tb.s"), "reference").code).not.toBe(code);
  });

  test("arrays, constant factors and cancelling speed changes reach Studio with a complete phrase", async () => {
    for (const [pattern, duration, sounds] of [
      ['drums: stack([s("<bd sd hh cp>")])', 4, ["bd", "sd", "hh", "cp"]],
      ['const factor = 2\ndrums: s("<bd sd hh>").slow(factor)', 6, ["bd", "sd", "hh"]],
      ['drums: s("<bd sd hh>").slow(2).fast(2)', 3, ["bd", "sd", "hh"]],
    ] as const) {
      const { body, bars } = startFromTool(row("tb.s"), [], null, `setcpm(96/4)\n\n${pattern}`);
      expect(bars, pattern).toBe(duration);
      const { events } = await evalHeadless(body.code, bars * 2);
      expect(
        events.map((e) => e.s),
        pattern,
      ).toEqual([...sounds, ...sounds]);
    }
  });

  test("a slowed drum pattern keeps its late entrance and its final rest on the way to Studio", async () => {
    const code = 'setcpm(96/4)\n\ndrums: s("<bd sd hh>").slow(2)';
    const { body, bars } = startFromTool(row("tb.s"), [], null, code);
    expect(bars).toBe(6);
    const { events } = await evalHeadless(body.code, bars * 2);
    expect(events.map((e) => [e.begin, e.s])).toEqual([
      ["0", "bd"],
      ["2", "sd"],
      ["4", "hh"],
      ["6", "bd"],
      ["8", "sd"],
      ["10", "hh"],
    ]);
  });
});

describe("the actual audio shared by the Toolbox, Coda and lesson unlocks", () => {
  test("the Band preview uses the same accompaniment as the new sketch without putting it into the editor", async () => {
    const tool = row("tb.feature.band");
    const { body } = startFromTool(tool, [], null);
    for (const kind of ["unlock", "reference"] as const) {
      const clip = toolClip(tool, kind);
      expect(clip.code).toEqual(body.code);
      const band = await clip.backing?.();
      expect(band?.band).toBe(body.band?.bandId);
      expect(band?.flavour).toBe(body.band?.flavour);
      const { events } = await evalHeadless(`${clip.code}\n${band?.code}`, clip.bars);
      expect(events.filter((e) => e.s === "ebass").map((e) => e.midi)).toEqual([36, 41]);
      expect(events.filter((e) => e.s === "cp")).toHaveLength(4);
      expect(events.some((e) => e.s === "piano")).toBe(true);
    }
  });

  test("the verse gives way to the chorus within both the two-bar unlock and the four-bar original", async () => {
    for (const id of ["tb.arrange", "tb.lens.form"]) {
      const t = row(id);
      const brief = toolClip(t, "unlock");
      const full = toolClip(t, "reference");
      expect(full.bars).toBe(4);
      expect(startFromTool(t, [], null).bars).toBe(full.bars);
      expect(brief.bars).toBe(2);
      for (const clip of [brief, full]) {
        const { events } = await evalHeadless(clip.code, clip.bars);
        const second = events.filter(
          (e) => Number(e.begin.split("/")[0]) / Number(e.begin.split("/")[1] ?? 1) >= clip.bars / 2,
        );
        expect(second.length).toBeGreaterThan(events.length / 2);
      }
    }
  });

  test("the short swing and volume examples demonstrate the change within the preview", async () => {
    const hats = async (id: string) =>
      (await evalHeadless(toolClip(row(id), "unlock").code, 2)).events.filter((e) => e.s === "hh");
    const swing = await hats("tb.swing.patterned");
    expect(swing[1]?.begin).toBe("1/8");
    expect(swing[9]?.begin).toBe("933/800");
    const volumes = (await hats("tb.signal")).map((e) => Number(e.value.gain));
    expect(Math.max(...volumes)).toBeGreaterThan(0.85);
    expect(Math.min(...volumes)).toBeLessThan(0.35);
  });

  test("all authored clips pass the player's strict lint even with no unlocks", () => {
    for (const t of toolbox) {
      for (const kind of ["reference", "unlock"] as const) {
        const clip = toolClip(t, kind);
        if (!clip.code.trim()) continue;
        expect(clip.lint.profile).toBe("content");
        const result = lintOak(clip.code, clip.lint, toolbox);
        expect(
          result.diagnostics.filter((d) => d.severity === "error"),
          t.id,
        ).toEqual([]);
        // The muted line stays in the editor and is deliberately absent from the audio.
        if (memoryPrompt(t) && t.id !== "tb.label.mute") expect(result.used, t.id).toContain(t.id);
      }
    }
  });

  test("the fourth bar answers in a full phrase, the second in a short unlock", async () => {
    const original = [60, 64, 67, 64];
    const reply = [64, 67, 64, 60];
    for (const id of ["tb.firstOf", "tb.lastOf"]) {
      const tool = row(id);
      const { code, bars } = toolClip(tool, "reference");
      expect(bars).toBe(4);
      expect(startFromTool(tool, [], null).bars).toBe(bars);
      const first = id === "tb.firstOf";
      const head = first ? reply : original;
      const tail = first ? original : reply;
      expect(await midisOf(code, bars)).toEqual([...head, ...original, ...original, ...tail]);
      const clip = toolClip(tool, "unlock");
      expect(clip.bars).toBe(2);
      expect(await midisOf(clip.code, clip.bars)).toEqual([...head, ...tail]);
    }
  });

  test("unlocks preserve odd and compound accents, and code-muted hats stay silent", async () => {
    for (const [id, meter, bpm, n] of [
      ["tb.meter.compound", "6/8", 60, 6],
      ["tb.meter.odd", "7/8", 240, 7],
    ] as const) {
      const clip = toolClip(row(id), "unlock");
      expect(clip).toMatchObject({ meter, bpm, lint: { meter } });
      const { events } = await evalHeadless(clip.code, clip.bars);
      expect(events.filter((e) => e.s === "hh")).toHaveLength(n * 2);
    }
    const mute = row("tb.label.mute");
    expect(toolMaterial(mute).code).toContain("_hats:");
    expect((await evalHeadless(toolClip(mute, "unlock").code, 2)).events.map((e) => e.s)).toEqual([
      "bd",
      "bd",
      "bd",
      "bd",
    ]);
  });

  test("explicit demo keys and bar spans flow through toolMaterial, toolClip and startFromTool", () => {
    const horns = row("snd.horns");
    expect(toolMaterial(horns)).toMatchObject({ key: { tonic: "C", mode: "major" }, bars: 8 });
    expect(toolClip(horns, "reference")).toMatchObject({
      bars: 8,
      lint: { key: { tonic: "C", mode: "major" } },
    });
    expect(startFromTool(horns, [], null)).toMatchObject({
      bars: 8,
      body: { key: { tonic: "C", mode: "major" } },
    });
    expect(toolMaterial(row("scale.locrian")).key).toEqual({ tonic: "A", mode: "minor" });
    expect(toolMaterial(row("scale.bebop")).key).toEqual({ tonic: "C", mode: "major" });
    expect(toolMaterial(row("scale.altered")).key).toEqual({ tonic: "C", mode: "major" });
    expect(toolMaterial(row("tb.dict.lefthand")).key).toEqual({ tonic: "C", mode: "major" });
    expect(toolMaterial(row("snd.jazzkit")).key).toEqual({ tonic: "C", mode: "major" });
    expect(toolMaterial(row("snd.choir")).key).toEqual({ tonic: "D", mode: "major" });
  });
});
