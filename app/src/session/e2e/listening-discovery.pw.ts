import type { ListeningRecall, ListeningTake } from "@oak/api";
import { expect, type Page, test } from "@playwright/test";
import { studies } from "../../listen/studies.ts";
import { expectNoOverflow } from "./support.ts";

async function open(page: Page, saved: boolean) {
  await page.routeWebSocket(/.*/, () => {});
  const day = "2026-03-10";
  const record: ListeningRecall = {
    unit: "U01.L08",
    lastDay: day,
    nextDay: "2026-03-11",
    level: 0,
    result: "retry",
  };
  const history: ListeningRecall[] = [
    record,
    { ...record, unit: "U01", result: "guided" },
    { ...record, unit: "U02", take: 0 },
    { ...record, unit: "A1", take: 1, result: "independent" },
  ];
  const take: ListeningTake = { unit: "A1", take: 1, firstDay: day, matchedDay: day, result: "independent" };
  const takes: ListeningTake[] = [
    take,
    { ...take, take: 0, result: "guided" },
    { ...take, unit: "U02", take: 0, result: "retry", matchedDay: null },
  ];
  await page.route("**/api/listening/recall", (route) =>
    route.fulfill({ json: { items: saved ? history : [] } }),
  );
  await page.route("**/api/listening/takes", (route) =>
    route.fulfill({ json: { items: saved ? takes : [] } }),
  );
  await page.goto("/practice");
  await page.getByRole("button", { name: "Open listening room" }).click({ timeout: 30000 });
  const room = page.getByRole("dialog", { name: "Listening room" });
  const picker = room.getByRole("combobox", { name: "Choose a challenge" });
  const choose = (mode: string) => room.getByRole("radio", { name: mode });
  const value = (unit: string) => String(studies.findIndex((study) => study.unit === unit));
  return { room, picker, choose, value };
}

test("all studies stay open by keyboard with saved work identified separately for each mode", async ({
  page,
}) => {
  const { room, picker, choose, value } = await open(page, true);
  await expect(picker.locator("option")).toHaveCount(studies.length);
  await expect(picker).toHaveAccessibleDescription(/Rebuild result saved.*Comparison answers aren’t saved/);
  await picker.selectOption(value("U01.L08"));
  await expect(picker).toHaveAccessibleDescription(/Unit 1 · Lesson 8/);
  await choose("Compare takes").press("ArrowRight");
  await expect(choose("Rebuild by ear")).toBeFocused();
  await expect(picker).toHaveValue(value("U01.L08"));
  await expect(picker).toHaveAccessibleDescription(/Try again.*2 of 40/);
  await expect(picker.locator('optgroup[label="Core · Tried"] option:checked')).toHaveCount(1);
  await picker.selectOption(value("U01"));
  await expect(picker).toHaveAccessibleDescription(/Matched with help/);
  await room.getByRole("button", { name: "Next without a saved result" }).press("Enter");
  await expect(picker).toBeFocused();
  await expect(picker).toHaveValue(value("U02"));
  await expect(picker).toHaveAccessibleDescription(/No saved result yet/);
  await choose("Write by ear").click();
  await expect(picker).toHaveAccessibleDescription(/Try again.*2 of 40/);
  await picker.selectOption(value("A1"));
  await expect(picker).toHaveAccessibleDescription(
    /Arrangement & Sound · A1.*2 of 6 takes matched, 1 with help/,
  );
  await expect(picker.locator("option")).toHaveCount(studies.length);
  await expect(
    picker.locator('optgroup[label="Arrangement & Sound · Matched takes"] option:checked'),
  ).toHaveCount(1);
  await room.getByRole("button", { name: "Next without a saved result" }).press("Space");
  await expect(picker).toHaveValue(value("A2"));
  await expect(picker).toBeFocused();
  await expectNoOverflow(page);
});

test("the first visit keeps the original study order and accessible guidance at phone width", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const { room, picker, choose, value } = await open(page, false);
  await expect(picker).toHaveAccessibleDescription(/40 studies are optional.*current unit/);
  await expect(picker.locator("optgroup")).toHaveCount(4);
  expect(
    await picker
      .locator("option")
      .evaluateAll((nodes) => nodes.map((node) => Number((node as HTMLOptionElement).value))),
  ).toEqual(studies.map((_, i) => i));
  const controls = room.getByRole("radiogroup", { name: "Listening exercise" });
  expect(await controls.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  await picker.press("j");
  await expect(picker).toHaveValue(value("J1"));
  await choose("Compare takes").press("End");
  await expect(choose("Write by ear")).toBeFocused();
  await expect(picker).toHaveAccessibleDescription(/0 of 40/);
  await expect(room.getByRole("button", { name: "Next without a saved result" })).toHaveCount(0);
  await expectNoOverflow(page);
  expect(await room.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
});
