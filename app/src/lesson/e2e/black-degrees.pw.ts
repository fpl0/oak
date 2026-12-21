import { expect, setCode, stepIs, test } from "./support.ts";
import { noOverflow, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("the keyboard fits all seven degrees on the flat and sharp lesson screens", async ({ page }, info) => {
  await seed(page, "after U03.L08");
  for (const [lesson, step] of [
    ["U03.L06", "S2"],
    ["U03.L07", "S5"],
  ] as const) {
    await page.setViewportSize({ width: 1376, height: 900 });
    await page.goto(`/learn/${lesson}?step=${step}`);
    await stepIs(page, step);
    const keyboard = page.getByTestId("keyboard");
    const staff = page.getByTestId("staff-view");
    const flat = lesson === "U03.L07";
    if (flat) {
      await setCode(page, 'setcpm(80/4)\nmel: note("c5 ab4 bb4 eb4 c5 ~ ~ ~").s("sine")');
      await expect(staff.locator('g[data-oak-events*="|68|"]').first()).toBeVisible();
    }
    const key = keyboard.locator(flat ? '[data-midi="63"]' : '[data-midi="66"]');
    await expect(key.locator("text")).toBeVisible();
    if (flat) await expect(key.locator("text")).toHaveText("1");
    for (const [width, height] of [
      [1376, 900],
      [1024, 768],
      [760, 720],
    ] as const) {
      await page.setViewportSize({ width, height });
      await keyboard.scrollIntoViewIfNeeded();
      await expect
        .poll(() =>
          keyboard.evaluate((el) => {
            const seen = new Set<string>();
            const bounds = el.getBoundingClientRect();
            for (const dot of el.querySelectorAll("circle")) {
              const key = dot.parentElement;
              const rect = key?.querySelector("rect")?.getBoundingClientRect();
              const label = key?.querySelector("text:not([data-octave-label])");
              if (!label?.textContent || !rect) return false;
              const box = label.getBoundingClientRect();
              // Octave-C keys stack `C4` above the dot and degree, so the dot sits in the font's top leading above
              // the numeral glyph without overlapping the rendered digit.
              const capTop = key?.querySelector("[data-octave-label]")
                ? box.top + box.height * 0.25
                : box.top;
              if (
                box.left < rect.left ||
                box.right > rect.right ||
                box.bottom > rect.bottom ||
                dot.getBoundingClientRect().bottom >= capTop ||
                !key?.getAttribute("aria-label")?.endsWith(`degree ${label.textContent}`) ||
                parseFloat(getComputedStyle(label).fontSize) < 11
              )
                return false;
              seen.add(label.textContent);
            }
            return seen.size === 7 && el.scrollWidth <= bounds.width + 1;
          }),
        )
        .toBe(true);
      await noOverflow(page);
      await keyboard.screenshot({ path: info.outputPath(`${lesson}-keys-${width}.png`) });
    }
    if (!flat) continue;
    await staff.locator('g[data-oak-events*="|68|"]').first().click();
    await expect(staff.locator(".oak-selected").first()).toBeVisible();
    const play = page.getByTestId("play-toggle");
    const feedback = page.getByTestId("feedback-panel");
    await expect(feedback).toContainText("Press Play");
    await play.click();
    await expect(feedback).not.toContainText("Press Play");
    await expect(feedback).toContainText("Playing your code");
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const active = document.querySelectorAll(".oak-staff-host g.oak-playing[data-oak-events]");
            const key = document.querySelector('.oak-key[data-midi="63"][data-lit] text');
            return (
              active.length === 1 &&
              active[0]?.getAttribute("data-oak-events")?.includes("|63|") &&
              key?.textContent === "1" &&
              !document.querySelector(".oak-staff-host .oak-selected")
            );
          }),
        { intervals: [50], timeout: 12_000 },
      )
      .toBe(true);
    await play.click();
    await expect(staff.locator(".oak-selected").first()).toBeVisible();
    await expect(feedback).not.toContainText("Press Play");
    await setCode(page, 'setcpm(80/4)\nmel: note("eb4 f4 g4 ab4").s("sine")');
    await expect(feedback).toContainText("Press Play");
  }
});
