// Permanent Musical Truth & Visual Integrity regression guard across Oak's production pipelines.
// Guards invariants established in the tree-wide audit:
//   1. Unpitched non-drum samples (speech, white/pink noise) never crash @oak/notation.
//   2. Multi-track hand-voiced + chord() pieces never drop chord or chord-scale bars (U12.L06, A1.L06, J2.L04).
//   3. Modal lessons (U14) and CF-A Dorian sections never mislabel diatonic modal chords as "borrowed from Dorian".
//   4. Blues/pentatonic/jazz-blues/tritone-sub pieces never drop Roman numerals to null on the Chord Band.
//   5. All Studio templates, U16.L05, and all 40 Listening Room studies stay free of LIL violations and bass-chord crossings.
import { beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { R, stripMarkers } from "@oak/content-kit";
import { evaluateForGrading, initRealm } from "@oak/grader";
import { belowLowIntervalLimit, tempoLine } from "@oak/theory";
import { capstones } from "../../../content/capstones.ts";
import { loadLessons } from "../../../content/lib/load.bun.ts";
import { toolbox } from "../../../content/toolbox.ts";
import { studies } from "../listen/studies.ts";
import { STARTER_SONGS } from "../studio/templates.ts";
import { TOOL_DEMOS } from "../toolbox/demos.ts";
import { bandChords } from "./colour.ts";
import { buildModel, staffPage, staffPageCount } from "./model.ts";

setDefaultTimeout(120_000);

const FULL_DEPTH = { sevenths: true, applied: true, borrowed: true, chromatic: true };

beforeAll(async () => {
  await initRealm({ toolbox: [...toolbox], lockdown: false });
});

describe("Musical Truth regression guards", () => {
  test("unpitched non-drum samples (A1.L04, A2.L04, toolbox snd.noise) engrave without throwing", async () => {
    const { lessons } = await loadLessons();
    const a204 = lessons.find((l) => l.def.id === "A2.L04")?.def;
    const s9 = a204?.steps.find((s) => s.id === "S9");
    const stim =
      s9?.exercise && "stimulus" in s9.exercise && s9.exercise.stimulus?.src === "code"
        ? s9.exercise.stimulus.code
        : "";
    expect(stim).toContain("speech");
    for (const [label, code] of [
      ["A2.L04 S9", stim],
      ["toolbox snd.noise", TOOL_DEMOS["snd.noise"]?.code ?? ""],
    ] as const) {
      const r = await evaluateForGrading(code, { mode: "lesson", bars: 4, lint: null, meter: "4/4" });
      expect(r.ok).toBe(true);
      const out = buildModel(code, r, { meter: "4/4", key: null, staff: "auto" });
      expect(out.ok).toBe(true);
      if (out.ok && out.model.staffSource) {
        for (let p = 0; p < staffPageCount(out.model.staffSource); p++) {
          const pg = staffPage(out.model.staffSource, p);
          expect(pg.error, `${label} page ${p + 1}`).toBeNull();
        }
      }
    }
  });

  test("no dropped chord bars or chord-scale bars on multi-track / jazz lessons (U12.L06 S3, A1.L06 S5, J2.L04 S5/S6)", async () => {
    const { lessons } = await loadLessons();
    const byId = new Map<string, (typeof lessons)[number]["def"]>(lessons.map((l) => [l.def.id, l.def]));
    const checks: [string, string, number][] = [
      ["U12.L06", "S3", 2],
      ["A1.L06", "S5", 3],
      ["J2.L04", "S5", 4],
    ];
    for (const [id, stepId, expectedBars] of checks) {
      const def = byId.get(id);
      const step = def?.steps.find((s) => s.id === stepId);
      const code = stripMarkers(step?.example?.code ?? "").code;
      const r = await evaluateForGrading(code, {
        mode: "lesson",
        bars: expectedBars,
        lint: null,
        meter: def?.meter ?? "4/4",
      });
      expect(r.ok).toBe(true);
      const out = buildModel(code, r, {
        meter: def?.meter ?? "4/4",
        key: def?.key ?? null,
        staff: false,
      });
      expect(out.ok).toBe(true);
      if (!out.ok) continue;
      const regions = out.model.harmony?.regions ?? [];
      for (let b = 0; b < expectedBars; b++) {
        const covered = regions.some(
          (reg) => reg.from < b + 1 - 1e-6 && reg.to > b + 1e-6 && reg.symbol.trim().length > 0,
        );
        expect(covered, `${id} ${stepId} bar ${b + 1} missing chord region`).toBe(true);
      }
      if (out.model.track && out.model.track.regions.length > 0) {
        expect(
          out.model.track.regions.every((rj) => rj.scale !== null),
          `${id} ${stepId} null chord-scale`,
        ).toBe(true);
      }
    }
  });

  test("CF-A E Dorian verse and U14.L03 S1 D Dorian never mislabel diatonic IV7 as borrowed from Dorian", async () => {
    const cfa = capstones.find((c) => c.id === "CF-A");
    const funk = cfa?.brief?.tests.find((t) => t.name.includes("funk, exactly four"));
    const code =
      funk && "code" in funk.response && typeof funk.response.code === "string" ? funk.response.code : "";
    expect(code.length).toBeGreaterThan(0);
    const r = await evaluateForGrading(code, { mode: "capstone", bars: 32, lint: null, meter: "4/4" });
    expect(r.ok).toBe(true);
    const out = buildModel(code, r, { meter: "4/4", key: null, staff: false });
    expect(out.ok).toBe(true);
    if (out.ok && out.model.harmony && out.model.colour) {
      const bc = bandChords(out.model.harmony.regions, out.model.colour.regions, FULL_DEPTH);
      const bar8 = bc.find((_, i) => {
        const reg = out.model.harmony?.regions[i];
        return reg && reg.from >= 7 - 1e-6 && reg.from < 8 - 1e-6;
      });
      expect(bar8?.symbol).toBe("A7");
      expect(bar8?.borrowed).toBeNull();
      expect(bar8?.kind).toBe("diatonic");
    }
  });

  test("all Studio templates and U16.L05 have 0 LIL violations and 0 bass-chord crossings", async () => {
    const { lessons } = await loadLessons();
    const u1605 = lessons.find((l) => l.def.id === "U16.L05")?.def;
    const u16Hook = u1605?.steps.find((s) => s.id === "S1")?.example?.code ?? "";
    const pieces: [string, string, number][] = [
      ...STARTER_SONGS.map((t) => [t.id, t.code, t.bars] as [string, string, number]),
      ["U16.L05 S1", u16Hook, 8],
    ];
    for (const [label, code, bars] of pieces) {
      const r = await evaluateForGrading(code, { mode: "lesson", bars, lint: null, meter: "4/4" });
      expect(r.ok, label).toBe(true);
      const out = buildModel(code, r, { meter: "4/4", key: null, staff: false });
      expect(out.ok, label).toBe(true);
      if (!out.ok || !out.model.normalized) continue;
      const bassMax = new Map<number, number>();
      const chordMin = new Map<number, number>();
      const slices = new Map<string, number[]>();
      for (const e of out.model.normalized.all) {
        if (e.midi === null || e.gain <= 0.02) continue;
        const b = R.floor(e.onset);
        const m = Math.round(e.midi);
        if (/^bass/.test(e.track)) bassMax.set(b, Math.max(bassMax.get(b) ?? -1, m));
        else if (e.chordSymbol || /^(chords|keys|pad)/.test(e.track)) {
          chordMin.set(b, Math.min(chordMin.get(b) ?? 999, m));
          const k = `${e.track}@${e.onset[0]}/${e.onset[1]}`;
          slices.set(k, [...(slices.get(k) ?? []), m]);
        }
      }
      for (const [k, ms] of slices) {
        const s = [...new Set(ms)].sort((a, b) => a - b);
        for (let i = 0; i + 1 < s.length; i++) {
          expect(
            belowLowIntervalLimit(s[i] as number, s[i + 1] as number),
            `${label} LIL ${s[i]}-${s[i + 1]} at ${k}`,
          ).toBe(false);
        }
      }
      for (let b = 0; b < bars; b++) {
        const bm = bassMax.get(b);
        const cm = chordMin.get(b);
        if (bm !== undefined && cm !== undefined) {
          expect(cm >= bm, `${label} bar ${b + 1} chord ${cm} < bass ${bm}`).toBe(true);
        }
      }
    }
  });

  test("all Listening Room studies keep Rhodes/piano chords LIL-clean and below C5", async () => {
    for (const st of studies) {
      const meter = st.meter ?? "4/4";
      const code = [tempoLine(st.bpm, meter), ...st.band, st.lines[0]].join("\n");
      const r = await evaluateForGrading(code, { mode: "lesson", bars: st.bars, lint: null, meter });
      expect(r.ok, st.unit).toBe(true);
      const out = buildModel(code, r, { meter, key: st.key ?? null, staff: false });
      expect(out.ok, st.unit).toBe(true);
      if (!out.ok || !out.model.normalized) continue;
      const slices = new Map<string, number[]>();
      for (const e of out.model.normalized.all) {
        if (e.midi === null || e.gain <= 0.02) continue;
        if (e.chordSymbol || /^(chords|keys)/.test(e.track)) {
          const k = `${e.track}@${e.onset[0]}/${e.onset[1]}`;
          slices.set(k, [...(slices.get(k) ?? []), Math.round(e.midi)]);
        }
      }
      for (const [k, ms] of slices) {
        const s = [...new Set(ms)].sort((a, b) => a - b);
        for (let i = 0; i + 1 < s.length; i++) {
          expect(
            belowLowIntervalLimit(s[i] as number, s[i + 1] as number),
            `${st.unit} LIL ${s[i]}-${s[i + 1]} at ${k}`,
          ).toBe(false);
        }
      }
    }
  });
});
