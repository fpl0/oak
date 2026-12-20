import { expect, stepIs, test } from "./support.ts";
import { noOverflow, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("the degree line follows the melody over its backing without hiding the notes", async ({
  page,
}, info) => {
  await seed(page, "after U03.L02");
  await page.setViewportSize({ width: 1376, height: 900 });
  await page.goto("/learn/U03.L03?step=S1");
  await stepIs(page, "S1");
  const roll = page.getByTestId("piano-roll");
  const canvas = roll.getByTestId("roll-canvas");
  const play = page.getByTestId("play-toggle");
  await expect(canvas).toBeVisible();
  const notes = Number(await canvas.getAttribute("data-notes"));
  expect(notes).toBeGreaterThan(20);
  const line = roll.getByRole("list", { name: "Melody degrees" });
  const cells = line.getByRole("listitem");
  const active = line.locator("[aria-current=true]");
  await expect(cells).toHaveCount(9);
  await expect(line.locator("[aria-live]")).toHaveCount(0);
  await play.click();
  await expect.poll(() => roll.getAttribute("data-active")).toBeTruthy();
  for (const [width, height] of [
    [1376, 900],
    [1024, 768],
    [760, 720],
  ] as const) {
    await page.setViewportSize({ width, height });
    await noOverflow(page);
    await canvas.scrollIntoViewIfNeeded();
    await expect(active).toHaveCount(1);
    await expect(canvas).toHaveAttribute("data-notes", String(notes));
    await expect
      .poll(() =>
        cells.evaluateAll((items) => {
          let right = 0;
          return (
            items.length === 9 &&
            items.every((item) => {
              const rect = item.getBoundingClientRect();
              const bounds = item.parentElement?.getBoundingClientRect();
              const fits =
                !!bounds &&
                rect.left >= right &&
                rect.right <= bounds.right + 0.5 &&
                item.scrollWidth <= item.clientWidth + 1;
              right = rect.right;
              return fits && parseFloat(getComputedStyle(item).fontSize) >= 16;
            })
          );
        }),
      )
      .toBe(true);
    await expect
      .poll(() =>
        active.first().evaluate((el) => {
          const current = el.closest('[data-testid="piano-roll"]')?.getAttribute("data-active")?.split(" ");
          return current?.includes(el.getAttribute("data-note") ?? "");
        }),
      )
      .toBe(true);
    await roll.screenshot({ path: info.outputPath(`degrees-${width}.png`) });
  }
  const mute = page.getByTestId("mute-mel");
  await mute.click();
  await expect(line).toHaveAttribute("data-muted", "true");
  await expect(active).toHaveCount(0);
  await mute.click();
  await expect(active).toHaveCount(1);
  await play.click();
  await expect(active).toHaveCount(0);
  await expect(cells).toHaveCount(9);
  await roll.getByRole("button", { name: "Notes table" }).click();
  const table = roll.getByTestId("notes-table");
  await expect(table.locator("tbody tr")).toHaveCount(notes);
  const expected = await table.evaluate((el) => {
    const columns = [...el.querySelectorAll("th")].map((h) => h.textContent);
    return [...el.querySelectorAll<HTMLTableRowElement>("tbody tr")]
      .map((row) => [...row.cells].map((cell) => cell.textContent))
      .filter((row) => row[columns.indexOf("Part")] === "mel")
      .map((row) => `Bar ${row[0]}, beat ${row[1]}, degree ${row[columns.indexOf("Degree")]}`);
  });
  expect(await cells.allTextContents()).toEqual(expected);
  const first = table.locator("tbody button").first();
  await first.focus();
  await first.press("ArrowDown");
  await expect(table.locator("tbody button").nth(1)).toBeFocused();
});

test("the melody keeps numbers and syllables together without duplicating a visible staff", async ({
  page,
}, info) => {
  await seed(page, "after U03.L10");
  await page.setViewportSize({ width: 1376, height: 900 });
  await page.goto("/learn/U03.L11?step=S2");
  await stepIs(page, "S2");
  const roll = page.getByTestId("piano-roll");
  const canvas = roll.getByTestId("roll-canvas");
  const staff = page.getByTestId("staff-view");
  const staffNotes = staff.locator("[data-oak-degree]");
  await expect(staffNotes.first()).toBeVisible();
  const total = await canvas.getAttribute("data-notes");
  const row = roll.locator(".oak-degree-line");
  const cells = row.locator("[data-note]");
  const namedList = roll.getByRole("list", { name: "Melody degrees" });
  await expect(row).toBeVisible({ timeout: 5000 });
  await expect(row).toHaveAttribute("aria-hidden", "true");
  await expect(namedList).toHaveCount(0);
  await expect(roll.getByTestId("scale-guide")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Code and degrees" })).toHaveCount(0);
  await expect(row).not.toHaveAttribute("data-grouped", "true");
  const names = await staffNotes.evaluateAll((items) =>
    items.map((item) => [item.getAttribute("data-oak-events"), item.getAttribute("aria-label")]),
  );
  const melody = await cells.evaluateAll((items) =>
    items.map((item) => [
      item.getAttribute("data-note"),
      item.querySelector(".oak-degree-number")?.textContent,
      item.querySelector(".oak-degree-syllable")?.textContent?.trim(),
    ]),
  );
  expect(melody.length).toBeGreaterThan(16);
  for (const [id, degree, syllable] of melody) {
    const staffLabel = names.find(([events]) => events?.split(" ").includes(id ?? ""))?.[1];
    expect(staffLabel).toBeDefined();
    expect(staffLabel?.includes(`degree ${degree}, ${syllable}`)).toBe(true);
  }
  await page.getByTestId("play-toggle").click();
  for (const [width, height] of [
    [1376, 900],
    [1024, 768],
    [760, 720],
  ] as const) {
    await page.setViewportSize({ width, height });
    await noOverflow(page);
    if (width < 1376) {
      await expect(staff).toHaveCount(0);
      await expect(namedList).toBeVisible();
      await expect(row).toHaveAttribute("data-grouped", "true");
      await expect(row.locator(".oak-degree-bar")).toHaveCount(8);
    }
    await row.scrollIntoViewIfNeeded();
    await expect(cells).toHaveCount(melody.length);
    await expect(canvas).toHaveAttribute("data-notes", total ?? "");
    await expect(row.locator("[aria-live], [tabindex]")).toHaveCount(0);
    await expect
      .poll(() =>
        cells.evaluateAll((items) => {
          const prior: DOMRect[] = [];
          return items.every((item) => {
            const bounds = item.getBoundingClientRect();
            const overlap = prior.some(
              (r) =>
                r.left < bounds.right &&
                bounds.left < r.right &&
                r.top < bounds.bottom &&
                bounds.top < r.bottom,
            );
            prior.push(bounds);
            const num = item.querySelector(".oak-degree-number");
            const syllable = item.querySelector(".oak-degree-syllable");
            return (
              !overlap &&
              item.scrollWidth <= item.clientWidth + 1 &&
              !!num &&
              parseFloat(getComputedStyle(num).fontSize) >= 16 &&
              !!syllable &&
              parseFloat(getComputedStyle(syllable).fontSize) >= 13
            );
          });
        }),
      )
      .toBe(true);
    await expect
      .poll(() =>
        roll.evaluate((el) => {
          const selected = el.querySelector(".oak-degree-line [aria-current=true]");
          return el
            .getAttribute("data-active")
            ?.split(" ")
            .includes(selected?.getAttribute("data-note") ?? "");
        }),
      )
      .toBe(true);
    await page.screenshot({ path: info.outputPath(`paired-${width}.png`) });
  }
  await page.getByTestId("play-toggle").click();
  await expect(row.locator("[aria-current=true]")).toHaveCount(0);
  await page.getByTestId("tab-staff").click();
  await expect(staffNotes.first()).toBeVisible();
  await expect(row).toHaveCount(0);
  await page.getByTestId("tab-both").click();
  await expect(row).toBeVisible();
  await expect(namedList).toHaveCount(0);
  await expect(staffNotes.first()).toBeVisible();
  // The neighbouring listen step starts by ear. Only showing the code reveals the labels.
  await page.setViewportSize({ width: 1376, height: 900 });
  await page.goto("/learn/U03.L11?step=S1");
  await stepIs(page, "S1");
  await expect(row).toHaveCount(0);
  await expect(namedList).toHaveCount(0);
  await page.getByRole("button", { name: "Show Strudel" }).click();
  await expect(namedList).toBeVisible();
  await expect(row.locator(".oak-degree-syllable").first()).toBeVisible();
  await page.getByRole("button", { name: "Listen without looking" }).click();
  await expect(row).toHaveCount(0);
  await expect(namedList).toHaveCount(0);
});
