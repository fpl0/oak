import { expect, test } from "./support.ts";
import { fakeMicSingingC, reseedFresh, seed, setQuiet } from "./w3support.ts";

test.use({ launchOptions: { args: fakeMicSingingC() } });
test.afterAll(async ({ request }) => {
  await reseedFresh(request);
});

test("four two-beat syllables leave the mic open for both bars at the announced tempo", async ({ page }) => {
  await seed(page, "U04.CP due");
  await setQuiet(page, false);
  await page.goto("/learn/U04.L04?step=S5");
  await expect(page.getByTestId("sing-how")).toContainText("96 BPM");
  const phase = page.getByTestId("sing-phase");
  await page.getByRole("button", { name: "Sing", exact: true }).click();
  await expect(phase).toHaveText("Sing now.", { timeout: 20_000 });
  const start = Date.now();
  await expect(phase).toHaveText(/^Done: \d of 4 in tune\./, { timeout: 10_000 });
  expect(Date.now() - start).toBeGreaterThan(4500);
});
