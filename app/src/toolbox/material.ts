import type { SketchCreate } from "@oak/api";
import type { LintContext, ToolEntry } from "@oak/content-kit";
import { bpmToCps, tempoOfCode } from "@oak/theory";
import { DEMO_BARS } from "../session/ceremony-model.ts";
import { starterSong, templateSketchBody, templateTitle } from "../studio/templates.ts";
import { type ToolDemo, toolDemo } from "./demos.ts";
import { shownToolLabel } from "./label.ts";
import { demoBars, demoKey, demoMeter, toolSketchBody } from "./model.ts";

/** App destinations stay useful even if the learner has no sketches. A link to
 * preferences never enables the tutor, audio recording or external requests. */
export function featureDestination(id: string) {
  switch (id) {
    case "tb.feature.studio":
      return { label: "Start a sketch", link: { to: "/studio", search: { new: true } } } as const;
    case "tb.feature.tutor":
      return { label: "Tutor settings", link: { to: "/settings/tutor" } } as const;
    case "tb.feature.tuner":
      return {
        label: "Match a pitch",
        link: { to: "/practice/$familyId", params: { familyId: "fam.pit.match" } },
      } as const;
    case "tb.feature.album":
      return { label: "Open Album", link: { to: "/album" } } as const;
    case "tb.feature.transcribe":
    case "tb.feature.transcribe.chords":
    case "tb.feature.transcribe.bass":
    case "tb.feature.transcribe.full":
      return { label: "Open Transcribe", link: { to: "/transcribe" } } as const;
    default:
      return null;
  }
}

// The first controls can be tried before the learner knows note names.
function firstExample(id: string): ToolDemo | null {
  const code = 'setcpm(96/4)\n\ndrums: s("bd hh sd hh")';
  switch (id) {
    case "tb.feature.transport":
      return {
        code,
        hint: "Press Play. Change the last hh to bd, run it again and listen for two low thumps in a row.",
      };
    case "tb.feature.roll":
      return {
        code,
        panels: {},
        hint: "Watch the line cross four hits. Change the last hh to ~. Where does the gap appear?",
      };
    case "tb.feature.staff":
      return {
        code,
        panels: {},
        hint: "Compare the roll with the staff. Replace the first hh with ~ and find the rest on beat two.",
      };
    case "tb.feature.band":
      return {
        code: 'setcpm(96/4)\n\nperc: s("cp ~ ~ cp")',
        hint: "Add a clap to a two-chord loop. Mute the bass, listen for a bar and bring it back.",
      };
    default:
      return null;
  }
}

/** The Toolbox, the Coda and Studio all start from the same music. */
export function toolMaterial(tool: ToolEntry) {
  const song = starterSong(tool.id);
  const demo: ToolDemo | null = song
    ? { code: song.code, bars: song.bars, hint: song.hint, meter: song.meter }
    : (toolDemo(tool.id) ?? firstExample(tool.id));
  const code = demo?.code ?? tool.catalog.demo;
  const meter = demo?.meter ?? demoMeter(code);
  const band = tool.id === "tb.feature.band";
  const key =
    song?.key ??
    demo?.key ??
    (band ? { tonic: "C", mode: "major" as const } : (demoKey(code) as SketchCreate["key"]));
  const bars = demo?.bars ?? demoBars(code);
  return { song, demo, code, meter, key, bars, band };
}

/** Fit a complete change in the two-bar unlock. The page and Studio keep
 * the full phrase. Show exactly the short code that is being played. */
function opening(id: string, demo: string) {
  switch (id) {
    case "tb.lastOf":
      return demo.replace(".lastOf(4,", ".lastOf(2,");
    case "tb.signal":
      return demo.replace(".slow(4)", ".slow(2)");
    case "tb.swing.patterned":
      return demo.replace("<0 .1 .2 .33>", "<0 .33>");
    case "tb.arrange":
      return demo.replaceAll("[2, drums", "[1, drums");
    case "tb.lens.form":
      return [
        "setcpm(100/4)",
        "",
        'const chordsVerse = chord("C").voicing().s("piano")',
        'const chordsChorus = chord("F").voicing().struct("x*4").s("piano")',
        "chords: arrange([1, chordsVerse], [1, chordsChorus])",
      ].join("\n");
    default:
      return demo;
  }
}

/** The short unlock illustration follows the catalog when its picture is tied
 * to particular notes. A learning kit plays the opening of the full song. */
export function unlockExample(tool: ToolEntry) {
  const material = toolMaterial(tool);
  const demo = tool.catalog.demo.trim() ? tool.catalog.demo : material.code;
  const code = opening(tool.id, demo);
  // A tempo divisor of 2 alone cannot distinguish compound 6/8 from simple 2/4.
  const meter = material.demo?.meter ?? demoMeter(code);
  const cps = bpmToCps(tempoOfCode(code, meter) ?? 90, meter);
  return { code, meter, cps, hint: material.demo?.hint, song: material.song };
}

const VAMP = { bandId: "band.two-chord-vamp", flavour: "flavour.pop" } as const;
const HOME = { tonic: "C", mode: "major" } as const;
async function exampleBand() {
  const [{ bands }, { bandSetupFor }] = await Promise.all([
    import("../../../content/bands/index.ts"),
    import("../studio/model.ts"),
  ]);
  const band = bandSetupFor({ ...VAMP, mutes: [] }, bands, HOME);
  if (!band) throw new Error("The Band couldn’t load. Try playing it again.");
  return band;
}

/** A fixed reference is always the authored music. Edits go only to the Workbench and Studio.
 * The mute demonstration keeps the muted line visible in the editor. Its hidden player
 * receives just the audible part so it can use the same strict content check as every other clip. */
export function toolClip(tool: ToolEntry, kind: "unlock" | "reference") {
  const full = kind === "reference";
  const source = full ? toolMaterial(tool) : unlockExample(tool);
  const { meter } = source;
  const code = tool.id === "tb.label.mute" ? source.code.replace(/^_hats:.*$/m, "") : source.code;
  const lint: LintContext = {
    profile: "content",
    unlocked: new Set(),
    allowPreview: true,
    meter,
    key:
      tool.id === "tb.feature.band"
        ? HOME
        : "key" in source
          ? (source.key as LintContext["key"])
          : (source.song?.key ?? (demoKey(code) as LintContext["key"])),
  };
  return {
    id: tool.id,
    name: full ? "Toolbox example" : shownToolLabel(tool).text,
    code,
    meter,
    lint,
    bpm: tempoOfCode(code, meter) ?? 90,
    bars: "bars" in source ? source.bars : DEMO_BARS,
    ...(tool.id === "tb.feature.band" ? { backing: exampleBand } : {}),
  };
}

export function startFromTool(
  tool: ToolEntry,
  existing: readonly { title: string }[],
  sessionId: string | null,
  edited?: string,
): { body: SketchCreate; bars: number } {
  const source = toolMaterial(tool);
  const { song, meter } = source;
  const code = edited ?? source.code;
  const bars = Math.max(source.bars, demoBars(code));
  if (!code.trim()) throw new Error("Write a pattern before opening the sketch.");
  if (song) {
    const body = templateSketchBody({ ...song, code }, templateTitle(song.name, existing), sessionId);
    return { body: { ...body, bpm: tempoOfCode(code, meter) ?? song.bpm }, bars };
  }
  const body: SketchCreate = toolSketchBody({ code: shownToolLabel(tool).text }, code, meter);
  body.title = templateTitle(body.title, existing);
  body.bpm = tempoOfCode(code, meter);
  body.sessionId = sessionId;
  if (source.demo?.key && !body.key) body.key = source.demo.key;
  if (source.band) {
    body.key = source.key;
    body.band = { ...VAMP, mutes: [] };
  }
  return { body, bars };
}
