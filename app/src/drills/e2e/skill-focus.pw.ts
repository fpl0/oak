import { expect, test } from "@playwright/test";
import { useUiPrefs } from "../../../../e2e/support/ui.ts";
import { stack } from "./playwright.config.ts";

test("follow a skill from the Oak, write answers by keyboard and resume a fresh topic set", async ({
  page,
}) => {
  test.setTimeout(125000);
  const headers = { "X-Oak": "1", Origin: stack.baseURL, "Content-Type": "application/json" };
  const res = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
    headers,
    data: { point: "J1.L03 next" },
  });
  expect(res.ok(), await res.text()).toBe(true);
  await page.routeWebSocket(/.*/, () => {});
  await useUiPrefs(page, { theme: "paper" });
  await page.goto("/oak?view=tree&leaf=S08");
  const link = page.getByTestId("practise-this");
  await expect(link).toHaveAttribute("href", /practice\/fam.key.scale-spell\?skill=S08/, { timeout: 30000 });
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/practice\/fam.key.scale-spell\?skill=S08/, { timeout: 30000 });
  await expect(page.getByRole("heading", { name: "Melodic minor", exact: true })).toBeVisible({
    timeout: 30000,
  });
  await expect(page.getByTestId("start-set")).toBeFocused({ timeout: 30000 });
  await page.keyboard.press("Enter");
  const counter = page.getByTestId("trial-counter");
  const prompt = page.getByTestId("trial-prompt");
  let own = 0;
  for (let i = 1; i <= 4; i++) {
    await expect(counter).toHaveText(`Trial ${i} of 4`, { timeout: 30000 });
    const text = (await prompt.textContent()) ?? "";
    expect(text).toContain("Spell");
    if (text.includes("melodic minor")) own++;
    if (i === 2) {
      await page.reload();
      await expect(counter).toHaveText("Trial 2 of 4", { timeout: 30000 });
      await expect(prompt).toHaveText(text);
    }
    const box = page.getByTestId("drill-runner").getByRole("textbox");
    await expect(box).toBeFocused();
    await page.keyboard.type("A B C D E F# G#");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("trial-feedback")).toBeVisible();
    await page.keyboard.press("Enter");
  }
  expect(own).toBe(2);
  await expect(page.getByTestId("set-summary")).toBeVisible();
  const back = page.getByRole("link", { name: /Back to the Oak/ });
  await expect(back).toBeVisible();
  await back.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/oak\?.*leaf=S08/);
});
