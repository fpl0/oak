import { expect, test } from "bun:test";
import { METERS } from "@oak/theory";
import { hitTest, layoutRoll } from "./roll-layout.ts";

const opts = { width: 444, meter: METERS["4/4"], key: null, bars: 1 };
const kick = { id: "kick", onset: 0, end: 0.5, midi: null, s: "bd", drum: "kick", track: "beat" };

test("the held hit extends across two beats while a one-beat hit leaves space for a rest", () => {
  const held = layoutRoll([kick], { ...opts, drumLengths: true });
  const short = layoutRoll([{ ...kick, end: 0.25 }], { ...opts, drumLengths: true });
  const y = (held.drums?.top ?? 0) + 7;
  expect(held.rects[0]?.durationEnd).toBe(244);
  expect(short.rects[0]?.durationEnd).toBe(144);
  expect(hitTest(held, 220, y)).toBe("kick");
  expect(hitTest(short, 220, y)).toBeNull();
  expect(hitTest(held, 245, y)).toBeNull();
});

test("duration bars end at the visible boundary and ordinary onset-only views remain unchanged", () => {
  const hit = { ...kick, onset: 0.75, end: 1.25 };
  const long = layoutRoll([hit], { ...opts, drumLengths: true });
  const plain = layoutRoll([hit], opts);
  expect(long.rects[0]?.durationEnd).toBe(opts.width);
  expect(plain.rects[0]?.durationEnd).toBeUndefined();
  expect(hitTest(plain, 395, (plain.drums?.top ?? 0) + 7)).toBeNull();
});
