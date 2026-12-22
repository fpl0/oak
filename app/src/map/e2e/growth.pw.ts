import { expect, test } from "@playwright/test";
import { stack } from "./playwright.config.ts";

test("a written lesson later in an open branch is waiting for its turn", async ({ page }) => {
  const headers = { "X-Oak": "1", Origin: stack.baseURL };
  const backup = await page.request.get(`${stack.apiURL}/api/backup/export?audio=0`, { headers });
  expect(backup.ok()).toBe(true);
  const snapshot = await backup.body();
  try {
    const seed = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
      headers,
      data: { point: "after U13.CP" },
    });
    expect(seed.ok()).toBe(true);
    await page.routeWebSocket(/.*/, () => {});
    await page.goto("/oak?view=tree&leaf=J01");
    const panel = page.getByTestId("oak-panel");
    await expect(panel.getByTestId("leaf-branch")).toContainText("Jazz Harmony is open", { timeout: 20000 });
    await expect(panel).not.toContainText("still being written", { timeout: 1000 });
    await expect(panel).toContainText("not open yet");
    await expect(panel.getByTestId("practise-this")).toHaveCount(0);
    await page.goto("/oak?view=tree&leaf=R04");
    await expect(panel.getByTestId("oak-evidence")).toContainText("Estimated score");
    await expect(panel).toContainText("strength can fade between reviews");
    await page.goto("/oak?view=tree&leaf=N08");
    await expect(panel.getByTestId("practise-this")).toHaveAttribute("href", /fam\.rhy\.read\?skill=N08/);
    await page.goto("/oak?view=tree&leaf=B03");
    // Foundation added `approach` (skill `B03/approach`, U08.L03) directly to `fam.mel.nct`.
    await expect(panel.getByTestId("practise-this")).toHaveAttribute("href", /fam\.mel\.nct\?skill=B03/);
  } finally {
    const confirm = await page.request.post(`${stack.apiURL}/api/confirm`, {
      headers,
      data: { action: "backup.import", target: "*" },
    });
    expect(confirm.ok()).toBe(true);
    const { nonce } = (await confirm.json()) as { nonce: string };
    const restored = await page.request.post(`${stack.apiURL}/api/backup/import`, {
      headers: {
        ...headers,
        "content-type": "application/octet-stream",
        "x-oak-confirm": nonce,
      },
      data: snapshot,
    });
    expect(restored.ok(), await restored.text()).toBe(true);
  }
});
