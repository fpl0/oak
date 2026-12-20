import { expect, stepIs, test } from "./support.ts";
import { noOverflow } from "./w3support.ts";

test("the melody keeps its own reading line and gains no chord overlay", async ({ page }) => {
  await page.goto("/learn/U04.L04?preview=true&step=S1");
  await stepIs(page, "S1");
  const roll = page.getByTestId("piano-roll");
  const melody = roll.getByRole("list", { name: "Melody degrees" });
  await expect(melody.getByRole("listitem")).toHaveCount(8);
  await expect(roll.locator(".oak-degree-stacks")).toHaveCount(0);
  await expect(roll.getByTestId("roll-canvas")).toHaveAttribute("data-notes", "8");
});

test("simultaneous notes have readable degrees, separate from the backing", async ({ page }) => {
  await page.setViewportSize({ width: 1376, height: 900 });
  await page.goto("/learn/U05.L01?preview=true&step=S3");
  await stepIs(page, "S3");
  const roll = page.getByTestId("piano-roll");
  const canvas = roll.getByTestId("roll-canvas");
  await expect(canvas).toBeVisible();
  const notes = await canvas.getAttribute("data-notes");
  if (!notes) throw new Error("Missing roll");
  const line = roll.getByRole("list", { name: "Chord degrees, low to high" });
  const stacks = line.getByRole("listitem");
  const cells = line.locator(".oak-degree-note");
  await expect(stacks).toHaveCount(4, { timeout: 5000 });
  await expect(cells).toHaveCount(12);
  const degrees = await cells.allTextContents();
  await expect(stacks.first()).toContainText("Bar 1, beat 1. Degrees");
  await expect(roll.getByRole("list", { name: "Melody degrees" })).toHaveCount(0);
  await expect(line.locator("[aria-live]")).toHaveCount(0);
  const play = page.getByTestId("play-toggle");
  await play.click();
  const active = line.locator("[aria-current=true] [data-playing]");
  await expect(active).toHaveCount(3);
  const mute = page.getByTestId("mute-chords");
  await mute.press("Enter");
  await expect(line).toHaveAccessibleName(/muted/);
  await expect(active).toHaveCount(0);
  await mute.press("Enter");
  await expect(active).toHaveCount(3);
  for (const [width, height] of [
    [1376, 900],
    [1024, 768],
    [760, 720],
    [1376, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await noOverflow(page);
    await canvas.scrollIntoViewIfNeeded();
    await expect(canvas).toHaveAttribute("data-notes", notes);
    await expect
      .poll(() =>
        cells.evaluateAll((items) => {
          const plot = items[0]?.closest(".oak-roll")?.querySelector("canvas")?.getBoundingClientRect();
          if (!plot || items.length !== 12) return false;
          const boxes = items.map((x) => x.getBoundingClientRect());
          return items.every((cell, i) => {
            const r = boxes[i];
            if (!r) return false;
            return (
              r.left >= plot.left &&
              r.right <= plot.right + 0.5 &&
              r.top >= plot.top &&
              r.bottom <= plot.bottom + 0.5 &&
              cell.scrollWidth <= cell.clientWidth + 1 &&
              parseFloat(getComputedStyle(cell).fontSize) >= 16 &&
              boxes.every(
                (other, j) =>
                  i === j ||
                  r.right <= other.left ||
                  other.right <= r.left ||
                  r.top >= other.bottom ||
                  other.top >= r.bottom,
              )
            );
          });
        }),
      )
      .toBe(true);
    await expect(active).toHaveCount(3);
  }
  await play.click();
  await expect(active).toHaveCount(0);
  const cell = cells.first();
  const id = await cell.getAttribute("data-note");
  const box = await cell.boundingBox();
  if (!id || !box) throw new Error("Missing first degree");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(roll).toHaveAttribute("data-selected", id);
  const edge = cells.nth(1);
  const second = await edge.getAttribute("data-note");
  const next = await edge.boundingBox();
  if (!second || !next) throw new Error("Missing second label");
  await page.mouse.click(next.x + 2, next.y + 2);
  await expect(roll).toHaveAttribute("data-selected", second);
  await roll.getByRole("button", { name: "Notes table" }).press("Enter");
  await expect(line).toHaveCount(0);
  const table = roll.getByTestId("notes-table");
  await expect(table).toBeVisible();
  const rows = table.getByRole("row").filter({ hasText: "chords" });
  await expect(rows).toHaveCount(12);
  const index = await table.getByRole("columnheader").allTextContents();
  expect(index).toContain("Degree");
  const values = await rows.evaluateAll(
    (items, j) => items.map((x) => x.querySelectorAll("td")[j]?.textContent),
    index.indexOf("Degree"),
  );
  expect(degrees).toEqual(values);
  const buttons = table.getByRole("button");
  await buttons.first().press("ArrowDown");
  await expect(buttons.nth(1)).toBeFocused();
  await buttons.nth(1).press("Home");
  await expect(buttons.first()).toBeFocused();
});
