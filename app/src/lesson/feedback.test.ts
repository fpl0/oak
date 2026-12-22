import { describe, expect, test } from "bun:test";
import type { Degree, Exercise, FamilyId, GradeResult, IdentifyEx } from "@oak/api";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { AnswerSpec } from "../answers/types.ts";
import { StepFeedback } from "./check.tsx";
import { collapseRepeats, issueLines, revealValue, shapeOf, summaryOf, viewFor } from "./feedback.ts";
import { type StepHost, StepHostContext } from "./frame.tsx";

const result = (status: GradeResult["status"], ids: string[]): GradeResult =>
  ({
    status,
    score: 0,
    dims: {},
    diagnostics: ids.map((id) => ({ id, severity: "error", params: {} })),
    messages: [],
  }) as unknown as GradeResult;

describe("summaryOf", () => {
  const render = () => "";
  test("a locked tool in a code step leads the verdict, before the notes that differ", () => {
    const r = result("fail", ["code.locked-tool", "melody.wrong-degree"]);
    const said = (d: { id: string }) =>
      d.id === "code.locked-tool" ? "`.voicing()` opens in U05.L08." : "x";
    const line = summaryOf(viewFor(r, 0, false, said as never), r, { kind: "code" });
    expect(line).toBe("`.voicing()` opens in U05.L08.");
    // Also when the locked tool stopped the code from running.
    const e = result("error", ["code.locked-tool", "eval.runtime"]);
    expect(summaryOf(viewFor(e, 0, false, said as never), e, { kind: "code" })).toBe(
      "`.voicing()` opens in U05.L08.",
    );
  });
  test("one wrong slot of a slotted answer is named (a function strip, numerals per bar)", () => {
    const r = {
      ...result("fail", []),
      diagnostics: [{ id: "id.wrong", severity: "error", params: {}, where: { slot: 3 } }],
    } as unknown as GradeResult;
    const line = summaryOf(
      viewFor(r, 0, false, () => ""),
      r,
      { kind: "answer", listen: true, slotted: true },
    );
    expect(line).toBe("Answer 3 is not right yet.");
    // Numerals a bar (the RN palette): the slot is named as its label reads, "bar 3" (review:journey).
    expect(
      summaryOf(
        viewFor(r, 0, false, () => ""),
        r,
        {
          kind: "answer",
          listen: false,
          slotted: true,
          slotNoun: "bar",
        },
      ),
    ).toBe("Bar 3 is not right yet.");
  });
  test("chord() locked is said once, not once per chord name", () => {
    const r = result("error", ["code.locked-tool", "code.locked-chord", "code.locked-chord"]);
    const said = (d: { id: string }) =>
      d.id === "code.locked-tool" ? "`chord` unlocks in the lesson “Let Strudel Voice It”." : "C";
    const lines = issueLines(viewFor(r, 0, false, said as never), { kind: "code" });
    expect(lines.map((l) => l.what)).toEqual(["`chord` unlocks in the lesson “Let Strudel Voice It”."]);
  });
  test("a sung take with no voice says so, not 'Code didn't run.'", () => {
    const r = result("error", ["sing.no-voice"]);
    const line = summaryOf(viewFor(r, 0, false, render), r);
    expect(line).toContain("didn't hear a voice");
    expect(line).not.toContain("Code");
  });
  test("a sung attempt Oak could not follow says 'your singing', never 'take'", () => {
    const r = result("error", ["sing.pitch-lost"]);
    const line = summaryOf(viewFor(r, 0, false, render), r);
    expect(line).toBe("Oak couldn't follow your singing. Sing it again, one steady note at a time.");
  });
  test("mic bleed and missed taps get their own lines", () => {
    const b = result("error", ["sing.bleed"]);
    expect(summaryOf(viewFor(b, 0, false, render), b)).toContain("headphones");
    const t = result("error", ["tap.missed"]);
    expect(summaryOf(viewFor(t, 0, false, render), t)).toContain("taps");
  });
  test("a failed sung take without diagnostics never reads '0 things to look at'", () => {
    const r = { ...result("fail", []), dims: { pitch: { score: 0.2, weight: 1, n: 5 } } } as GradeResult;
    const line = summaryOf(viewFor(r, 0, false, render), r);
    expect(line).not.toMatch(/0 things/);
    expect(line).toContain("mark");
  });
  test("a key signature in the wrong order is not '1 note differs'", () => {
    const r = result("fail", ["keysig.order"]);
    const line = summaryOf(viewFor(r, 0, false, render), r);
    expect(line).not.toMatch(/note/);
    expect(line).toContain("order");
    expect(line).toContain("left to right");
  });
  test("a code step's one non-note finding is said in the verdict, not '1 thing to look at.'", () => {
    const unchanged = (d: { id: string }) =>
      d.id === "code.unchanged" ? "Nothing changed yet. Edit the highlighted part and Check again." : "";
    const r = result("fail", ["code.unchanged"]);
    const line = summaryOf(viewFor(r, 0, false, unchanged), r);
    expect(line).toBe("Nothing changed yet. Edit the highlighted part and Check again.");
    expect(line).not.toMatch(/thing to look at/);
    // Notes that differ keep the count and the bars.
    const notes = {
      ...result("fail", []),
      diagnostics: [
        { id: "melody.wrong-degree", severity: "error", params: {}, where: { bar: 1 }, events: ["e1"] },
      ],
    } as unknown as GradeResult;
    expect(
      summaryOf(
        viewFor(notes, 0, false, () => "Not this degree."),
        notes,
      ),
    ).not.toBe("Not this degree.");
  });
  test("a code error keeps the code line", () => {
    const r = result("error", ["eval.syntax"]);
    expect(summaryOf(viewFor(r, 0, false, render), r)).toBe("Code didn't run.");
  });
});

describe("answers picked, typed and sung are not 'notes that differ'", () => {
  const render = (d: { id: string }) => (d.id === "sing.wrong-degree" ? "Note 2: you sang 1." : "");
  const generated = (family: FamilyId, answer: IdentifyEx["answer"] = { ui: "choice", options: [] }) =>
    shapeOf({
      kind: "identify",
      id: "qa",
      version: 1,
      role: "practice",
      prompt: "Listen.",
      stimulus: { src: "generator", family, level: 1 },
      answer,
      correct: {},
      cue: { context: "none", click: false, countInBars: 0, replays: 2 },
      skills: [],
      tests: [],
      hints: [{ text: "Listen." }, { text: "Hum." }, { text: "Try once more." }, "auto"],
    });
  const slotted = (slots: number[], id = "id.wrong") =>
    ({
      status: "fail",
      score: 0,
      dims: {},
      diagnostics: slots.map((slot) => ({ id, severity: "error", params: {}, where: { slot } })),
      messages: [],
    }) as unknown as GradeResult;
  test("one wrong pick of a sound: listen again", () => {
    const r = slotted([1]);
    const line = summaryOf(viewFor(r, 0, false, render), r, { kind: "answer", listen: true });
    expect(line).toBe("Listen again. Can you sing or tap what you heard before you choose?");
    expect(issueLines(viewFor(r, 0, false, render), { kind: "answer", listen: true })).toEqual([]);
  });
  test("a first retry gives a listening strategy independently of the hidden correction", () => {
    const r = slotted([1]);
    const view = viewFor(r, 0, false, () => "SECRET");
    for (const [skill, focus] of [
      ["D01", "first piano note"],
      ["R05", "Tap the beat"],
      ["C05", "top note"],
      ["D05", "gaps"],
    ] as const) {
      const shape = shapeOf({
        kind: "identify",
        stimulus: { src: "code", bars: 1, code: 'mel: note("f4")' },
        answer: { ui: "choice", options: [] },
        skills: [{ skill, w: 1 }],
      } as unknown as IdentifyEx);
      const line = summaryOf(view, r, shape);
      expect(line).toContain(focus);
      expect(line).not.toContain("SECRET");
      expect(issueLines(view, shape)).toEqual([]);
    }
  });
  test("a missed pitch comparison gives a listening strategy without giving away the direction", () => {
    const r = slotted([1]);
    const shape = generated("fam.pit.compare");
    const line = summaryOf(viewFor(r, 0, false, render), r, shape);
    expect(line).toContain("Hum the first note");
    expect(line).toContain("stay still");
    expect(line).not.toContain("tap");
    expect(summaryOf(viewFor(result("pass", []), 0, false, render), result("pass", []), shape)).not.toContain(
      "Hum",
    );
  });
  test("a missed step size explains how to hear both distances without identifying the answer", () => {
    const r = slotted([1]);
    const shape = generated("fam.pit.steps");
    const line = summaryOf(viewFor(r, 0, false, render), r, shape);
    expect(line).toMatch(/half step.*next.*key/i);
    expect(line).toMatch(/whole step.*skips one/i);
    expect(line).not.toMatch(/it was|tap|correct answer/i);
    expect(summaryOf(viewFor(result("pass", []), 0, false, render), result("pass", []), shape)).not.toContain(
      "half step",
    );
  });
  test("a missed wave invites a timbre comparison without naming the target", () => {
    const r = slotted([1]);
    const shape = shapeOf({
      kind: "identify",
      stimulus: { src: "code", bars: 1, code: 'bass: note("f3")' },
      answer: { ui: "choice", options: ["sine", "square", "sawtooth"].map((id) => ({ id, label: id })) },
    } as Exercise);
    const line = summaryOf(viewFor(r, 0, false, render), r, shape);
    expect(line).toMatch(/your wave.*target/i);
    expect(line).toMatch(/smooth.*hollow.*buzz/i);
    expect(line).not.toMatch(/sine|square|sawtooth|tap|sing/i);
  });
  test("a missed filter change asks how the second bar changed without naming the correct direction", () => {
    const r = slotted([1]);
    const shape = generated("fam.snd.params");
    const line = summaryOf(viewFor(r, 0, false, render), r, shape);
    expect(line).toMatch(/bar 2.*brighter.*darker/i);
    expect(line).not.toMatch(/sing|tap|it was|correct answer/i);
  });
  test("a single major degree coaches the comparison within the current hint level", () => {
    const shape = (set: Degree[], syllables = false) =>
      generated("fam.deg.fet-major", { ui: "degree-pad", set, syllables });
    const firstFive = shape(["1", "2", "3", "4", "5"]);
    expect(shape(["1", "5"]).majorDegree).toBeUndefined();
    expect(shape(["1", "5", "3"]).majorDegree).toBe("triad");
    for (const [got, exp, move] of [
      ["4", "3", "a half step down"],
      ["2", "3", "a whole step up"],
      ["2", "5", "3 scale steps up"],
    ] as const) {
      const r = {
        ...result("fail", []),
        diagnostics: [{ id: "id.wrong", severity: "error", params: { got, exp }, where: { slot: 1 } }],
      } as GradeResult;
      const unchecked = viewFor(r, 0, false, render);
      const listen = summaryOf(unchecked, r, firstFive);
      expect(listen).toContain("Yours, then target");
      expect(listen).toContain("home");
      expect(listen).not.toContain(move);
      expect(listen).not.toMatch(/tap|That was/);
      expect(summaryOf(viewFor(r, 2, false, render), r, firstFive)).not.toContain(move);
      expect(issueLines(viewFor(r, 2, false, render), firstFive)).toEqual([]);
      expect(summaryOf(viewFor(r, 3, false, render), r, firstFive)).toContain(move);
      expect(summaryOf(unchecked, r, shape(["1", "3", "5"]))).toContain("1, 3, 5");
      expect(summaryOf(unchecked, r, shape(["1", "2", "3", "4", "5", "6", "7"], true))).toContain("do");
    }
  });
  test("several slots are named, questions as questions", () => {
    const r = slotted([2, 3]);
    expect(summaryOf(viewFor(r, 0, false, render), r, { kind: "answer" })).toBe(
      "Answers 2 and 3 are not right yet.",
    );
    const q = slotted([1]);
    expect(summaryOf(viewFor(q, 0, false, render), q, { kind: "questions" })).toBe(
      "Question 1 is not right yet.",
    );
  });
  test("a sung pattern counts notes and its lines carry no 'Answer n'", () => {
    const r = slotted([3, 2], "sing.wrong-degree");
    const view = viewFor(r, 0, false, render);
    expect(summaryOf(view, r, { kind: "sung" })).toBe("Sing the 2 marked notes again.");
    for (const l of issueLines(view, { kind: "sung" })) expect(l.where).toBe("");
  });
  test("a wobble on an in-tune note is advice, not a third wrong pitch", () => {
    const r = slotted([2, 4], "sing.wrong-degree");
    const wobble = {
      id: "sing.unstable",
      severity: "info" as const,
      params: { i: 3, cents: 150 },
      where: { slot: 3 },
    };
    const take = { ...r, diagnostics: [...r.diagnostics, wobble] };
    const view = viewFor(take, 0, false, render);
    expect(view.issues.some((issue) => issue.id === wobble.id)).toBe(true);
    expect(summaryOf(view, take, { kind: "sung" })).toBe("Sing the 2 marked notes again.");
  });
  test("code keeps the notes-and-bars summary", () => {
    const r = slotted([1]);
    expect(summaryOf(viewFor(r, 0, false, render), r)).not.toMatch(/Listen again/);
  });
});

describe("Wave 3 reveals", () => {
  test("a key signature reveals its accidentals in written order", () => {
    const ex = {
      kind: "staff-write",
      answer: { ui: "staff-input", clef: "treble", bars: 1, palette: {}, mode: "key-signature" },
      expect: { e: "key-signature", key: { tonic: "Eb", mode: "major" }, order: "sequence" },
    } as unknown as Exercise;
    expect(revealValue(ex, (ex as { answer: AnswerSpec }).answer, null)).toBe("Bb Eb Ab");
    const d = { ...ex, expect: { e: "key-signature", key: { tonic: "D", mode: "major" } } } as Exercise;
    expect(revealValue(d, (ex as { answer: AnswerSpec }).answer, null)).toBe("F# C#");
  });

  test("revealValue supports bar-grid, scale-builder, slot-choice, form (label/order/map), clave, and register-map", () => {
    const fact = (answer: AnswerSpec, correct: Record<string, unknown>): Exercise =>
      ({ kind: "fact", answer, correct }) as unknown as Exercise;

    const bgRn: AnswerSpec = { ui: "bar-grid", bars: 4, perRow: 4, entry: "rn", qualities: ["7"] };
    expect(revealValue(fact(bgRn, { rn: ["I7", "IV7", "I7", "V7"] }), bgRn, null)).toEqual([
      "I7",
      "IV7",
      "I7",
      "V7",
    ]);

    const bgSym: AnswerSpec = { ui: "bar-grid", bars: 4, perRow: 4, entry: "symbol", qualities: ["7"] };
    expect(revealValue(fact(bgSym, { text: ["F7", "Bb7", "F7", "C7"] }), bgSym, null)).toEqual([
      "F7",
      "Bb7",
      "F7",
      "C7",
    ]);

    const sbDeg: AnswerSpec = { ui: "scale-builder", tonic: "F", input: "degrees" };
    expect(revealValue(fact(sbDeg, { degrees: ["1", "2", "3", "#4", "5", "6", "7"] }), sbDeg, null)).toEqual([
      "1",
      "2",
      "3",
      "#4",
      "5",
      "6",
      "7",
    ]);
    const sbKeys: AnswerSpec = { ui: "scale-builder", tonic: "C", input: "keyboard" };
    expect(revealValue(fact(sbKeys, { midi: [60, 62, 64, 67, 69] }), sbKeys, null)).toEqual([
      60, 62, 64, 67, 69,
    ]);

    const slotChoice: AnswerSpec = {
      ui: "slot-choice",
      slots: 3,
      options: [
        { id: "T", label: "Tonic" },
        { id: "D", label: "Dominant" },
      ],
    };
    expect(revealValue(fact(slotChoice, { choice: ["T", "D", "T"] }), slotChoice, null)).toEqual([
      "T",
      "D",
      "T",
    ]);

    // Register map uses slot-choice with register-band option IDs.
    const registerMap: AnswerSpec = {
      ui: "slot-choice",
      slots: 2,
      labels: ["Bass", "Lead"],
      options: [
        { id: "bass", label: "Bass" },
        { id: "mids", label: "Mids" },
      ],
    };
    expect(revealValue(fact(registerMap, { choice: ["bass", "mids"] }), registerMap, null)).toEqual([
      "bass",
      "mids",
    ]);

    // Clave pick uses choice with CLAVE_OPTIONS IDs.
    const claveChoice: AnswerSpec = {
      ui: "choice",
      options: [
        { id: "son-3-2", label: "Son 3-2" },
        { id: "son-2-3", label: "Son 2-3" },
      ],
    };
    expect(revealValue(fact(claveChoice, { choice: ["son-3-2"] }), claveChoice, null)).toEqual(["son-3-2"]);

    // Form: label, order, and map (from correct.bars or spec.sectionBars).
    const formLabel: AnswerSpec = { ui: "form", sections: 4, vocabulary: "letters", input: "label" };
    expect(revealValue(fact(formLabel, { sections: ["A", "A", "B", "A"] }), formLabel, null)).toEqual([
      "A",
      "A",
      "B",
      "A",
    ]);

    const formMapWithBars: AnswerSpec = {
      ui: "form",
      sections: 4,
      bars: 32,
      vocabulary: "letters",
      input: "map",
    };
    expect(
      revealValue(
        fact(formMapWithBars, { sections: ["A", "A", "B", "A"], bars: [1, 9, 17, 25] }),
        formMapWithBars,
        null,
      ),
    ).toEqual(["1:A", "9:A", "17:B", "25:A"]);

    const formMapFromSectionBars: AnswerSpec = {
      ui: "form",
      sections: 4,
      bars: 32,
      sectionBars: [8, 8, 8, 8],
      vocabulary: "letters",
      input: "map",
    };
    expect(
      revealValue(
        fact(formMapFromSectionBars, { sections: ["A", "A", "B", "A"] }),
        formMapFromSectionBars,
        null,
      ),
    ).toEqual(["1:A", "9:A", "17:B", "25:A"]);
  });
});

describe("the same finding said once (Wave 5 taps)", () => {
  test("24 taps between the kicks read as one line with the count; placed lines stay apart", () => {
    const tap = { where: "", what: "A tap landed between the kicks.", fix: null };
    const lines = [
      ...Array.from({ length: 24 }, (_, i) => ({ ...tap, key: `t${i}` })),
      { key: "b2", where: "Bar 2", what: "Late.", fix: null },
      { key: "b3", where: "Bar 3", what: "Late.", fix: null },
    ];
    const out = collapseRepeats(lines, "taps");
    expect(out.map((l) => l.what)).toEqual(["A tap landed between the kicks. (24 taps)", "Late.", "Late."]);
  });
});

describe("Roman numeral rung-2 wording and revisit redaction", () => {
  test("harmony.rn-* diagnostics use student-readable wording at rung 2 without raw 'rn degree'", () => {
    const ids = [
      "harmony.rn-degree",
      "harmony.rn-quality",
      "harmony.rn-case",
      "harmony.rn-inversion",
      "harmony.rn-applied",
      "harmony.rn-target",
      "harmony.rn",
    ] as const;
    for (const id of ids) {
      const r = {
        ...result("fail", []),
        diagnostics: [{ id, severity: "error", params: { got: "II", exp: "V" }, where: { slot: 2 } }],
      } as unknown as GradeResult;
      const view = viewFor(r, 2, false, () => "Chord 2: II is built on degree 2; this chord is V.");
      expect(view.issues[0]?.what).toBeDefined();
      expect(view.issues[0]?.what).not.toMatch(/\brn\b/i);
      expect(view.issues[0]?.fix).toBeUndefined();
    }
  });

  test("revisiting an already-passed step and submitting a wrong answer respects rung redaction", () => {
    const r = {
      ...result("fail", []),
      diagnostics: [
        { id: "harmony.rn-degree", severity: "error", params: { got: "II", exp: "V" }, where: { slot: 2 } },
      ],
    } as unknown as GradeResult;
    const host = {
      mode: "lesson",
      exercise: {
        kind: "identify",
        stimulus: { src: "code", code: 'note("c4")', bars: 4 },
        answer: { ui: "rn-palette", slots: 4, allow: ["triads"] },
      },
      result: r,
      passed: true,
      rung: 0,
      render: () => "Chord 2: II is built on degree 2; this chord is V.",
    } as unknown as StepHost;
    const html = renderToStaticMarkup(
      h(StepHostContext.Provider, { value: host }, h(StepFeedback, { detail: true })),
    );
    expect(html).not.toContain("this chord is V");
    expect(html).not.toContain("rn degree");
    // At rung 2 on a failed revisit, show the student-readable kind, still without spoiling the answer.
    const at2 = renderToStaticMarkup(
      h(StepHostContext.Provider, { value: { ...host, rung: 2 } }, h(StepFeedback, { detail: true })),
    );
    expect(at2).toContain("Check which scale degree this chord is built on.");
    expect(at2).not.toContain("this chord is V");
  });
});

describe("bare diagnostic prefixes suppressed when authored fix is present", () => {
  const hostWith = (r: GradeResult, render: () => string, rung: 0 | 2 | 3 | 4 = 3): StepHost =>
    ({
      mode: "lesson",
      exercise: {
        kind: "fact",
        answer: { ui: "bar-grid", bars: 12, perRow: 4, entry: "symbol", qualities: ["7"] },
      },
      result: r,
      passed: false,
      rung,
      render,
    }) as unknown as StepHost;

  test("id.wrong and investigate.wrong omit bare 'wrong → ' prefix when fix text is shown", () => {
    for (const id of ["id.wrong", "investigate.wrong"] as const) {
      const r = result("fail", [id]);
      const fix = "Play just the first two notes again and listen to the step between them.";
      const lines = issueLines(
        viewFor(r, 3, false, () => fix),
        { kind: "answer", listen: true },
      );
      expect(lines).toEqual([expect.objectContaining({ where: "", what: null, fix })]);

      const html = renderToStaticMarkup(
        h(StepHostContext.Provider, { value: hostWith(r, () => fix, 3) }, h(StepFeedback, { detail: true })),
      );
      expect(html).toContain(fix);
      expect(html).not.toContain("wrong");
      expect(html).not.toContain("→");
    }
  });

  test("harmony.bar omits 'Bar 2: bar → ' and avoids 'Bar 2 → Bar 2:' duplication", () => {
    const r = {
      ...result("fail", []),
      diagnostics: [{ id: "harmony.bar", severity: "error", params: {}, where: { bar: 2 } }],
    } as unknown as GradeResult;
    const fix = "Bar 2: not Fmaj7. Listen to that bar again.";
    const shape = { kind: "answer" as const, listen: true, slotted: true, slotNoun: "bar" as const };

    const lines = issueLines(
      viewFor(r, 3, false, () => fix),
      shape,
    );
    expect(lines).toEqual([expect.objectContaining({ where: "", what: null, fix })]);

    const html = renderToStaticMarkup(
      h(StepHostContext.Provider, { value: hostWith(r, () => fix, 3) }, h(StepFeedback, { detail: true })),
    );
    expect(html).toContain(fix);
    expect(html).not.toContain("Bar 2: bar");
    expect(html).not.toContain("→");

    // When fix does not start with "Bar 2:", keep "Bar 2" and the arrow without bare "bar".
    const shortFix = "Listen to the bass note in that bar.";
    const kept = issueLines(
      viewFor(r, 3, false, () => shortFix),
      shape,
    );
    expect(kept).toEqual([expect.objectContaining({ where: "Bar 2", what: null, fix: shortFix })]);
    const keptHtml = renderToStaticMarkup(
      h(
        StepHostContext.Provider,
        { value: hostWith(r, () => shortFix, 3) },
        h(StepFeedback, { detail: true }),
      ),
    );
    expect(keptHtml).toContain("Bar 2");
    expect(keptHtml).toContain("→");
    expect(keptHtml).toContain(shortFix);
    expect(keptHtml).not.toContain("Bar 2: bar");
  });
});
