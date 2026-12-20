import { expect, test } from "bun:test";
import { endingBars } from "./ending-bars.ts";

test("the ending follows the notes in a partial transcription and a longer answer", () => {
  const opening = { onset: [0, 1], dur: [1, 2] } as const;
  const second = { onset: [8, 7], dur: [1, 7] } as const;
  const third = { onset: [19, 7], dur: [2, 7] } as const;
  expect(endingBars([opening], 0, 4)).toEqual({ fromBar: 0, bars: 1 });
  expect(endingBars([third, opening, second], 0, 4)).toEqual({ fromBar: 1, bars: 2 });
  expect(endingBars([opening, third], 0, 4)).toEqual({ fromBar: 2, bars: 1 });
  expect(endingBars([second, third], 2, 4)).toEqual({ fromBar: 2, bars: 1 });
  expect(endingBars([opening, third], 1, 2)).toBeNull();
});

test("let a long final note ring, within the selected passage", () => {
  const held = { onset: [4, 1], dur: [2, 1] } as const;
  expect(endingBars([held], 0, 7)).toEqual({ fromBar: 4, bars: 2 });
  expect(endingBars([held], 3, 5)).toEqual({ fromBar: 4, bars: 1 });
  expect(endingBars([{ ...held, clipDur: [1, 1] }], 0, 7)).toEqual({ fromBar: 4, bars: 1 });
});
