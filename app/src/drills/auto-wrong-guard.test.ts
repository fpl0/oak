import { describe, expect, test } from "bun:test";
import { AUTO_WRONG_GUARD_MS, isAutoWrongGuarded } from "./retry.ts";

describe("autoSubmit wrong-answer Enter guard", () => {
  test("guards Enter for AUTO_WRONG_GUARD_MS (~450 ms) after entering feedback on a wrong answer", () => {
    expect(AUTO_WRONG_GUARD_MS).toBe(450);
    expect(isAutoWrongGuarded(null, 1000)).toBe(false);
    expect(isAutoWrongGuarded(1000, 1000)).toBe(true);
    expect(isAutoWrongGuarded(1000, 1200)).toBe(true);
    expect(isAutoWrongGuarded(1000, 1449)).toBe(true);
    expect(isAutoWrongGuarded(1000, 1450)).toBe(false);
    expect(isAutoWrongGuarded(1000, 2000)).toBe(false);
  });
});
