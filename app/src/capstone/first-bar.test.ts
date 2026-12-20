import { beforeAll, expect, test } from "bun:test";
import type { SongDef } from "@oak/api";
import { evaluateForGrading, lintOak, normalize } from "@oak/grader";
import { tempoOfCode } from "@oak/theory";
import { capstones } from "../../../content/capstones.ts";
import { toolbox } from "../../../content/toolbox.ts";
import { firstBar, firstPart, ownStart, pulse, workedStart } from "./first-bar.ts";
import { firstSessionCues, nextFirstBar } from "./first-bar-coaching.ts";
import { analysePiece, ensureRealm, gradePiece, unlockedFor } from "./test-support.ts";
import { melodyTouched, songsOf, usesSongDraft } from "./tracks.ts";

beforeAll(ensureRealm);
for (const def of capstones) {
  if (def.kind !== "compose") {
    test(`${def.id} keeps its graded transcription and givens`, () => {
      expect(workedStart(def)).toBeNull();
      expect(ownStart(def, "setcpm(100/4)")).toBeNull();
    });
    continue;
  }
  for (const id of usesSongDraft(def) ? songsOf(def) : [null])
    test(`${def.id} first bar ${id ?? ""} · pulse, givens and writing one note in the real Strudel host`, async () => {
      if (id === "song.body-and-soul") {
        // This tune has no authored answer key. Neither start mode may invent a melody.
        expect(workedStart(def)).toBeNull();
        return;
      }
      const song: SongDef | null = id
        ? (await import(`../../../content/repertoire/${id.slice(5)}/song.ts`)).default
        : null;
      const source = workedStart(def, song);
      if (!source) throw Error(def.id);
      const bare = ownStart(def, source);
      if (!bare) throw Error(source);
      expect(tempoOfCode(bare, def.meter)).toBe(tempoOfCode(source, def.meter));
      if (song) expect(melodyTouched(bare, song)).toBe(false);
      else if (def.id === "JC3") {
        expect(bare).toContain("const changesA");
        expect(bare).toContain("const changesB");
        expect(bare).not.toContain("bass:");
      } else expect(bare.trim()).toMatch(/^setcpm\([\d.]+\/4\)$/);
      const clip = pulse(bare, def.meter);
      for (const score of [clip.code, source]) {
        const preview = lintOak(
          score,
          { profile: "content", unlocked: new Set(), allowPreview: true, meter: def.meter, key: null },
          toolbox,
        );
        expect(preview.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
        expect(preview.ok).toBe(true);
      }
      const beat = await evaluateForGrading(clip.code, {
        mode: "lesson",
        bars: clip.bars,
        meter: def.meter,
        lint: null,
      });
      if (!beat.ok) throw Error(beat.error.message);
      const heard = normalize(beat, { meter: def.meter }).all;
      expect(heard).toHaveLength(16);
      for (const [i, x] of heard.entries()) {
        expect(x.onset[0] / x.onset[1]).toBe(i / 4);
        expect(x.gain).toBeCloseTo(i % 4 === 0 ? 0.78 : 0.29);
      }
      const line = firstPart(bare, def.id);
      const cue = firstBar(def.id);
      if (!line || !cue) throw Error(def.id);
      expect(line.text.slice(line.from, line.to)).toBe("~");
      const example = {
        kick: "bd",
        notes: "d4",
        bass: "e2",
        changes: "F7",
        voicing: "d3",
        drum: "rim",
        snare: "sd",
        chords: "C",
      }[cue.part];
      const code = line.text.slice(0, line.from) + example + line.text.slice(line.to);
      const ev = await evaluateForGrading(code, {
        mode: "capstone",
        bars: 4,
        meter: def.meter,
        lint: {
          profile: "graded",
          // AC1 offers Sweet Georgia Brown only once U15.L05 has opened chromatic degrees.
          unlocked:
            id === "song.sweet-georgia-brown"
              ? new Set([...unlockedFor(def.id), ...unlockedFor("C7")])
              : unlockedFor(def.id),
          allowPreview: false,
          meter: def.meter,
          key: def.key ?? null,
        },
      });
      if (!ev.ok) throw Error(`${code}\n${ev.error.message}`);
      expect(ev.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
      const notes = normalize(ev, { meter: def.meter }).all;
      expect(notes.some((e) => e.track !== "mel" || !song)).toBe(true);
      if (song) expect(melodyTouched(code, song)).toBe(false);
    });
}

test("the first-bar pulse follows the same clock as RC1, including expressions and an absent tempo line", async () => {
  const part = 'kick: s("bd ~ bd ~")';
  const fallback = await analysePiece("RC1", part);
  expect(fallback.n.bpm).toBe(103);
  expect(fallback.analysis.bpm).toBe(103);
  const grade = await gradePiece("RC1", part);
  expect(grade.eval?.bpm).toBe(103);
  expect(grade.rubric?.find((x) => x.ruleId === "tempo")?.ok).toBe(true);
  expect(pulse(part, "4/4", 103).bpm).toBe(103);
  const written = `setcpm((50+6)/2)\n${part}`;
  const manual = await analysePiece("RC1", written);
  expect(pulse(written, "4/4", 103, manual.n.bpm).bpm).toBeCloseTo(112);
  const compound = pulse(part, "6/8", 72);
  const beat = await evaluateForGrading(compound.code, { mode: "lesson", bars: 4, meter: "6/8", lint: null });
  if (!beat.ok) throw new Error(beat.error.message);
  expect(beat.cps).toBeCloseTo(0.6);
  expect(normalize(beat, { meter: "6/8" }).all).toHaveLength(8);
});

test("every first session cue follows a real open rule and retires when it is met", () => {
  for (const def of capstones) {
    if (def.kind !== "compose") continue;
    const cues = firstSessionCues[def.id];
    if (!cues || !def.brief) throw Error(def.id);
    const focus =
      def.sessionDefs[0]?.focusRules ?? def.brief.rubric.filter((r) => r.required).map((r) => r.id);
    expect(Object.keys(cues).sort()).toEqual([...focus].sort());
    for (const [rule, cue] of Object.entries(cues)) {
      expect(def.brief.rubric.some((r) => r.id === rule)).toBe(true);
      expect(nextFirstBar(def.id, [{ id: rule, state: "open", later: false }], "listen")).toBe(cue);
      expect(nextFirstBar(def.id, [{ id: rule, state: "unchecked", later: false }], "listen")).toBe("listen");
      expect(nextFirstBar(def.id, [{ id: rule, state: "open", later: true }], "listen")).not.toBe(cue);
      expect(nextFirstBar(def.id, [{ id: rule, state: "met", later: false }], "listen")).not.toBe(cue);
    }
  }
});

test("C0 hears a backbeat and hats and suggests extending the phrase", () => {
  expect(
    nextFirstBar(
      "C0",
      [
        { id: "meter", state: "open", later: false },
        { id: "snare-backbeat", state: "met", later: false },
        { id: "hats-grid", state: "met", later: false },
        { id: "fill", state: "open", later: false },
      ],
      "try a snare",
    ),
  ).toContain("four `[ ]` groups");
});
