import { expect, test } from "bun:test";
import { formMatches } from "../analyze/form.ts";
import { evalHeadless } from "../testing.ts";
import { arrangedTotal, sectionsFromAst } from "./ast.ts";

const notes = `setcpm(176/4)
const A = "<[Bb^7 Gm7] [Cm7 F7]>"
const B = "<D7!2 G7!2 C7!2 F7!2>"
const A3 = "<[Cm7 F7] Bb^7>"`;
const chart = "arrange([8, chord(A)], [8, chord(A)], [8, chord(B)], [8, chord(A3)])";
const score = `${notes}
const changes = ${chart}`;
const parts = `bass: changes.rootNotes(2).struct("x x").s("upright").gain(.65)
chords: changes.dict("lefthand").anchor("a4").voicing().struct("x ~ ~ x x ~ ~ ~").swingBy(1/3,4).s("rhodes").gain(.57)`;
const tune = `const hook = "<d5 c5>"
const hookEnd = "<c5 bb4>"
mel: arrange([8, note(hook)], [8, note(hook)], [8, note("~")], [8, note(hookEnd)]).swingBy(1/3,4).s("vibes")`;
const read = (code: string) => {
  const result = sectionsFromAst(code);
  if (!result || !("sections" in result)) throw Error(JSON.stringify(result));
  return result.sections;
};

test("a shared chord chart and separate arrange calls play the same 32 bars and name the same return", async () => {
  const shared = [score, parts, tune].join("\n");
  const expanded = [notes, parts.replaceAll(": changes.", `: ${chart}.`), tune].join("\n");
  for (const code of [[score, parts].join("\n"), shared, [score, tune, parts].join("\n"), expanded]) {
    const sections = read(code);
    expect(sections.map((s) => s.tag)).toEqual(["a", "a", "b", "a3"]);
    expect(sections.map((s) => s.startBar)).toEqual([0, 8, 16, 24]);
    expect(formMatches("AABA", sections)).toBe(true);
    expect(arrangedTotal(sectionsFromAst(code))).toBe(32);
  }
  const hear = async (code: string) =>
    (await evalHeadless(code, 32)).events.map((e) => [e.track, e.begin, e.end, e.midi, e.s]);
  const events = await hear(shared);
  expect(new Set(events.map(([track]) => track))).toEqual(new Set(["bass", "chords", "mel"]));
  expect(events).toEqual(await hear(expanded));
});

test("riff names alone do not declare a returning A or settle competing form letters", () => {
  expect(read(tune).map((s) => s.tag)).toEqual(["hook", "hook", "rest", "end"]);
  expect(formMatches("AABA", read(tune))).toBe(false);
  const a = `${notes}\nchords: arrange([8, chord(A)]).voicing()`;
  for (const conflict of ["chord(B)", "note(B)", "note(melB)"])
    expect(read(`${a}\nmel: arrange([8, ${conflict}])`)[0]?.label).toBe("rest");
  expect(read(`${a}\nmel: arrange([8, melVerse])`)[0]?.label).toBe("verse");
});

test("direct names and section lengths must still agree across arrangements", () => {
  const single = "const score = arrange([8, bassVerse])\nbass: score";
  expect(sectionsFromAst(`${single}\nmel: arrange([8, melChorus])`)).toMatchObject({
    inconsistent: { track: "mel" },
    arrangedBars: 8,
  });
  const piece = `${score}\n${parts}\n${tune}`;
  expect(sectionsFromAst(piece.replace("[8, note(hookEnd)]", "[4, note(hookEnd)]"))).toMatchObject({
    inconsistent: { track: "mel", detail: "section 4 is 4 bars in mel and 8 bars in bass" },
  });
  expect(sectionsFromAst(piece.replace(", [8, note(hookEnd)]", ""))).toMatchObject({
    inconsistent: { track: "mel" },
  });
});

test("only a direct, prior const arrangement is used, with its timing intact", () => {
  for (const code of [
    score,
    `${score}\nconst alias = changes\nbass: alias.rootNotes(2)`,
    `${score}\nbass: changes.rev()`,
    `${score}.early(1)\nbass: changes`,
    `${score}\nbass: changes.stack(note("c2"))`,
    `${score}\nbass: choose(changes)`,
    `${score.replace("const changes", "let changes")}\nbass: changes`,
    `bass: changes\n${score}`,
  ])
    expect(sectionsFromAst(code), code).toBeNull();

  for (const code of [
    `${score}.slow(2)\nbass: changes.rootNotes(2)`,
    `${score}\nchords: changes.voicing()\nbass: changes.rootNotes(2).fast(2)`,
    `${score}\nbass: changes.sparsity(rate)`,
  ]) {
    expect(sectionsFromAst(code)).toMatchObject({ inconsistent: { track: "bass" } });
    expect(arrangedTotal(sectionsFromAst(code))).toBeNull();
  }
  expect(arrangedTotal(sectionsFromAst(`${score}.fast(1)\nbass: changes.rootNotes(2)`))).toBe(32);

  // Audio/voicing effects on a shared arrange() binding preserve sections; section-altering methods still reject.
  expect(
    arrangedTotal(
      sectionsFromAst(`${score}\nchords: changes.mode("root:c3").voicing().lpq(4).lpenv(2).fm(1).orbit(2)`),
    ),
  ).toBe(32);
  for (const method of [".iter(4)", ".chunk(4, x => x)", ".ply(2)"]) {
    expect(sectionsFromAst(`${score}\nbass: changes${method}`), method).toBeNull();
  }
});

test("muted, overwritten or unsoloed parts cannot lend their form to a different tune", () => {
  for (const line of [
    "_bass: changes.rootNotes(2)",
    "bass_: changes.rootNotes(2)",
    "bass: changes.rootNotes(2).gain(0)",
    'chords: changes.voicing().velocity("0")',
    "chords: changes.voicing().postgain(1 - 1)",
    'chords: changes.voicing().struct("~ ~")',
    'bass: changes.rootNotes(2)\nbass: note("c2")',
    'bass: changes.rootNotes(2)\nSolo: note("c5")',
  ])
    expect(sectionsFromAst(`${score}\n${line}`), line).toBeNull();
  const silent = `${score}.gain(0)\nchords: changes.voicing()`;
  expect(read(`${silent}\n${tune}`)).toEqual(read(tune));
  expect(arrangedTotal(sectionsFromAst(`${silent}.gain(.6)`))).toBe(32);
  expect(arrangedTotal(sectionsFromAst(`${score}.gain(0)\nbass: changes.rootNotes(2)`))).toBe(32);
});
