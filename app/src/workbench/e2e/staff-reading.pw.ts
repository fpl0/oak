import { expect, test } from "@playwright/test";

test("the middle of a stemmed note and the area beside its head select the correct event", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/?example=degrees-d");
  const staff = page.getByTestId("staff-view");
  await expect(staff).toHaveAttribute("data-status", "ready", { timeout: 35_000 });
  const notes = staff.locator("g[data-oak-events]");
  const roll = page.getByTestId("piano-roll");
  for (const [i, head] of [
    [1, false],
    [2, true],
  ] as const) {
    const note = notes.nth(i);
    const event = await note.getAttribute("data-oak-events");
    const box = await (head ? note.locator(".abcjs-notehead").first() : note).boundingBox();
    if (!box || !event) throw Error("No measured note");
    const x = box.x + box.width / 2 + (head ? 10 : 0);
    const y = box.y + box.height / 2;
    expect(
      await page.evaluate(
        ({ x, y }) =>
          document.elementFromPoint(x, y)?.closest("[data-oak-events]")?.getAttribute("data-oak-events"),
        { x, y },
      ),
    ).toBe(event);
    if (head) await page.mouse.click(x, y);
    else await note.click({ timeout: 3000 });
    await expect(roll).toHaveAttribute("data-selected", event);
    await expect(note).toHaveClass(/oak-selected/);
  }
});
