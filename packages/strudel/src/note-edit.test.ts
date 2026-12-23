import { expect, test } from "bun:test";
import { completionCall, completionSiteAt } from "./completion.ts";
import { shiftNotes } from "./note-edit.ts";

test("pitch edits preserve rests, accents, grouping, case and octave spellings", () => {
  const phrase = "b3 [C4 Eb4] ~ <cs4 f4>*2 A4@2";
  const move = (n: number) => shiftNotes(phrase, 0, phrase.length, n).map((e) => e.insert);
  expect(move(1)).toEqual(["c4", "C#4", "E4", "d4", "f#4", "A#4"]);
  expect(move(-12)).toEqual(["b2", "C3", "Eb3", "cs3", "f3", "A3"]);
  expect(shiftNotes(phrase, 2, 2, -1)).toEqual([{ from: 0, to: 2, insert: "bb3" }]);
  expect(shiftNotes("b3 g9", 0, 5, 1)).toEqual([]);
  expect(shiftNotes("db4 d4", 1, 6, 1)).toEqual([]);
  expect(shiftNotes("g4hat c4.5 foo:b4 64 ~", 0, 22, 1)).toEqual([]);
});

test("completion puts the caret in the argument and preserves existing calls and function references", () => {
  const call = (source: string, word: string, tail = "") =>
    completionCall(word, completionSiteAt(source, source.length), tail);
  expect(call("mel: no", "note")).toEqual({ text: 'note("")', cursor: 6 });
  expect(call('note("a").ga', "gain")).toEqual({ text: "gain()", cursor: 5 });
  expect(call('note("a").re', "rev")).toEqual({ text: "rev()", cursor: 5 });
  expect(call("ju", "jux", " (rev)")).toEqual({ text: "jux", cursor: 3 });
  expect(call("jux(re", "rev")).toEqual({ text: "rev", cursor: 3 });
  expect(call("gain(si", "sine").text).toBe("sine");
  expect(call('s("pi', "piano").text).toBe("piano");
  expect(completionSiteAt("gain(0.", 7).afterDot).toBe(false);
  expect(completionSiteAt("gain(.", 6).afterDot).toBe(false);
  expect(completionSiteAt('/* s("pi', 8).inComment).toBe(true);
  expect(completionSiteAt('/* " */ s("pi', 13).callee).toBe("s");
});
