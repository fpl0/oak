// The first label reveal, linked keyboard controls, hidden ear tasks and shorter scales.
import { expect, setCode, snapshot, stepIs, test } from "./support.ts";
import { noOverflow, onScreen, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => {
  await reseedFresh(request);
});

test("code, degree and pitch follow the learner's visible line and stay out of hidden tasks", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await seed(page, "after U02.CP");
  await page.goto("/learn/U03.L02?step=S1");
  await stepIs(page, "S1");
  await expect(page.getByTestId("feature-moment")).toHaveAttribute("data-on", "1");
  const guide = page.getByTestId("scale-guide");
  const toggle = page.getByRole("button", { name: "Code and degrees" });
  await expect(guide).toContainText('n("0")');
  await expect(guide).toContainText("degree 1");
  await expect(guide).toContainText("C4");
  await noOverflow(page);
  await onScreen(page, "continue");
  const next = guide.getByRole("button", { name: "Next scale note" });
  await next.focus();
  await next.press("Enter");
  await expect(next).toBeFocused();
  await expect(guide).toContainText('n("2")');
  await expect(guide).toContainText("degree 3");
  await expect(guide).toContainText("E4");
  await guide.getByRole("button", { name: "Hear E4" }).click();
  await page.getByTestId("piano-roll").screenshot({ path: info.outputPath("first-degree.png") });
  await toggle.click();
  await expect(guide).toHaveCount(0);
  await toggle.click();
  await expect(guide).toContainText("E4");
  await page.getByRole("button", { name: "Notes table" }).click();
  const table = page.getByTestId("notes-table");
  await expect(table.getByRole("columnheader", { name: "Strudel n step" })).toBeVisible();
  await expect(table.locator("tbody tr").filter({ hasText: "mel" }).nth(1).locator("code")).toHaveText("2");
  const bass = table.locator("tbody tr").filter({ hasText: "band.bass" }).first();
  await expect(bass.locator("code")).toHaveText("—");
  await bass.click();
  await expect(guide).toContainText("Use the arrows");
  await expect(guide).not.toContainText("E4");
  await next.click();
  await expect(guide).toContainText('n("0")');
  await page.getByRole("button", { name: "Listen without looking" }).click();
  await expect(guide).toHaveCount(0);
  await expect(toggle).toHaveCount(0);
  await page.getByRole("button", { name: "Show Strudel" }).click();
  await expect(guide).toBeVisible();
  await page.goto("/learn/U03.L02?step=S3");
  await stepIs(page, "S3");
  await expect(page.getByTestId("roll-canvas")).toBeVisible();
  await expect(toggle).toHaveCount(0);
  await expect(guide).toHaveCount(0);

  await seed(page, "after U10.CP");
  await page.goto("/learn/U11.L01?step=S4");
  await stepIs(page, "S4");
  await expect(guide).toContainText("C major pentatonic");
  await next.click();
  await next.click();
  await next.click();
  await expect(guide).toContainText('n("4")');
  await expect(guide).toContainText("degree 6");
  await expect(guide).toContainText("A4");
  await noOverflow(page);
  const target = page.getByTestId("target-roll");
  await expect(target.getByTestId("roll-canvas")).toBeVisible();
  await expect(target.getByTestId("scale-guide")).toHaveCount(0);
  const draft = page.getByTestId("workbench").getByTestId("piano-roll");
  await draft.screenshot({ path: info.outputPath("pentatonic.png") });
  const code = (await snapshot(page))?.code;
  if (!code) throw Error("No starter code");
  await setCode(page, code.replace("0 1 2 4", "0 1 2 3"));
  await draft.getByRole("button", { name: "Notes table" }).click();
  const fourth = table.locator("tbody tr").filter({ hasText: "mel" }).nth(3);
  await expect(fourth.locator("code")).toHaveText("3");
  await expect(fourth).toContainText("G4");
  await fourth.click();
  await expect(guide).toContainText("degree 5");
  await expect(guide).toContainText("G4");
  await expect(target.getByTestId("scale-guide")).toHaveCount(0);
});
