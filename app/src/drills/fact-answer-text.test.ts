import { describe, expect, mock, test } from "bun:test";

mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  useContent: () => ({ data: null }),
  contentQueryOptions: () => ({}),
  loadContent: async () => null,
}));

const { answerText } = await import("./FactSet.tsx");

describe("FactSet answerText", () => {
  test("renders leading flats on degrees, extensions and Roman numerals with Unicode ♭", () => {
    expect(answerText({ degrees: ["b2", "b3", "b5", "b6", "b7"] })).toBe("♭2 ♭3 ♭5 ♭6 ♭7");
    expect(answerText({ text: ["b9", "b13", "m7b5", "Bbm7b5"] })).toBe("♭9 ♭13 m7♭5 B♭m7♭5");
    expect(answerText({ rn: ["bII", "bIII", "bVI", "bVII", "bVII7", "bii"] })).toBe(
      "♭II ♭III ♭VI ♭VII ♭VII7 ♭ii",
    );
    expect(answerText({ text: ["Bb", "Eb7", "F#m7", "#4"] })).toBe("B♭ E♭7 F♯m7 ♯4");
  });

  test("does not corrupt plain English words containing b", () => {
    expect(answerText({ text: ["beat", "bit", "bass", "sub2"] })).toBe("beat bit bass sub2");
  });
});
