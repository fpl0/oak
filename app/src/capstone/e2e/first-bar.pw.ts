import type { SessionDay } from "@oak/api";
import { expect, type Page, test } from "@playwright/test";
import { api, editor, SHOTS, setCode } from "./w5-support.ts";

const read = (page: Page) =>
  page.evaluate(
    () =>
      (
        globalThis as unknown as { __oakStrudel: { editors: Map<string, { getCode(): string }> } }
      ).__oakStrudel.editors
        .get("oak_capstone-C0_0_")
        ?.getCode() ?? "",
  );
test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await api(page, "POST", "/dev/seed", { point: "after U01.CP" });
  await page.goto("/capstone/C0");
});

test("C0 starts empty, the pulse and example are local, and the first hand-written kick survives reload", async ({
  page,
}) => {
  await page.getByRole("radio", { name: "From scratch" }).click();
  await expect(page.getByText(/Clap a steady four/)).toBeVisible();
  await page.getByRole("button", { name: "Start session 1 of 1" }).click();
  await editor(page, "C0");
  expect((await read(page)).trim()).toBe("setcpm(100/4)");
  const guide = page.getByRole("region", { name: "Your first bar" });
  await expect(guide).toBeVisible();
  await guide.getByRole("button", { name: /Pulse/ }).click();
  await expect(guide.getByRole("button", { name: "Stop" })).toBeVisible();
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            (
              globalThis as { __oakStrudel?: { master: { level(): { rms: number } } } }
            ).__oakStrudel?.master.level().rms ?? -1,
        ),
      { intervals: [50, 80, 100], timeout: 4200 },
    )
    .toBeGreaterThan(0.005);
  await guide.getByRole("button", { name: /Hear Oak/ }).click();
  await expect(guide.getByRole("button", { name: "Stop" })).toBeVisible();
  await guide.getByRole("button", { name: "Stop" }).click();
  expect((await read(page)).trim()).toBe("setcpm(100/4)");
  await page.screenshot({ path: `${SHOTS}/from-scratch.png` });
  await guide.getByRole("button", { name: "Add an empty part" }).click();
  await expect(guide).toContainText("Replace a ~");
  await page.keyboard.type("bd");
  await expect.poll(() => read(page)).toContain('kick: s("bd ~ ~ ~")');
  await guide.getByRole("button", { name: "See code" }).click();
  await expect(guide.locator("pre")).toContainText("snare:");
  await expect(guide.getByRole("button", { name: /Use Oak/ })).toHaveCount(0);
  const piece = await read(page);
  await expect
    .poll(async () => {
      const sketches = await api<{ items: { id: string; originId: string }[] }>(
        page,
        "GET",
        "/sketches?origin=capstone",
      );
      const id = sketches.items.find((x) => x.originId === "C0")?.id;
      if (!id) return null;
      const saved = await api<{ versions: { code: string }[] }>(page, "GET", `/sketches/${id}`);
      return saved.versions.at(-1)?.code;
    })
    .toBe(piece);
  await page.reload();
  await editor(page, "C0");
  expect(await read(page)).toBe(piece);
  await expect(guide).toContainText("Answer the low hits");
  const groove = 'setcpm(101/4)\nkick: s("bd ~ [~ bd] ~")\nsnare: s("~ sd ~ sd")\nhats: s("hh*8")';
  await setCode(page, "C0", groove);
  await expect(guide).toContainText("four [ ] groups", { timeout: 30_000 });
  await expect(guide).not.toContainText("Answer the low hits");
  await setCode(page, "C0", groove.replace("~ sd ~ sd", "<[~ sd ~ sd]!3 [sd sd ~ sd]>"));
  await expect(guide).toContainText("Listen with the code hidden", { timeout: 30_000 });
  await expect(page.getByTestId("req-count")).toHaveText("6 of 6 met");
  await page.getByTestId("check-track").click();
  await expect(page.getByTestId("release")).toBeEnabled();
  const day = () => api<SessionDay>(page, "GET", "/session/day");
  const direct = (await day()).openSessions?.find((s) => s.mapItemId === "C0.S1");
  expect(direct?.directCapstone).toBe(true);
  await page.goto("/");
  await expect(page.getByTestId("start-session")).toContainText("Resume session");
  await expect(page.locator("#setlist-h")).toContainText("Intro");
  await expect(page.getByTestId("goal-gradient")).not.toContainText("tb.");
  await page.getByTestId("start-session").click();
  await expect(page).toHaveURL(/\/capstone\/C0$/);
  await editor(page, "C0");
  await expect(page.getByTestId("req-count")).toHaveText("6 of 6 met");
  await page.getByTestId("check-track").click();
  await expect(page.getByTestId("release")).toBeEnabled();
  await page.getByTestId("release").click();
  const dialog = page.getByRole("dialog", { name: "Release to the album" });
  await dialog.getByLabel(/One line for the liner notes/).fill("The last snare turns the corner.");
  await dialog.getByTestId("record-take").click();
  await expect(dialog.getByTestId("take-audio")).toBeVisible({ timeout: 30000 });
  await dialog.getByTestId("confirm-release").click();
  await expect.poll(async () => (await day()).summarySessionId).toBe(direct?.id);
  const recorded = await day();
  expect(recorded.openSessions?.find((s) => s.id === direct?.id)).toBeUndefined();
  expect(recorded.ended.find((s) => s.id === direct?.id)?.activeMinutes).toBeGreaterThan(0.1);
});
test("an untouched first bar can switch between the example and the tempo without losing the starter", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Start session 1 of 1" }).click();
  await editor(page, "C0");
  const code = await read(page);
  expect(code).toContain("snare:");
  await page.getByRole("button", { name: /Start from scratch/ }).click();
  expect((await read(page)).trim()).toBe("setcpm(100/4)");
  await page.getByRole("button", { name: "See code", exact: true }).click();
  await page.getByRole("button", { name: "Use Oak’s starter" }).click();
  await expect.poll(() => read(page)).toBe(code);
});
