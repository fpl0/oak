// Real learner code and live audio on the throwaway capstone stack.
import type { OakStrudel } from "@oak/strudel";
import { expect, type Page, test } from "@playwright/test";
import { useUiPrefs } from "../../../../e2e/support/ui.ts";
import { ROOM } from "./variation-piece.ts";
import { C4_VERSE } from "./w5-pieces.ts";
import { api, editor, seedFirst, setCode, watchErrors } from "./w5-support.ts";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
});

const read = (page: Page, cap = "C2") =>
  page.evaluate(
    (id) => (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel.editors.get(id)?.getCode(),
    `oak_capstone-${cap}_0_`,
  );
const rms = (page: Page, ms = 600) =>
  page.evaluate(async (duration) => {
    const { master } = (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel;
    let peak = 0;
    const end = performance.now() + duration;
    while (performance.now() < end) {
      peak = Math.max(peak, master.level().rms);
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return peak;
  }, ms);

// Inspect the working preview player's events without substituting a synth.
async function mix(page: Page) {
  return page.evaluate(() => {
    const { transport } = (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel;
    const haps = transport.haps(0, 3);
    return {
      bpm: transport.get().bpm,
      tracks: [...new Set(haps.map((h) => h.track))].sort(),
      tune: haps.filter((h) => h.track === "mel").map((h) => h.begin),
      overrun: haps.some((h) => h.begin >= 2),
    };
  });
}
async function stopped(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () => (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel.transport.activeEditorId,
      ),
    )
    .toBeNull();
  // No notes from this take can ring across the editor or another comparison.
  await expect.poll(() => rms(page, 250), { timeout: 2200 }).toBeLessThan(0.0001);
}

test("C2 compares the student's ending with the original, keeps the choice private and saves only an adopted edit", async ({
  page,
}, info) => {
  const errors = watchErrors(page);
  await seedFirst(page, ["C2.S1 done"]);
  await useUiPrefs(page, { theme: "paper", motion: "off" });
  await page.goto("/capstone/C2");
  await editor(page, "C2");
  await setCode(page, "C2", ROOM);
  await expect(page.getByTestId("req-count")).toHaveText("7 of 7 met", { timeout: 45000 });
  const { sketchId } = await api<{ sketchId: string }>(page, "GET", "/capstones/C2");
  const history = async () =>
    (
      await api<{
        versions: {
          code: string;
          note: string | null;
          tutorAssisted: boolean;
          bpm: number;
          meter: string;
          version: number;
        }[];
      }>(page, "GET", `/sketches/${sketchId}`)
    ).versions.sort((a, b) => a.version - b.version);
  await expect.poll(async () => (await history()).at(-1)?.code).toBe(ROOM);
  const versions = await history();
  const checks = () => api(page, "GET", "/capstones/C2/check-history");
  const before = await checks();
  const name = "Try a second ending";
  const open = page.getByRole("button", { name });
  await open.click();
  const dialog = page.getByRole("dialog", { name });
  await expect(dialog).toContainText("Bars 7–8 · 4/4 · 96 BPM");
  await expect(dialog.getByRole("combobox", { name: "Part", exact: true })).toHaveValue("mel");
  const answer = dialog.getByLabel(/Write one bar from memory/);
  const A = dialog.getByRole("button", { name: /A · Current/ });
  const B = dialog.getByRole("button", { name: /B · Your/ });
  const adopt = dialog.getByRole("button", { name: "Use B in draft" });
  await expect(B).toBeDisabled();
  await answer.fill("e5 d5 c5 ~");
  await expect(dialog).toContainText("sounds the same");
  await expect(adopt).toBeDisabled();
  await dialog.getByRole("radio", { name: "Part alone" }).click();
  await A.click();
  await expect(dialog.getByRole("button", { name: "Stop A" })).toBeVisible({ timeout: 30000 });
  expect(await rms(page)).toBeGreaterThan(0.001);
  expect(await mix(page)).toEqual({
    bpm: 96,
    tracks: ["mel"],
    tune: [0, 0.375, 0.5, 0.75, 1, 1.25, 1.5],
    overrun: false,
  });
  const bar = "g5 [e5 d5] c5 ~";
  await answer.fill(bar);
  await B.click();
  await expect(dialog.getByRole("button", { name: "Stop B" })).toBeVisible();
  expect(await rms(page)).toBeGreaterThan(0.001);
  expect(await mix(page)).toEqual({
    bpm: 96,
    tracks: ["mel"],
    tune: [0, 0.375, 0.5, 0.75, 1, 1.25, 1.375, 1.5],
    overrun: false,
  });
  await dialog.getByRole("radio", { name: "Backing only" }).click();
  await stopped(page);
  await dialog.getByRole("button", { name: "Hear the backing" }).click();
  await expect(dialog.getByRole("button", { name: "Stop backing" })).toBeVisible();
  expect(await rms(page)).toBeGreaterThan(0.001);
  expect(await mix(page)).toEqual({
    bpm: 96,
    tracks: ["bass", "chords", "hats", "kick", "snare"],
    tune: [],
    overrun: false,
  });
  await dialog.getByText("Why keep this one?").click();
  const note = dialog.getByLabel(/private to this browser/);
  const why = "I like hearing the leap echoed.";
  await note.fill(why);
  await dialog.getByRole("button", { name: "Keep A" }).click();
  await expect(dialog).toBeHidden();
  await stopped(page);
  expect(await read(page)).toBe(ROOM);
  expect(await history()).toEqual(versions);
  await open.click();
  await expect(answer).toHaveValue("");
  await dialog.getByText("Why keep this one?").click();
  await expect(note).toHaveValue(why);
  await answer.fill(bar);
  await expect(adopt).toBeEnabled();
  await page.screenshot({ path: info.outputPath("comparison.png") });
  await adopt.click();
  const changed = ROOM.replace("e5 d5 c5 ~", bar);
  await expect.poll(() => read(page)).toBe(changed);
  await expect
    .poll(async () => (await history()).at(-1))
    .toMatchObject({ code: changed, tutorAssisted: false, note: null, meter: "4/4", bpm: 96 });
  expect((await history()).at(-2)?.code).toBe(ROOM);
  await page.getByRole("button", { name: "Undo variation" }).click();
  await expect.poll(() => read(page)).toBe(ROOM);
  await expect.poll(async () => (await history()).at(-1)?.code).toBe(ROOM);
  expect(await history()).toHaveLength(versions.length + 2);
  expect(await checks()).toEqual(before);
  expect(errors).toEqual([]);
});

test("C4 changes a single written scale step and identifies the return of that verse", async ({
  page,
}, info) => {
  const errors = watchErrors(page);
  await seedFirst(page, ["C4 open", "C4 ready"]);
  await useUiPrefs(page, { theme: "bark", motion: "off" });
  await page.goto("/capstone/C4");
  await page.getByRole("button", { name: "Start session 1 of 2" }).click();
  const name = "Change one pitch";
  const change = page.getByRole("button", { name });
  // The eight-bar starter has this control too. Let it load before replacing the music,
  // then wait for the sixteen-bar draft's actual form before choosing a pitch.
  await expect(change).toBeVisible({ timeout: 45_000 });
  await setCode(page, "C4", C4_VERSE);
  await expect(page.getByTestId("form-letters")).toHaveText("A B A B", { timeout: 45_000 });
  await change.click();
  const dialog = page.getByRole("dialog", { name });
  await expect(dialog).toContainText("Bars 1–2 · 4/4 · 76 BPM");
  await expect(dialog).toContainText("also changes bar 9");
  const answer = dialog.getByLabel(/Try one new pitch/);
  await answer.fill("1 2");
  await expect(dialog.getByRole("button", { name: "Use B in draft" })).toBeDisabled();
  await answer.fill("2");
  await dialog.getByRole("button", { name: /B · Your/ }).click();
  await expect(dialog.getByRole("button", { name: "Stop B" })).toBeVisible({ timeout: 30000 });
  expect(await rms(page)).toBeGreaterThan(0.001);
  await page.screenshot({ path: info.outputPath("pitch.png") });
  await dialog.getByRole("button", { name: "Use B in draft" }).click();
  const chosen = C4_VERSE.replace("[4 ~ 2 ~]", "[2 ~ 2 ~]");
  await expect.poll(() => read(page, "C4")).toBe(chosen);
  await stopped(page);
  await expect
    .poll(async () => {
      const state = await api<{ sketchId: string | null }>(page, "GET", "/capstones/C4");
      if (!state.sketchId) return null;
      const saved = await api<{ versions: { code: string; version: number }[] }>(
        page,
        "GET",
        `/sketches/${state.sketchId}`,
      );
      return saved.versions.sort((a, b) => a.version - b.version).at(-1)?.code;
    })
    .toBe(chosen);
  await page.reload();
  await editor(page, "C4");
  expect(await read(page, "C4")).toBe(chosen);
  expect(errors).toEqual([]);
});
