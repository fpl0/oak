import type { ListeningRecall } from "@oak/api";
import { expect, test } from "@playwright/test";
import { api, expectNoOverflow } from "./support.ts";

test("a guided match and another from blank both survive a new visit without an extra review", async ({
  page,
  request,
}, info) => {
  test.setTimeout(135000);
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 900, height: 760 });
  const room = page.getByRole("dialog", { name: "Listening room" });
  const button = (name: string) => room.getByRole("button", { name, exact: true });
  const editor = room.locator(".cm-content");
  const open = async () => {
    await page.goto("/practice");
    await page.getByRole("button", { name: "Open listening room" }).click();
    await room.getByRole("radio", { name: "Write by ear" }).click();
    await room.getByLabel("Choose a challenge").selectOption({ label: "Unit 14 · A light over E" });
  };
  const submit = async (line: string) => {
    await button("Hear the part").click();
    await expect(button("Hear the part")).toBeVisible({ timeout: 20000 });
    await editor.focus();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(`note("${line}").s("marimba")`);
    await button("Play mine").click();
    await expect(button("Check my part")).toBeEnabled({ timeout: 20000 });
    const check = page.waitForResponse(
      (r) => r.request().method() === "POST" && r.url().endsWith("/api/listening/recall"),
    );
    await button("Check my part").click();
    expect((await check).ok()).toBe(true);
    await expect(room).toContainText("First match");
  };
  const schedule = async () =>
    (await api<{ items: ListeningRecall[] }>(request, "GET", "/api/listening/recall")).items.filter(
      (r) => r.unit === "U14" && r.take !== undefined,
    );

  await open();
  await expect(room).toContainText("Take 1 ·");
  await button("Get a hint").click();
  await submit("<[e4 ~ g4 b4] [c#5 ~ b4 g4]>");
  const due = await schedule();
  expect(due).toMatchObject([{ take: 0, setup: "starter", supports: ["tip"], result: "guided" }]);

  await button("New take from blank").click();
  await expect(editor).toHaveText("");
  await submit("<[b4 [g4 a4] e4 ~] [d5 [c#5 b4] a4 ~]>");
  await expect(room).toContainText("Blank editor");
  expect(await schedule()).toEqual(due);
  await page.goto("/progress");
  const card = page.getByTestId("writing-progress");
  const entry = card
    .locator("div")
    .filter({ has: page.getByRole("heading", { name: "A light over E", includeHidden: true }) })
    .last();
  await expect(entry).toHaveCount(1);
  if (!(await entry.isVisible())) await card.getByText(/^Other exercises/).click();
  const first = entry.getByTestId("first-matches");
  await first.locator("summary").click();
  await expect(first).toContainText("First matches · 2 of 6 takes · 1 by ear");
  await expect(first).toContainText("Take 1 · Matched with help");
  await expect(first).toContainText("Starting line provided · Listening tip");
  await expect(first).toContainText("Take 2 · Matched by ear");
  await expect(first).toContainText("Blank editor · Full mix at the original speed");
  await expectNoOverflow(page);
  await entry.screenshot({ path: info.outputPath("first-matches.png") });

  // A separate tab has no unfinished draft of its own.
  const next = await page.context().newPage();
  await next.routeWebSocket(/.*/, () => {});
  await next.goto("/practice");
  await next.getByRole("button", { name: "Open listening room" }).click();
  const fresh = next.getByRole("dialog", { name: "Listening room" });
  await fresh.getByRole("radio", { name: "Write by ear" }).click();
  await fresh.getByLabel("Choose a challenge").selectOption({ label: "Unit 14 · A light over E" });
  await expect(fresh).toContainText("Take 3 ·");
  await next.close();
});
