// STRUDEL_PIN is the pin file's commit and date, bundled at build time.
import { expect, test } from "bun:test";
import { STRUDEL_PIN } from "./version.ts";

test("STRUDEL_PIN is scripts/strudel/pin.json's commit and date", async () => {
  const pin = await Bun.file(new URL("../../../scripts/strudel/pin.json", import.meta.url)).json();
  expect(STRUDEL_PIN).toEqual({ commit: pin.commit, date: pin.date });
  expect(STRUDEL_PIN.commit).toMatch(/^[0-9a-f]{40}$/);
  expect(Number.isNaN(Date.parse(STRUDEL_PIN.date))).toBe(false);
});
