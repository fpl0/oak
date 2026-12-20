import { describe, expect, test } from "bun:test";
import { releaseTags } from "../album/model.ts";
import { analysisTheory, composeLiner, LINER_MAX_WORDS, type LinerFacts, wordCount } from "./liner.ts";
import { displayLiner, linerTags } from "./liner-theory.ts";

const C = { tonic: "C", mode: "major" } as const;
const base: LinerFacts = {
  learnerLine: "",
  bars: 8,
  bpm: 96,
  key: C,
  meter: "4/4",
  theory: [],
  previewTools: [],
  revealed: [],
};

describe("composeLiner", () => {
  test("facts, theory and the learner's line, in that order after the line", () => {
    const t = composeLiner({
      ...base,
      learnerLine: "A loop that finally lands",
      theory: ["the axis progression (bars 1–4)", "a plagal cadence at bar 8"],
    });
    expect(t.split("\n\n")).toEqual([
      "A loop that finally lands.",
      "8 bars of 4/4 at 96 BPM in C major.",
      "Theory used: the axis progression (bars 1–4); a plagal cadence at bar 8.",
    ]);
  });

  test("never more than 60 words; the theory list shortens first, flags stay", () => {
    const long = Array.from({ length: 20 }, (_, i) => `a fairly long theory item number ${i}`);
    const t = composeLiner({
      ...base,
      learnerLine: "Short.",
      theory: long,
      previewTools: ["voicing()"],
      revealed: ["phrase 2"],
      attribution: "Revision suggested by Claude (bars 5–8)",
    });
    expect(wordCount(t)).toBeLessThanOrEqual(LINER_MAX_WORDS);
    expect(t).toContain("Uses preview tools: `voicing()`.");
    expect(t).toContain("Revealed, not heard: phrase 2.");
    expect(t).toContain("Revision suggested by Claude (bars 5–8).");
    expect(t).toContain("Short.");
    expect(t).toContain("Theory used: a fairly long theory item number 0");
  });

  test("a very long learner line is cut with an ellipsis, not the flags", () => {
    const line = Array.from({ length: 80 }, (_, i) => `word${i}`).join(" ");
    const t = composeLiner({ ...base, learnerLine: line, previewTools: ["chord()"] });
    expect(wordCount(t)).toBeLessThanOrEqual(LINER_MAX_WORDS);
    expect(t).toContain("…");
    expect(t).toContain("`chord()`");
  });

  test("even the last optional discovery goes before the learner's own words", () => {
    const learnerLine = "I let the drums fall away and held the last note.";
    const piece = { ...base, learnerLine, previewTools: ["chord()"] };
    const expected = composeLiner(piece);
    expect(composeLiner({ ...piece, theory: ["Rhythm changes"] }, wordCount(expected))).toBe(expected);
    const long = composeLiner({ ...piece, learnerLine: "one_two ".repeat(55) });
    expect(wordCount(long)).toBeLessThanOrEqual(LINER_MAX_WORDS);
  });

  test("a transcription names its source and the phrases revealed", () => {
    const t = composeLiner({
      ...base,
      source: "Aura Lee (1861)",
      bars: 16,
      bpm: 84,
      theory: ["melody by ear, phrase by phrase", "chords bass-first"],
      revealed: ["phrase 3"],
    });
    expect(t).toContain("Aura Lee (1861): 16 bars of 4/4 at 84 BPM in C major.");
    expect(t).toContain("Revealed, not heard: phrase 3.");
  });

  test("no key for a drum piece; one bar is singular", () => {
    expect(composeLiner({ ...base, key: null, bars: 1, bpm: null })).toBe("1 bar of 4/4.");
  });
});

describe("repeated discoveries on a record", () => {
  const phrase = "A natural asks for another turn. I held B♭ as the drums fell away.";
  const changes = "Bb^7–Gm7–Cm7–F7";
  const saved = Object.freeze([
    "Rhythm changes",
    "Turnarounds",
    "Chord tones on strong beats",
    "Guide-tone lines",
    "Tempo / BPM",
    `Turnaround · ${changes} (bars 1–2)`,
    `Turnaround · ${changes} (bars 3–4)`,
    "Turnaround (bars 7–10)",
    "Three-chord (bars 12–14)",
    "Turnaround (bars 23–26)",
    "Three-chord (bars 28–30)",
    "V7/IV→IVmaj7",
  ]);
  const old = `${phrase}\n\n32 bars of 4/4 at 160 BPM in B♭ major.\n\nTheory used: ${saved.slice(0, -1).join("; ")}.`;

  test("Last Bell keeps one finding per family with chord symbols only where known", () => {
    const text = composeLiner({
      ...base,
      bars: 32,
      bpm: 160,
      key: { tonic: "Bb", mode: "major" },
      learnerLine: phrase,
      theory: saved,
    });
    expect(text.split("\n\n")[0]).toBe(phrase);
    expect(text.match(/Turnaround/g)).toHaveLength(1);
    expect(text).toContain(`Turnaround (bars 1–2 and 3–4 with ${changes}, bars 7–10 and 23–26)`);
    expect(text).toContain("Three-chord (bars 12–14 and 28–30)");
    expect(wordCount(text)).toBeLessThanOrEqual(LINER_MAX_WORDS);
    expect(displayLiner(text, saved)).toEqual({ text, additional: [] });
  });

  test("prior versions keep the source markdown and show extra evidence only once", () => {
    const note = "\n\nA second thought. I liked the space after bar 15.";
    const shown = displayLiner(old + note, saved);
    expect(shown.text.match(/Turnaround/g)).toHaveLength(1);
    expect(shown.text.endsWith(note)).toBe(true);
    expect(shown.additional).toEqual(["V7/IV→IVmaj7"]);
    expect(displayLiner(old, []).text).toBe(old);
    const edited = old.replace("Guide-tone lines", "I moved in half steps");
    expect(displayLiner(edited, saved).text).toBe(edited);
    const reordered = old.replace("Rhythm changes; Turnarounds", "Turnarounds; Rhythm changes");
    expect(displayLiner(reordered, saved).text).toBe(reordered);
    const handwritten = old.split("\n\n").slice(-1).join("");
    expect(displayLiner(handwritten, saved).text).toBe(handwritten);
    expect(saved).toHaveLength(12);
  });

  test("different rotations and single-bar matches stay attached to their own bars", () => {
    expect(
      linerTags([
        "Four-chord · Em–C–G–D (bars 5–8)",
        "Four-chord · C–G–D–Em (bars 1–4)",
        "Four-chord (bar 9)",
        "Four-chord from vi (bars 10–13)",
      ]),
    ).toEqual([
      "Four-chord (bars 1–4 with C–G–D–Em, bars 5–8 with Em–C–G–D, bar 9)",
      "Four-chord from vi (bars 10–13)",
    ]);
  });

  test("sparse and older records without slots or schema matches keep their own labels", () => {
    expect(linerTags(["Turnarounds", "Turnaround (bar 1)"])).toEqual(["Turnaround (bar 1)"]);
    const tags = ["Turnaround (I–vi–ii–V)", "My hook (bar 1)", "My hook (bar 3)"];
    expect(linerTags(releaseTags(tags, {} as never))).toEqual(tags);
    expect(linerTags(releaseTags(tags, { slots: [{}] } as never))).toEqual(tags);
    expect(displayLiner("1 bar of 4/4.", [])).toEqual({ text: "1 bar of 4/4.", additional: [] });
  });
});

describe("analysisTheory", () => {
  test("schemas with their bars, then cadences in words, then devices; no duplicates", () => {
    expect(
      analysisTheory({
        schemas: [{ schema: "schema.axis", bars: [1, 6] }],
        cadences: [
          { bar: 8, type: "PC" },
          { bar: 8, type: "PC" },
          { bar: 4, type: "none" },
        ],
        devices: ["suspension"],
      }),
    ).toEqual(["Four-chord (bars 1–6)", "a plagal cadence at bar 8", "suspension"]);
    expect(analysisTheory(null)).toEqual([]);
  });
});

describe("wordCount", () => {
  test("counts words, not punctuation or code ticks", () => {
    expect(wordCount("Uses preview tools: `voicing()`. — ok")).toBe(5);
  });
});
