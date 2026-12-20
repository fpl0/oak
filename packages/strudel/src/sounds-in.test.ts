import { describe, expect, test } from "bun:test";
import { soundsIn } from "./sounds-in.ts";

describe("soundsIn scoping across stack() and arrange()", () => {
  test("drum .bank() and pitched note() stay scoped to their own branch of stack()", () => {
    const code = 'stack(s("bd sd").bank("jazzkit"), note("c4 e4").s("piano"))';
    expect(soundsIn(code)).toEqual({
      sounds: [
        { s: "bd", bank: "jazzkit" },
        { s: "sd", bank: "jazzkit" },
        { s: "piano", notes: ["c4", "e4"] },
      ],
    });
  });

  test("notes stay scoped per pitched branch in stack()", () => {
    const code = 'stack(note("c4 e4").s("piano"), note("g2 a2").s("ebass"))';
    expect(soundsIn(code)).toEqual({
      sounds: [
        { s: "piano", notes: ["c4", "e4"] },
        { s: "ebass", notes: ["g2", "a2"] },
      ],
    });
  });

  test("outer .bank() chained after stack() applies to branches inside it", () => {
    const code = 'drums: stack(s("bd ~"), s("~ sd:2")).bank("jazzkit")';
    expect(soundsIn(code)).toEqual({
      sounds: [
        { s: "bd", bank: "jazzkit" },
        { s: "sd", bank: "jazzkit", n: 2 },
      ],
    });
  });

  test("nested stack() scopes inner outer-bank without leaking to sibling branches", () => {
    const code = 'stack(stack(s("bd"), s("sd")).bank("jazzkit"), note("c4 e4").s("piano"))';
    expect(soundsIn(code)).toEqual({
      sounds: [
        { s: "bd", bank: "jazzkit" },
        { s: "sd", bank: "jazzkit" },
        { s: "piano", notes: ["c4", "e4"] },
      ],
    });
  });

  test("arrange() scopes .bank() and note() per section and applies outer .s()/.bank()", () => {
    const mixed = 'arrange([4, s("bd").bank("jazzkit")], [4, note("c4 e4").s("piano")])';
    expect(soundsIn(mixed)).toEqual({
      sounds: [
        { s: "bd", bank: "jazzkit" },
        { s: "piano", notes: ["c4", "e4"] },
      ],
    });

    const outerSound = 'mel: arrange([4, note("c4 e4")], [4, note("g4 a4")]).s("piano")';
    expect(soundsIn(outerSound)).toEqual({
      sounds: [
        { s: "piano", notes: ["c4", "e4"] },
        { s: "piano", notes: ["g4", "a4"] },
      ],
    });

    const outerRefs = 'mel: arrange([4, melVerse], [4, melChorus]).s("piano")';
    expect(soundsIn(outerRefs)).toEqual({
      sounds: [{ s: "piano" }],
    });
  });

  test("semicolon-separated statements do not leak bank or notes across each other", () => {
    const code = 's("bd").bank("jazzkit"); note("c4").s("piano")';
    expect(soundsIn(code)).toEqual({
      sounds: [
        { s: "bd", bank: "jazzkit" },
        { s: "piano", notes: ["c4"] },
      ],
    });
  });

  test("extracts Strudel f-flat note spellings (ef4, bf3, af4, ff4)", () => {
    const code = 'note("ef4 bf3 af4 ff4 cs4").s("piano")';
    expect(soundsIn(code)).toEqual({
      sounds: [{ s: "piano", notes: ["ef4", "bf3", "af4", "ff4", "cs4"] }],
    });
  });
});
