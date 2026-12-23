import { describe, expect, test } from "bun:test";
import { bracketProblem, friendlyEvalError, stringLiterals, stripPrefixes } from "./friendly.ts";
import { ADAPTER_FEEDBACK, errorToDiagnostic } from "./lint-bridge.ts";

// The raw messages below are what Strudel 1.2.6 / the transpiler actually throw (captured in the browser).
const MINI =
  'pattern string: [mini] parse error at line 1: Expected "!", "(", "*", ",", ".", "..", "/", ":", "<", "?", "[", "]", "{", "|", [@_], a letter, a number, "-", "#", ".", "^", "_", or whitespace but "\\"" found.';

describe("friendlyEvalError", () => {
  test("a query error without a position never selects an arbitrary duplicate method", () => {
    const code = 'a: note("c4").scaleTranspose(1)\nb: n("2").scale("C4:major").scaleTranspose(1)';
    const error = friendlyEvalError("can only use scaleTranspose after .scale", code);
    expect(error.range).toBeNull();
    expect(error.message).toContain("semitones");
  });
  test("an unclosed [ in a mini-notation string names the bracket and points at it", () => {
    const code = 'setcpm(90/4)\nmel: note("c e [g").s("piano")';
    const f = friendlyEvalError(MINI, code);
    expect(f.message).toBe(
      'Line 2: A "[" is never closed: add a "]". The pattern in quotes can\'t be read until then.',
    );
    expect(code.slice(f.range?.from, f.range?.to)).toBe("[");
    expect(f.detail.startsWith("[mini] parse error")).toBe(true);
    expect(f.message).not.toContain("Expected");
  });
  test("a stray closer and a mismatched pair", () => {
    expect(bracketProblem("c e] g")?.text).toBe('There is a "]" with no "[" before it.');
    expect(bracketProblem("<c [e g>]")?.text).toBe('The "[" is closed with ">"; it needs "]".');
    expect(bracketProblem("<c [e g]>")).toBeNull();
  });
  test("a mini error with balanced brackets still reads calmly", () => {
    const f = friendlyEvalError(MINI, 'note("c e @@ g")');
    expect(f.message).toContain("A pattern in quotes has a typo");
    expect(f.message).not.toContain("Expected");
  });
  test("an unknown method names the method and selects it", () => {
    const code = 'note("c e g").s("piano").fooBar()';
    const f = friendlyEvalError("TypeError: note(...).s(...).fooBar is not a function", code);
    expect(f.message).toBe("Line 1: `fooBar` isn't a Strudel function. Check its spelling, or remove it.");
    expect(code.slice(f.range?.from, f.range?.to)).toBe("fooBar");
  });
  test("findWord boundary never matches .low(2) inside .slow(2)", () => {
    const code = 'note("c4").low(2)\n.slow(2)';
    const f = friendlyEvalError("TypeError: note(...).low is not a function", code);
    expect(f.message).toBe("Line 1: `low` isn't a Strudel function. Check its spelling, or remove it.");
    expect(f.range).toEqual({ from: code.indexOf("low"), to: code.indexOf("low") + 3 });
  });
  test("fn(...) is not a function explains extra parens / missing dot instead of blaming the function name", () => {
    const code = 'note("c4").s("piano")()';
    const f = friendlyEvalError("TypeError: note(...).s(...) is not a function", code);
    expect(f.message).toContain("`s(...)`");
    expect(f.message).toContain("extra parentheses");
    expect(f.message).not.toContain("isn't a Strudel function");
    expect(code.slice(f.range?.from, f.range?.to)).toBe("s");
  });
  test("an unknown function call checks spelling without suggesting quotes or const", () => {
    const code = "setcpm(90/4)\n\nfoo(1)";
    const f = friendlyEvalError("ReferenceError: foo is not defined", code);
    expect(f.message).toContain("`foo` isn't something Strudel knows");
    expect(f.message).not.toContain('like "foo"');
    expect(f.range).toEqual({ from: 14, to: 17 });
    const camel = friendlyEvalError("ReferenceError: playNote is not defined", 'playNote("c4")');
    expect(camel.message).toContain("`playNote` isn't something Strudel knows");
    expect(camel.message).not.toContain("const playNote");
  });
  test("setbpm and setBpm advise setcpm(bpm/4) instead of const or quotes", () => {
    for (const call of ["setbpm(120)", "setBpm(120)"]) {
      const name = call.slice(0, 6);
      const f = friendlyEvalError(`ReferenceError: ${name} is not defined`, call);
      expect(f.message).toContain("setcpm(bpm/4)");
      expect(f.message).not.toContain(`const ${name}`);
      expect(f.message).not.toContain(`like "${name}"`);
    }
  });
  test("acorn syntax errors keep their position, and fallback sentences capitalize when line is empty", () => {
    const f = friendlyEvalError("Unexpected token (1:23)", 'note("c e g".s("piano")', 23);
    expect(f.message).toBe("Line 1: the code can't be read here. Check brackets, commas and quotes.");
    expect(f.range).toEqual({ from: 23, to: 23 });
    expect(friendlyEvalError("Unexpected token", "note(").message).toBe(
      "The code can't be read here. Check brackets, commas and quotes.",
    );
    expect(friendlyEvalError("Unterminated string constant", 'note("c4').message).toBe(
      "A quote is never closed.",
    );
  });
  test("unknown errors keep their first sentence without the class name", () => {
    expect(friendlyEvalError("Error: something odd. More text.", "x").message).toBe("something odd.");
    expect(stripPrefixes("TypeError: pattern string: x")).toBe("x");
  });
  test("string literals include double quotes, single quotes and backticks; comments are skipped", () => {
    const lits = stringLiterals('s("bd") // "not [ this"\nn(`0 [1`).x(\'a [\')');
    expect(lits.map((l) => l.body)).toEqual(["bd", "0 [1", "a ["]);
    const single = friendlyEvalError(MINI, "note('c e [g')");
    expect(single.message).toContain('A "[" is never closed');
    expect(single.range).toEqual({ from: 10, to: 11 });
  });

  test("a commented draft never steals the error marker from the current pattern", () => {
    const code = '/*\nmel: note("c4 ]")\n*/\nmel: note("c4 [e4")';
    const error = friendlyEvalError(MINI, code);
    expect(error.range?.from).toBe(code.indexOf("["));
    expect(error.message).toContain("Line 4");
    const name = "note(c4)\n// Try c4";
    expect(friendlyEvalError("c4 is not defined", name).range?.from).toBe(name.indexOf("c4"));
    const method = 'note("c4").gaim(1)\n/* .gaim(0) */';
    expect(friendlyEvalError("gaim is not a function", method).range?.from).toBe(method.indexOf("gaim"));
  });
});

describe("errorToDiagnostic is friendly", () => {
  test("mini parse errors become a located eval.syntax error with the raw text in params.detail", () => {
    const code = 'note("c e [g").s("piano")';
    const d = errorToDiagnostic(new Error(MINI), code);
    expect(d.id).toBe(ADAPTER_FEEDBACK.syntax);
    expect(d.severity).toBe("error");
    expect(d.range).toEqual({ from: 10, to: 11 });
    expect(d.message).toContain('A "[" is never closed');
    expect(String(d.params.detail)).toContain("[mini] parse error");
  });
  test("runtime errors are located at the unknown function", () => {
    const code = 'note("c").fooBar()';
    const d = errorToDiagnostic(new TypeError("note(...).fooBar is not a function"), code);
    expect(d.id).toBe(ADAPTER_FEEDBACK.runtime);
    expect(code.slice(d.range.from, d.range.to)).toBe("fooBar");
  });

  test("a lint message that mentions mini-notation is not read as a typo", () => {
    const f = friendlyEvalError(
      "The mini-notation `,` unlocks in the lesson “Together Now”. For now, use the tools you have.",
      's("bd, hh")',
    );
    expect(f.message).not.toContain("typo");
  });
});

describe("an undefined section const (wave 5 gate)", () => {
  test("asks for the const, not for quotes", () => {
    const code = 'const drumsVerse = s("bd sd")\ndrums: arrange([4, drumsVerse], [4, drumsChorus])';
    const f = friendlyEvalError("ReferenceError: drumsChorus is not defined", code);
    expect(f.message).toContain("`drumsChorus` isn't defined yet");
    expect(f.message).toContain("const drumsChorus = …");
    expect(f.message).not.toContain("in quotes");
  });
  test("a single lower-case word outside arrange() still reads as a missing quote", () => {
    const f = friendlyEvalError("ReferenceError: bd is not defined", "s(bd)");
    expect(f.message).toContain('like "bd"');
  });
});
