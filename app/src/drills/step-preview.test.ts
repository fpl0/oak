import { expect, test } from "bun:test";
import { stepPreview } from "./step-preview.ts";

for (const descending of [true, false]) {
  test(`unscored step contrast changes only distance within each pair (descending allowed: ${descending})`, () => {
    const [first, next] = stepPreview(descending);
    expect(first.half.example.events[0]?.value.note).not.toBe(next.half.example.events[0]?.value.note);
    for (const pair of [first, next]) {
      const { half, whole, between } = pair;
      const direction = pair === next && descending ? -1 : 1;
      const start = Number(half.example.events[0]?.value.note);
      const middle = start + direction;
      const end = start + 2 * direction;
      expect(half.example.events.map((e) => e.value.note)).toEqual([start, middle]);
      expect(whole.example.events.map((e) => e.value.note)).toEqual([start, end]);
      expect(between.example.events.map((e) => e.value.note)).toEqual([start, middle, end]);
      const word = direction === 1 ? "up" : "down";
      expect(half.label).toBe(`Half step ${word}`);
      expect(whole.label).toBe(`Whole step ${word}`);
      expect(between.label).toBe(`Two half steps ${word}`);
      const normalized = [half, whole, between].map(({ example }) =>
        example.events.slice(0, 2).map((e) => ({ ...e, value: { ...e.value, note: 0 } })),
      );
      expect(normalized[0]).toEqual(normalized[1]);
      expect(normalized[0]).toEqual(normalized[2]);
      for (const { example } of [half, whole, between]) {
        expect(example.preload).toEqual(["piano"]);
        expect(example.events.every((e) => e.value.s === "piano" && e.value.cut === "oak:pit.steps")).toBe(
          true,
        );
      }
    }
  });
}
