import { expect, test } from "@playwright/test";
import { api, rms, WB } from "./helpers.ts";

test("bring a practice reply into an edited first melody without replacing the sketch", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  expect((await api(page, "POST", "/dev/seed", { point: "fresh" })).status).toBe(200);
  const prior = await api<{ value: unknown }>(page, "GET", "/settings/tutor");
  expect(
    (
      await api(page, "PUT", "/settings/tutor", {
        value: { backend: "off", softMonthlyUsd: 25, softWarnedMonth: null },
      })
    ).status,
  ).toBe(200);
  try {
    await page.goto("/studio");
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await button("Try four notes").click({ timeout: 30000 });
    await expect(page.locator(`${WB}[data-analysis=ready]`)).toBeVisible({ timeout: 60000 });
    const url = page.url();
    const changes: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (
        request.method() !== "GET" &&
        /^\/api\/(?:sketches$|tutor|progress|unlocks|lessons|listening)/.test(path)
      )
        changes.push(path);
    });
    const editor = page.locator(".cm-content");
    await button("Select g4").click();
    await page.keyboard.insertText("c4");
    await expect(editor).toContainText("c4 d4 e4 c4");
    await page.getByTestId("play-toggle").click();
    await expect(page.getByTestId("save-state")).toContainText("Saved v2", { timeout: 20000 });
    await page.getByTestId("play-toggle").click();
    // Leave an unsaved percussion line in the editor before the detour.
    const beat = 'drums: s("bd hh ~ hh")';
    await editor.click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.insertText(`\n${beat}`);
    await button("Band and timing").click();
    const practice = button("Quick ear practice");
    await practice.click();
    const drawer = page.getByRole("dialog", { name: "Quick ear practice" });
    const ear = (name: string) => drawer.getByRole("button", { name, exact: true });
    await ear("Write by ear").click();
    await ear("Hear new loop").click();
    await expect(ear("Replay loop")).toBeVisible({ timeout: 15000 });
    const draft = drawer.getByRole("textbox", { name: "Your Strudel line" });
    // Either random direction is a legal first try. Check again if we heard the lower loop.
    for (const note of ["c5", "d4"]) {
      await draft.fill(`mel: note("g4 ${note} g4 ~").s("piano")`);
      await ear("Play mine").click();
      await expect(ear("Add my line as bar 2")).toBeVisible({ timeout: 15000 });
      await ear("Check by ear").click();
      await expect(drawer.getByRole("status").last()).toContainText(/match|beat/i);
      if (await ear("Write a reply").isVisible()) break;
    }
    await ear("Write a reply").click();
    const reply = 'mel: note("g4 c5 e4 ~").s("piano")';
    await drawer.getByRole("textbox", { name: "Your reply" }).fill(reply);
    await ear("Play both").click();
    const add = ear("Add my reply as bar 2");
    await expect(add).toBeVisible({ timeout: 15000 });
    await ear("What changed?").click();
    await expect(ear("Save both lines in a new sketch")).toBeVisible();
    await expect(editor).not.toContainText(".slow(2)");
    await add.click();
    await expect(drawer).toBeHidden();
    await expect(editor).toBeFocused();
    const pair = 'mel: note("c4 d4 e4 c4 g4 c5 e4 ~").s("piano").slow(2)';
    const length = page.getByRole("combobox", { name: "Length", exact: true });
    await expect(editor).toContainText(pair);
    await expect(editor).toContainText(beat);
    await expect(length).toHaveValue("2");
    await page.keyboard.press("ControlOrMeta+z");
    await expect(editor).not.toContainText(".slow(2)");
    await expect(editor).toContainText(beat);
    await expect(length).toHaveValue("1");
    await page.keyboard.press("ControlOrMeta+Shift+z");
    await expect(editor).toContainText(pair);
    await expect(length).toHaveValue("2");
    // The drawer can still replay the draft. It cannot replace an existing second bar.
    await practice.click();
    await expect(drawer.getByRole("textbox", { name: "Your reply" })).toHaveValue(reply);
    await expect(add).toHaveCount(0);
    await ear("Close").click();
    await button("Select bar 2").click();
    await page.keyboard.insertText(reply);
    await expect(editor).toContainText('c4 d4 e4 c4 mel: note("g4');
    await button("Use just the notes").click();
    await expect(editor).toContainText(pair);
    await page.getByTestId("play-toggle").click();
    await expect(page.getByTestId("bar-counter")).toHaveText(/^(?:2\.|Bar 2 )/, { timeout: 12000 });
    expect(await rms(page, 850)).toBeGreaterThan(0.001);
    await page.getByTestId("play-toggle").click();
    await expect(page.getByTestId("save-state")).toContainText("Saved v3");
    await page.reload();
    await expect(editor).toContainText(pair, { timeout: 30000 });
    await expect(editor).toContainText(beat);
    await expect(page).toHaveURL(url);
    expect(changes).toEqual([]);
  } finally {
    if (prior.body?.value) await api(page, "PUT", "/settings/tutor", { value: prior.body.value });
  }
});
