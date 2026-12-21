// Wave 7 teaching review of the jazz track (review:teaching-jazz): regression pins for the musical claims the review
// found false or misleading and fixed. Each test re-derives the fact by running it (headless Strudel, the theory of
// the chord) and checks that the learner-facing text now says what the music does. Grading fixes (a straight
// Charleston, a push that stops short, the minor homes of J2.L02 and J.CP1, a chord swapped inside the bar) are
// pinned as tests of the lessons themselves and run in content:check.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { CheckpointDef, Exercise, LessonDef, RubricRule } from "@oak/content-kit";
import { evalHeadless } from "@oak/grader/testing";
import { belowLowIntervalLimit } from "@oak/theory";
import { capstoneById, JC3_TEMPLATE, JC4_TEMPLATE } from "../../capstones.ts";
import auraLee from "../../repertoire/aura-lee/song.ts";
import { AC1_PIECES, AC1_SLB } from "../capstones/AC1/pieces.ts";
import { JC1_PIECES } from "../capstones/JC1/pieces.ts";
import { JC2_PIECES } from "../capstones/JC2/pieces.ts";
import { JC4_PIECES } from "../capstones/JC4/pieces.ts";
import J1L03 from "./L03/lesson.ts";

const ADV = join(import.meta.dir, "..");
const mdx = (path: string) => readFileSync(join(ADV, path), "utf8");
const lesson = async (path: string): Promise<LessonDef> =>
  (await import(join(ADV, path))).default as LessonDef;
const step = (l: LessonDef, id: string) => {
  const s = l.steps.find((x) => x.id === id);
  if (!s) throw new Error(`${l.id} has no ${id}`);
  return s;
};
const exOf = (l: LessonDef, id: string) => step(l, id).exercise as Exercise & Record<string, unknown>;
const hintTexts = (ex: { hints?: unknown }): string[] =>
  ((ex.hints ?? []) as unknown[]).flatMap((h) =>
    typeof h === "object" && h && "text" in h ? [String(h.text)] : [],
  );
/** Every string the learner can read in a lesson's typed file (prompts, captions, hints, feedback, labels). */
const learnerText = (l: LessonDef): string => {
  const out: string[] = [];
  const walk = (v: unknown, key = ""): void => {
    if (typeof v === "string") {
      if (["prompt", "caption", "text", "label", "title"].includes(key) || key.includes(".")) out.push(v);
    } else if (Array.isArray(v)) for (const x of v) walk(x, key);
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  walk(l.steps);
  return out.join("\n");
};
const pcs = (midis: number[]) => [...new Set(midis.map((m) => ((m % 12) + 12) % 12))].sort((a, b) => a - b);
/** Pitch classes sounding per cycle of a one-track pattern. */
async function chordsPerBar(code: string, bars: number): Promise<number[][]> {
  const r = await evalHeadless(code, bars);
  return Array.from({ length: bars }, (_, i) =>
    pcs(r.events.filter((e) => Math.floor(e.onset) === i && e.midi !== null).map((e) => e.midi as number)),
  );
}

describe("J1.L03: the trio in F is not every line a 4th higher", () => {
  test("its bass moves down a 5th, and the text no longer says the lines all went up", async () => {
    const items = (exOf(J1L03, "S1").items as { code: string; caption: string }[]) ?? [];
    const firstBass = async (code: string) =>
      (await evalHeadless(code, 1)).events.find((e) => e.track === "bass" && e.midi !== null)?.midi as number;
    const inC = await firstBass(items[0]?.code as string);
    const inF = await firstBass(items[1]?.code as string);
    expect(inF - inC).toBe(-7);
    expect(items[1]?.caption).not.toMatch(/4th higher/);
    expect(mdx("J1/L03/lesson.mdx")).not.toMatch(/every line moved up/);
  });
});

describe("J2.L03: Fm9 in `ireal-ext` gives its root to the bass", () => {
  test("bar 2 adds G and drops F from the Rhodes; the prose says so", async () => {
    const [fm7, fm9] = await chordsPerBar('m: chord("<Fm7 Fm9>").dict("ireal-ext").voicing()', 2);
    expect(fm7).toContain(5);
    expect(fm9).not.toContain(5);
    expect(fm9?.filter((p) => !fm7?.includes(p))).toEqual([7]);
    expect(mdx("J2/L03/lesson.mdx")).toMatch(/leaves the root to the bass/);
  });
});

describe("J3.L01: the 9th of Fmaj7 is a step above the root, not above E", () => {
  test("G is two half steps above F and three above E; the hint names the root", async () => {
    const l = await lesson("J3/L01/lesson.ts");
    const hints = hintTexts(exOf(l, "S3")).join(" ");
    expect(7 - 5).toBe(2);
    expect(7 - 4).toBe(3);
    expect(hints).not.toMatch(/a step above E\b/);
    expect(hints).toMatch(/a step above the root F/);
  });
});

describe("J3.L03: a Charleston and a push that swing, and a push that rings", () => {
  test("both modify steps read the off-beat hits' swing; the push also reads how long its chord lasts", async () => {
    const l = await lesson("J3/L03/lesson.ts");
    const rulesOf = (id: string) =>
      (
        (exOf(l, id).matcher as { of?: { m: string; rules?: RubricRule[]; durations?: boolean }[] }).of ?? []
      ).flatMap((m) => (m.m === "rubric" ? (m.rules ?? []) : []));
    for (const id of ["S3", "S5"])
      expect(rulesOf(id).map((r) => (r.rule === "custom" ? r.fn : r.rule))).toContain("swung-offbeats");
    const s5 = (exOf(l, "S5").matcher as { of: { m: string; durations?: boolean }[] }).of;
    expect(s5.find((m) => m.m === "pcset")?.durations).toBe(true);
  });
  test("a straight Charleston really is straight: its off-beat hit sits halfway through beat 2", async () => {
    const at = async (code: string) =>
      (await evalHeadless(code, 1)).events.map((e) => e.onset).filter((o) => o > 0 && o < 1);
    expect(await at('c: note("c4").struct("x ~ ~ x ~ ~ ~ ~").swingBy(1/3, 4)')).toEqual([5 / 12]);
    expect(await at('c: note("c4").swingBy(1/3, 4).struct("x ~ ~ x ~ ~ ~ ~")')).toEqual([3 / 8]);
  });
});

describe("J4.L02: the chart's bar 11", () => {
  test("the modify prompt names bar 11, which the charted solution may change", async () => {
    const l = await lesson("J4/L02/lesson.ts");
    const ex = exOf(l, "S4");
    expect(String(ex.prompt)).toMatch(/bar 11/);
    expect((ex.reference as { solutions: string[] }).solutions.some((s) => s.includes("[F7 D7]"))).toBe(true);
  });
});

describe("J5.L04: D7 is not Aura Lee's own chord", () => {
  test("the answer key has ii in bar 2, and the lesson calls D7 U16's, not the verse's own", async () => {
    const bar2 = auraLee.answerKey.chords?.find((c) => c.bar === 2)?.symbol;
    expect(bar2).toBe("Dm");
    const l = await lesson("J5/L04/lesson.ts");
    expect(`${learnerText(l)}\n${mdx("J5/L04/lesson.mdx")}`).not.toMatch(/own chords/);
  });
});

describe("J5.L05: the leap pinned as a fail is a 4th", () => {
  test("G4 to C5 is five half steps, over the rule's limit of four, and the test says a 4th", async () => {
    const l = await lesson("J5/L05/lesson.ts");
    const ex = exOf(l, "S4");
    const rule = (ex.rubric as RubricRule[]).find((r) => r.id === "guide-tones-through");
    if (rule?.rule !== "custom" || rule.fn !== "solo-on-chart") throw Error("missing guide-tone rule");
    expect(rule.params?.maxMoveSemis).toBe(4);
    expect(72 - 67).toBeGreaterThan(Number(rule.params?.maxMoveSemis));
    const names = (ex.tests as { name: string }[]).map((t) => t.name);
    expect(names.some((n) => /a 4th up into bar 3/.test(n))).toBe(true);
    expect(names.some((n) => /a 5th into bar 3/.test(n))).toBe(false);
  });
});

describe("J5.L01–L03: the brief's bass move is told when the bass stays", () => {
  test("each Make suggests the bass on the new roots", async () => {
    for (const path of ["J5/L01/lesson.ts", "J5/L02/lesson.ts", "J5/L03/lesson.ts"]) {
      const l = await lesson(path);
      const make = l.steps.find((s) => s.kind === "make")?.exercise as { rubric: RubricRule[] };
      const r = make.rubric.find((x) => x.id === "bass-follows");
      expect(r).toMatchObject({ rule: "bass-line", required: false, roots: { on: "change", minRatio: 1 } });
    }
  });
});

describe("J.CP2: the bridge is asked for in the numerals J4.L03 taught", () => {
  test("the prompt's numerals are J4.L03 S3's answer", async () => {
    const j4l03 = await lesson("J4/L03/lesson.ts");
    const rn = (exOf(j4l03, "S3").correct as { rn: string[] }).rn;
    const cp = (await import(join(ADV, "J5/CP/checkpoint.ts"))).default as CheckpointDef;
    const item = cp.authored.find((x) => x.id === "rhythm-changes-from-numerals") as { prompt: string };
    expect(item.prompt).toContain(rn.join(" "));
  });
});

describe("JC1: the 7th-to-3rd step holds inside a ii–V–I, not across every change", () => {
  /** Third and seventh above a root, by quality. */
  const GUIDES: Record<string, [number, number]> = {
    m7: [3, 10],
    m7b5: [3, 10],
    "7": [4, 10],
    "^7": [4, 11],
  };
  const step = (a: string, b: string) => {
    const seventh = (GUIDES[a] as [number, number])[1] % 12;
    const third = (5 + (GUIDES[b] as [number, number])[0]) % 12; // the next root a 5th below = a 4th above
    return Math.min((third - seventh + 12) % 12, (seventh - third + 12) % 12);
  };
  test("ii to V, V to I and the minor ii–V–i step 1 or 2; Cmaj7 into Fm7, roots a 5th apart too, steps 3", () => {
    for (const [a, b] of [
      ["m7", "7"],
      ["m7b5", "7"],
      ["7", "^7"],
      ["7", "m7"],
    ] as const)
      expect([1, 2]).toContain(step(a, b));
    expect(step("^7", "m7")).toBe(3);
    const jc1 = capstoneById.get("JC1") as { hints?: unknown; brief?: { hints?: unknown } };
    const hints = [...hintTexts(jc1), ...hintTexts(jc1.brief ?? {})].join(" ");
    expect(hints).toMatch(/inside each ii–V–I/);
    expect(hints).not.toMatch(/wherever the roots fall a 5th/);
  });
});

describe("J4.L02: the ii of B♭ is a whole step above it", () => {
  test("C is two half steps above B♭ and F seven; the hint says so", async () => {
    const l = await lesson("J4/L02/lesson.ts");
    const hints = hintTexts(exOf(l, "S2")).join(" ");
    expect((0 - 10 + 12) % 12).toBe(2);
    expect((5 - 10 + 12) % 12).toBe(7);
    expect(hints).toMatch(/minor chord a whole step above B♭/);
    expect(hints).not.toMatch(/minor chord a 5th above B♭/);
  });
});

describe("J5.L03: the tune does not fit every aimed ii–V", () => {
  test("D over F♯m7 is a half step above its C♯; the prompt asks the learner to check", async () => {
    const [fsm7] = await chordsPerBar('m: chord("F#m7").voicing()', 1);
    expect(fsm7).toContain(1); // C♯, a half step under the tune's D
    const l = await lesson("J5/L03/lesson.ts");
    const prompt = String(exOf(l, "S7").prompt);
    expect(prompt).not.toMatch(/fit every ii–V/);
    expect(prompt).toMatch(/check that its long notes agree/);
  });
});

describe("J.CP2: the walk is heard into every bar line, the loop's included", () => {
  test("two passes of the loop and every bar asked for, as the prompt says", async () => {
    const cp = (await import(join(ADV, "J5/CP/checkpoint.ts"))).default as CheckpointDef;
    const item = cp.authored.find((x) => x.id === "walk-the-blues") as unknown as {
      reference: { bars: number };
      matcher: { rules: { params: Record<string, number> }[] };
    };
    expect(item.reference.bars).toBe(8);
    expect(item.matcher.rules[0]?.params).toMatchObject({
      rootOnOne: 1,
      chordToneOnThree: 1,
      approachOnFour: 1,
    });
  });
});

describe("Hour 13 music-theory regression pins", () => {
  test("J5.L02: S3 Rhodes literally steps Ab3 down a half step to G3, with zero crossings in HOOK", async () => {
    const l = await lesson("J5/L02/lesson.ts");
    const s3 = await evalHeadless(step(l, "S3").example?.code as string, 4);
    const barChords = (b: number) =>
      s3.events
        .filter((e) => e.track === "chords" && Math.floor(e.onset) === b && e.midi !== null)
        .map((e) => e.midi as number);
    expect(barChords(1)).toContain(56); // Ab3 in bar 2 (Bb7)
    expect(barChords(2)).toContain(55); // G3 in bar 3 (C^7)
    const hook = await evalHeadless(step(l, "S1").example?.code as string, 8);
    const chords = hook.events.filter((e) => e.track === "chords" && e.midi !== null);
    for (const m of hook.events.filter((e) => e.track === "mel" && e.midi !== null)) {
      const top = Math.max(
        ...chords.filter((c) => Math.floor(c.onset) === Math.floor(m.onset)).map((c) => c.midi as number),
      );
      expect(m.midi as number).toBeGreaterThanOrEqual(top);
    }
  });

  test("J2.L03: S4 HELD bar 1 (G5 over Fm7) has no m2 clash, while bar 3 (Ab5 over Eb^7) keeps the G5–Ab5 rub", async () => {
    const l = await lesson("J2/L03/lesson.ts");
    const stim = (exOf(l, "S4").stimulus as { code: string }).code;
    const r = await evalHeadless(stim, 4);
    const barNotes = (tr: string, b: number) =>
      r.events
        .filter((e) => e.track === tr && Math.floor(e.onset) === b && e.midi !== null)
        .map((e) => e.midi as number);
    expect(Math.max(...barNotes("chords", 0))).toBeLessThan(barNotes("mel", 0)[0] as number);
    expect(barNotes("chords", 0).some((c) => Math.abs((barNotes("mel", 0)[0] as number) - c) === 1)).toBe(
      false,
    );
    expect(barNotes("chords", 2)).toContain(79); // G5 right under Ab5 (80)
    expect(barNotes("mel", 2)).toEqual([80]);
  });

  test("J5.L04: tonic bars 1 and 5 voice C6 without B3 a minor 9th below Aura Lee's C5", async () => {
    const l = await lesson("J5/L04/lesson.ts");
    const items = (exOf(l, "S1").items as { code: string }[]) ?? [];
    for (const it of items) {
      const r = await evalHeadless(it.code, 8);
      for (const bar of [0, 4]) {
        const ch = r.events
          .filter(
            (e) => e.track === "chords" && Math.floor(e.onset) === bar && e.onset === bar && e.midi !== null,
          )
          .map((e) => e.midi as number);
        expect(ch).not.toContain(59); // no B3 under C5
      }
    }
  });

  test("J.CP2: bar 3 of LAST_A_TUNE has zero b9 rubs over Bb^7, Gm7 and [Dm7 G7]", async () => {
    const cp = (await import(join(ADV, "J5/CP/checkpoint.ts"))).default as CheckpointDef;
    const item = cp.authored.find((x) => x.id === "two-devices-under-the-tune") as {
      reference: { solutions: string[] };
      tests: { expect: string; response: { code: string } }[];
    };
    const codes = [
      item.reference.solutions[0] as string,
      ...item.tests.filter((t) => t.expect === "pass").map((t) => t.response.code),
    ];
    for (const code of codes) {
      const r = await evalHeadless(code, 8);
      const ev = r.events.filter((e) => e.midi !== null);
      const bar3Chords = ev.filter((e) => e.track === "chords" && Math.floor(e.onset) === 2);
      const bar3Mel = ev.filter((e) => e.track === "mel" && Math.floor(e.onset) === 2);
      expect(bar3Mel.length).toBeGreaterThan(0);
      const frac = (s: string): number => {
        const [a, b] = s.split("/");
        return b ? Number(a) / Number(b) : Number(a);
      };
      for (const m of bar3Mel) {
        const sounding = bar3Chords.filter((h) => h.onset <= m.onset + 1e-9 && frac(h.end) > m.onset + 1e-9);
        expect(sounding.length).toBeGreaterThan(0);
        for (const h of sounding) {
          const d = (m.midi as number) - (h.midi as number);
          expect(d === 1 || d === 13).toBe(false);
        }
      }
    }
  });
});

describe("Hour 16 music-theory & voicing regression pins", () => {
  const frac = (s: string): number => {
    const [a, b] = s.split("/");
    return b ? Number(a) / Number(b) : Number(a);
  };
  async function voicingAudit(code: string, bars: number) {
    const r = await evalHeadless(code, bars);
    const ev = r.events.filter((e) => e.midi !== null);
    const mel = ev.filter((e) => e.track === "mel");
    const ch = ev.filter((e) => e.track === "chords");
    const bass = ev.filter((e) => e.track === "bass");
    let buried = 0;
    let m2 = 0;
    let lil = 0;
    let bassLil = 0;
    for (const m of mel) {
      const mStart = frac(m.begin);
      const mEnd = frac(m.end);
      const sounding = ch.filter((c) => frac(c.begin) < mEnd - 1e-6 && frac(c.end) > mStart + 1e-6);
      if (!sounding.length) continue;
      if (Math.max(...sounding.map((c) => c.midi as number)) > (m.midi as number)) buried++;
      for (const c of sounding) if (Math.abs((m.midi as number) - (c.midi as number)) === 1) m2++;
    }
    const byOnset = new Map<string, number[]>();
    for (const c of ch) byOnset.set(c.begin, [...(byOnset.get(c.begin) ?? []), c.midi as number]);
    for (const [, ms] of byOnset) {
      const s = [...new Set(ms)].sort((a, b) => a - b);
      for (let i = 0; i + 1 < s.length; i++)
        if (belowLowIntervalLimit(s[i] as number, s[i + 1] as number)) lil++;
    }
    for (const b of bass) {
      const bStart = frac(b.begin);
      const bEnd = frac(b.end);
      const sounding = ch.filter((c) => frac(c.begin) < bEnd - 1e-6 && frac(c.end) > bStart + 1e-6);
      for (const c of sounding)
        if (
          (b.midi as number) < (c.midi as number) &&
          belowLowIntervalLimit(b.midi as number, c.midi as number)
        )
          bassLil++;
    }
    return { buried, m2, lil, bassLil, melCount: mel.length };
  }

  test("J1.L01, J1.L03, and J2.L02 match trio/quartet copy to the sounding instrumentation", async () => {
    const j1l01 = await lesson("J1/L01/lesson.ts");
    expect(j1l01.objective).toContain("jazz rhythm section");
    expect(step(j1l01, "S1").title).toBe("Swung and straight");
    expect((exOf(j1l01, "S1").items as { caption: string }[])[1]?.caption).toContain("quartet");
    expect(String(exOf(j1l01, "S5").prompt)).toContain("quartet");

    expect((exOf(J1L03, "S1").items as { caption: string }[])[0]?.caption).toContain("quartet");
    expect(String(exOf(J1L03, "S2").prompt)).toContain("quartet");
    expect(String(exOf(J1L03, "S3").prompt)).toContain("quartet");

    expect(mdx("J2/L02/lesson.mdx")).toContain(
      "The bright trio from the first step is back, without the vibes.",
    );
  });

  test("J1.L03, J1.L04, J2.L04, J4.L02, and R3.L02 chords sit cleanly below melodies with zero m2 rubs and zero LIL violations", async () => {
    const j1l03Items = exOf(J1L03, "S1").items as { code: string }[];
    for (const item of j1l03Items) {
      expect(await voicingAudit(item.code, 4)).toMatchObject({ buried: 0, m2: 0, lil: 0 });
    }

    const j1l04 = await lesson("J1/L04/lesson.ts");
    const j1l04Hook = step(j1l04, "S1").example?.code as string;
    const j1l04Make = (exOf(j1l04, "S6").code as { starter: string }).starter;
    expect(await voicingAudit(j1l04Hook, 4)).toMatchObject({ buried: 0, m2: 0, lil: 0 });
    expect(await voicingAudit(j1l04Make, 4)).toMatchObject({ buried: 0, m2: 0, lil: 0 });
    // S2 HELD keeps E♭4–B♭4 so the roll comment stays accurate.
    const j1l04Held = await evalHeadless(step(j1l04, "S2").example?.code as string, 1);
    const heldCh = j1l04Held.events
      .filter((e) => e.track === "chords" && e.midi !== null)
      .map((e) => e.midi as number)
      .sort((a, b) => a - b);
    expect(heldCh).toEqual([63, 70]);

    const j2l04 = await lesson("J2/L04/lesson.ts");
    expect(await voicingAudit(step(j2l04, "S5").example?.code as string, 4)).toMatchObject({
      buried: 0,
      m2: 0,
      lil: 0,
      melCount: 32,
    });

    const j4l02 = await lesson("J4/L02/lesson.ts");
    expect(await voicingAudit(step(j4l02, "S1").example?.code as string, 12)).toMatchObject({
      buried: 0,
      m2: 0,
      lil: 0,
      melCount: 30,
    });

    const r3l02 = await lesson("R3/L02/lesson.ts");
    expect(await voicingAudit(step(r3l02, "S1").example?.code as string, 2)).toMatchObject({
      buried: 0,
      m2: 0,
      lil: 0,
    });
  });

  test("JC1, JC2, and AC1 anchored voicings have zero m2 rubs and zero LIL violations", async () => {
    for (const [name, code, bars] of [
      ["JC1.indie", JC1_PIECES.indie, 16],
      ["JC1.funk", JC1_PIECES.funk, 16],
      ["JC2.jazzSoul", JC2_PIECES.jazzSoul, 24],
      ["JC2.pop", JC2_PIECES.pop, 24],
      ["JC2.indie", JC2_PIECES.indie, 24],
      ["JC2.twoAndFour", JC2_PIECES.twoAndFour, 24],
      ["AC1.template", AC1_PIECES.template, 32],
      ["AC1.jazzSoul", AC1_PIECES.jazzSoul, 32],
      ["AC1.funk", AC1_PIECES.funk, 32],
      ["AC1.pop", AC1_PIECES.pop, 32],
      ["AC1.indie", AC1_PIECES.indie, 32],
      ["AC1.slb.jazzSoul", AC1_SLB.jazzSoul, 24],
      ["AC1.slb.indie", AC1_SLB.indie, 24],
    ] as const) {
      expect([name, await voicingAudit(code, bars)]).toEqual([
        name,
        expect.objectContaining({ buried: 0, m2: 0, lil: 0 }),
      ]);
    }
    expect(await voicingAudit(JC1_PIECES.jazzSoul, 16)).toMatchObject({
      buried: 0,
      m2: 0,
      lil: 0,
      bassLil: 0,
    });
    expect(await voicingAudit(JC1_PIECES.indie, 16)).toMatchObject({ buried: 0, m2: 0, lil: 0, bassLil: 0 });
  });

  test("J.CP2 Make requires the bass to follow reharmonized chord roots", async () => {
    const cp = (await import(join(ADV, "J5/CP/checkpoint.ts"))).default as CheckpointDef;
    expect(cp.make.prompt).not.toContain("Optional: bass on every root");
    const hasUntouchedBassFail = cp.make.tests.some(
      (t) => t.expect === "fail" && /bass left untouched/i.test(t.name),
    );
    expect(hasUntouchedBassFail).toBe(true);
  });

  test("J5.L01, J5.L03, J.CP2, JC1.decorated, JC3_TEMPLATE and JC4_TEMPLATE stay below melodies with zero LIL violations", async () => {
    const j5l01 = await lesson("J5/L01/lesson.ts");
    for (const item of exOf(j5l01, "S1").items as { code: string }[])
      expect(await voicingAudit(item.code, 4)).toMatchObject({ buried: 0, m2: 0, lil: 0 });
    const s4Sol = (exOf(j5l01, "S4").reference as { solutions: string[] }).solutions[0] as string;
    expect(await voicingAudit(s4Sol, 4)).toMatchObject({ lil: 0 });

    const j5l03 = await lesson("J5/L03/lesson.ts");
    for (const item of exOf(j5l03, "S1").items as { code: string }[])
      expect(await voicingAudit(item.code, 4)).toMatchObject({ buried: 0, lil: 0 });

    const cp = (await import(join(ADV, "J5/CP/checkpoint.ts"))).default as CheckpointDef;
    const makeEv = await evalHeadless(cp.make.code.starter, 8);
    const makeCh = makeEv.events
      .filter((e) => e.track === "chords" && e.midi !== null)
      .map((e) => e.midi as number);
    expect(Math.max(...makeCh)).toBeLessThanOrEqual(65);
    expect(await voicingAudit(cp.make.code.starter, 8)).toMatchObject({ lil: 0, bassLil: 0 });

    // JC1.decorated pad sits cleanly under vibes with 0 LIL and 0 buried notes.
    const decEv = await evalHeadless(JC1_PIECES.decorated, 16);
    const decMel = decEv.events.filter((e) => e.track === "mel" && e.midi !== null);
    const decPad = decEv.events.filter((e) => e.track === "pad" && e.midi !== null);
    const padBuried = decMel.filter((m) => {
      const s = decPad.filter(
        (c) => frac(c.begin) < frac(m.end) - 1e-6 && frac(c.end) > frac(m.begin) + 1e-6,
      );
      return s.length > 0 && Math.max(...s.map((c) => c.midi as number)) > (m.midi as number);
    });
    expect(padBuried).toEqual([]);
    const padByOnset = new Map<string, number[]>();
    for (const c of decPad) padByOnset.set(c.begin, [...(padByOnset.get(c.begin) ?? []), c.midi as number]);
    for (const [, ms] of padByOnset) {
      const s = [...new Set(ms)].sort((a, b) => a - b);
      for (let i = 0; i + 1 < s.length; i++)
        expect(belowLowIntervalLimit(s[i] as number, s[i + 1] as number)).toBe(false);
    }

    for (const [label, code, bars, maxMidi] of [
      ["JC3_TEMPLATE A", JC3_TEMPLATE, 8, 62],
      ["JC3_TEMPLATE B", JC3_TEMPLATE.replace("arrange([8, chordsA])", "arrange([8, chordsB])"), 8, 62],
      ["JC4_TEMPLATE", JC4_TEMPLATE, 4, 65],
    ] as const) {
      const ev = await evalHeadless(code, bars);
      const ch = ev.events
        .filter((e) => e.track === "chords" && e.midi !== null)
        .map((e) => e.midi as number);
      expect([label, Math.max(...ch) <= maxMidi]).toEqual([label, true]);
      expect([label, (await voicingAudit(code, bars)).lil]).toEqual([label, 0]);
    }
  });

  test("J1.L03, J2.L01, J2.L04, J4.L03, J5.L01, J5.L02, J5.L03 and JC4 voicing & LIL regression pins", async () => {
    // J1.L03 COMP_C: 0 bassLil, 0 buried, 0 m2
    for (const item of exOf(J1L03, "S1").items as { code: string }[])
      expect(await voicingAudit(item.code, 4)).toMatchObject({ buried: 0, m2: 0, lil: 0, bassLil: 0 });

    // J2.L01 S3 TWELVE: 0 intra-chord LIL across all 48 bars
    const j2l01 = await lesson("J2/L01/lesson.ts");
    expect(await voicingAudit(step(j2l01, "S3").example?.code as string, 48)).toMatchObject({
      buried: 0,
      m2: 0,
      lil: 0,
    });

    // J2.L04 S1, S3, S5, S6 BOTH_KEYS: 0 buried, 0 m2, 0 intraLil, 0 bassLil
    const j2l04 = await lesson("J2/L04/lesson.ts");
    expect(await voicingAudit(step(j2l04, "S1").example?.code as string, 4)).toMatchObject({
      buried: 0,
      m2: 0,
      lil: 0,
      bassLil: 0,
    });
    expect(await voicingAudit((exOf(j2l04, "S3").stimulus as { code: string }).code, 4)).toMatchObject({
      buried: 0,
      m2: 0,
      lil: 0,
      bassLil: 0,
    });
    expect(await voicingAudit(step(j2l04, "S5").example?.code as string, 4)).toMatchObject({
      buried: 0,
      m2: 0,
      lil: 0,
      bassLil: 0,
    });
    const j2l04S6Pass = (exOf(j2l04, "S6").tests as { name: string; response: { code: string } }[]).find(
      (t) => t.name.startsWith("minimal:"),
    )?.response.code as string;
    expect(await voicingAudit(j2l04S6Pass, 8)).toMatchObject({ buried: 0, m2: 0, lil: 0, bassLil: 0 });

    // J4.L03 COMP_RHYTHM clips comping hits cleanly
    const j4l03 = await lesson("J4/L03/lesson.ts");
    expect(step(j4l03, "S1").example?.code).toContain('.struct("x ~ ~ x ~ ~ x ~").swingBy(1/3, 4).clip(.65)');

    // J5.L01 S1 & S5 IN_EB: 0 bassLil, 0 buried, 0 m2
    const j5l01 = await lesson("J5/L01/lesson.ts");
    for (const item of exOf(j5l01, "S1").items as { code: string }[])
      expect(await voicingAudit(item.code, 4)).toMatchObject({ buried: 0, m2: 0, lil: 0, bassLil: 0 });
    expect(await voicingAudit((exOf(j5l01, "S5").stimulus as { code: string }).code, 4)).toMatchObject({
      lil: 0,
      bassLil: 0,
    });

    // J5.L02 S6 MAKE_STARTER: 0 m2 clashes
    const j5l02 = await lesson("J5/L02/lesson.ts");
    expect(await voicingAudit((exOf(j5l02, "S6").code as { starter: string }).starter, 4)).toMatchObject({
      buried: 0,
      m2: 0,
      lil: 0,
    });

    // J5.L03 S1 HOOK_PLAIN & HOOK: 0 m2 clashes
    const j5l03 = await lesson("J5/L03/lesson.ts");
    for (const item of exOf(j5l03, "S1").items as { code: string }[])
      expect(await voicingAudit(item.code, 4)).toMatchObject({ buried: 0, m2: 0, lil: 0 });

    // JC4 three & piano + Georgia's changes across ireal, lefthand, guidetones: 0 buried melody, 0 m2, 0 intra-chord LIL; all 32 bars sound
    for (const code of [JC4_PIECES.three, JC4_PIECES.piano])
      expect(await voicingAudit(code, 32)).toMatchObject({ buried: 0, m2: 0, lil: 0 });
    const georgiaBase = JC4_PIECES.piano;
    for (const [dict, anchor] of [
      ["ireal", "e4"],
      ["lefthand", "eb4"],
      ["guidetones", "e4"],
    ] as const) {
      const code =
        dict === "ireal"
          ? georgiaBase
          : georgiaBase.replace('.n("1,2,3,4").anchor("e4")', `.dict("${dict}").anchor("${anchor}")`);
      const ev = await evalHeadless(code, 32);
      const chBars = new Set(
        ev.events
          .filter((e) => e.track === "chords" && e.midi !== null)
          .map((e) => Math.floor(frac(e.begin))),
      );
      expect([dict, chBars.size]).toEqual([dict, 32]);
      expect([dict, await voicingAudit(code, 32)]).toEqual([
        dict,
        expect.objectContaining({ buried: 0, m2: 0, lil: 0 }),
      ]);
    }
  });
});
