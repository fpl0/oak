import type { FamilyId } from "@oak/api";
import type { OakStrudel } from "@oak/strudel";
import { expect, test } from "@playwright/test";
import { DAY, fixturePlan, warmItem } from "../../session/fixtures.ts";

test("Just listen counts in, stops the whole sequence and retries without starting a set", async ({
  page,
}) => {
  const { warmup } = fixturePlan();
  const starts: string[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST" && req.url().includes("/api/drills/sessions")) starts.push(req.url());
  });
  let familyId = "fam.rhy.read" as FamilyId;
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) => {
    warmup.items = [warmItem(`${DAY}:w:0`, { kind: "blocked-intro", familyId, cardIds: [familyId] })];
    return route.fulfill({ json: warmup });
  });
  await page.goto("/practice/review");
  const preview = page.getByTestId("listen-block");
  const status = preview.getByRole("status");
  const score = preview.getByTestId("listen-score");
  await expect(score.locator("svg")).toBeVisible({ timeout: 30_000 });
  expect(await score.ariaSnapshot()).toContain("Hits on beat");
  await expect(status).toContainText("Count-in · 4 clicks", { timeout: 30_000 });
  await expect(status).toContainText("Follow the notes", { timeout: 10_000 });
  const stop = preview.getByRole("button", { name: "Stop" });
  await stop.press("Space");
  await expect(status).toContainText("Stopped");
  await expect(preview.getByRole("button", { name: /Play again/ })).toBeFocused();
  await page.keyboard.press("r");
  await expect(status).toContainText("Example 1 of");
  await page.keyboard.press("Control+.");
  await expect(status).toContainText("Stopped");
  // The next example used to claim the bus again 450 ms after a global stop.
  await page.waitForTimeout(1000);
  expect(
    await page.evaluate(
      () => (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel.coordinator.get().activeId,
    ),
  ).toBeNull();
  await expect(preview.locator("li[aria-current]")).toHaveCount(0);

  familyId = "fam.rhy.echo" as FamilyId;
  await page.reload();
  await expect(status).toContainText("Count-in · 4 clicks", { timeout: 30_000 });
  await expect(score).toHaveCount(0);
  await stop.click();
  await page.evaluate(() => {
    const oak = (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel;
    const unlock = oak.unlock;
    oak.unlock = async () => {
      oak.unlock = unlock;
      return false;
    };
  });
  await preview.getByRole("button", { name: /Play again/ }).click();
  await expect(status).toContainText("Sound did not play");
  await preview.getByRole("button", { name: /Retry sound/ }).press("Enter");
  await expect(status).toContainText("Count-in");
  await stop.click();

  familyId = "fam.pit.compare" as FamilyId;
  await page.reload();
  await expect(preview).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(
      () =>
        preview.evaluate((block) => {
          const oak = (globalThis as unknown as { __oakStrudel?: OakStrudel }).__oakStrudel;
          const label = block.querySelector("li[aria-current]")?.textContent?.match(/Higher|Lower|Same/)?.[0];
          const live = block.querySelector("[role=status]")?.textContent;
          return label && live?.includes(label) ? (oak?.master.level().rms ?? 0) : 0;
        }),
      { timeout: 20_000, intervals: [40] },
    )
    .toBeGreaterThan(0.001);
  await stop.click();
  expect(starts).toEqual([]);
});

test("the first filter preview teaches both directions and names the sound being played", async ({
  page,
}) => {
  const { warmup } = fixturePlan();
  const familyId = "fam.snd.params" as FamilyId;
  warmup.items = [warmItem(`${DAY}:w:0`, { kind: "blocked-intro", familyId, cardIds: [familyId] })];
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) => route.fulfill({ json: warmup }));
  await page.goto("/practice/review");
  const block = page.getByTestId("listen-block");
  await expect(block.getByTestId("listen-for")).toContainText("brighter or darker in the second bar", {
    timeout: 40000,
  });
  const examples = block.getByRole("listitem");
  const changes = ["Brighter (filter opened)", "Darker (filter closed)"];
  const first = (await examples.first().textContent())?.includes("Brighter") ? 0 : 1;
  await expect(examples.nth(1)).toContainText(changes[1 - first] as string);
  await expect(block.getByRole("status")).toContainText(changes[first] as string);
  await expect(block.getByRole("status")).toContainText(changes[1 - first] as string, { timeout: 8500 });
});
