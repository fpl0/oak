import { expect, test } from "bun:test";
import { toolbox } from "../../../content/toolbox.ts";
import { codeRef } from "./code-ref.ts";

test("mini-notation and signals use their own spelling and link to the right tool", () => {
  for (const [fn, id] of Object.entries({
    "~": "tb.mini.rest",
    "[a b]": "tb.mini.sub",
    "..": "tb.mini.range",
    "@": "tb.mini.elongate",
    ",": "tb.mini.stack",
    perlin: "tb.signal",
  })) {
    expect(codeRef(fn).text).toBe(fn);
    expect(codeRef(fn, toolbox).tool?.id).toBe(id);
  }
});

test("a call keeps its parentheses and exact toolbox entry", () => {
  for (const fn of ["stack", "gain", "setcpm", "range"]) {
    const ref = codeRef(fn, toolbox);
    expect(ref.text).toBe(`${fn}()`);
    expect(ref.tool?.id).toBe(`tb.${fn}`);
  }
});
