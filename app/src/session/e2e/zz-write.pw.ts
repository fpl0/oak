import { expect, test } from "@playwright/test";
import { api, expectNoOverflow } from "./support.ts";

test("write a hi-hat part by ear, repair a missed beat and take an original reply into Studio", async ({
  page,
  request,
}, info) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/practice");
  const room = page.getByRole("dialog", { name: "Listening room" });
  const button = (name: string) => room.getByRole("button", { name, exact: true });
  const editor = room.locator(".cm-content");
  const write = async (text: string) => {
    await editor.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(text);
  };
  const open = async () => {
    await page.getByRole("button", { name: "Open listening room" }).click();
    await room.getByRole("radio", { name: "Write by ear" }).click();
    await expect(editor).toBeVisible({ timeout: 20000 });
  };
  await open();
  await expect(room).toContainText("Four small steps");
  await room.screenshot({ path: info.outputPath("writing.png") });
  await button("Hear the part").click();
  await button("Stop").click();
  await button("Practise one bar").click();
  await room.getByLabel("Bar to practise").selectOption("1");
  await expect(button("Target then mine")).toBeDisabled();
  await button("Echo this bar").click();
  const stage = room.getByTestId("echo-stage").locator('[aria-current="step"]');
  const level = () =>
    page.evaluate(
      () =>
        (
          globalThis as { __oakStrudel?: { master: { level(): { rms: number } } } }
        ).__oakStrudel?.master.level().rms ?? 0,
    );
  await expect(stage).toHaveText("Listen", { timeout: 20000 });
  await expect.poll(level, { intervals: [30, 50, 80], timeout: 1800 }).toBeGreaterThan(0.001);
  await expect(stage).toHaveText("Your turn");
  await page.waitForTimeout(500);
  expect(await level()).toBeLessThan(0.001);
  await expect(stage).toHaveText("Listen again");
  await expect.poll(level, { intervals: [30, 50, 80], timeout: 1800 }).toBeGreaterThan(0.001);
  await expect(button("Echo this bar")).toBeVisible();
  await expect(room).toContainText("Listen to the whole part once");
  await button("Solo the hi-hat").click();
  await button("¾ speed").click();
  await expect(room.getByTestId("current-mix")).toHaveText("Solo · ¾ speed");
  await expect(button("Bring back the band")).not.toHaveAttribute("aria-pressed");
  await expect(button("Original speed")).not.toHaveAttribute("aria-pressed");
  await button("Select the rest").click();
  await page.keyboard.insertText("hh ~ ~ ~");
  await expect(editor).toContainText('s("hh ~ ~ ~")');
  await button("Target then mine").click();
  await expect(stage).toHaveText("My bar");
  await button("Close bar practice").click();
  await expect(room.getByTestId("echo-stage")).toHaveCount(0);
  await expect(room).not.toContainText("This take is guided.");
  await expect(button("Check my part")).toBeDisabled();
  await button("Hear the part").click();
  await expect(room.getByText("Play your part to the end, then check it.")).toBeVisible({ timeout: 20000 });
  await button("Original speed").click();
  await button("Bring back the band").click();
  await expect(room.getByTestId("current-mix")).toHaveText("With the band · Original speed");
  await editor.press("ControlOrMeta+Enter");
  await expect(button("Check my part")).toBeEnabled({ timeout: 20000 });
  await button("Check my part").click();
  await expect(room).toContainText("Bar 1 · beat 3");
  await expect(room).not.toContainText("hh ~ hh ~");
  await expect(button("First draft then match")).toHaveCount(0);
  await button("Find nearby in draft").click();
  await expect(editor).toBeFocused();
  await room.screenshot({ path: info.outputPath("first-miss.png") });
  await button("Hear this bar").click();
  await expect(button("Hear this bar")).toBeVisible({ timeout: 10000 });
  await button("My bar").click();
  await expect(button("My bar")).toBeVisible({ timeout: 10000 });
  await page.keyboard.press("Escape");
  await open();
  await expect(editor).toContainText("hh ~ ~ ~");
  await expect(room).toContainText("Last check · Bar 1 · beat 3");
  await button("Hear the part").click();
  await expect(button("Hear the part")).toBeVisible({ timeout: 20000 });
  await write('hats: s("hh*2").bank("RolandTR909").gain(.76)');
  await expect(button("My bar")).toBeEnabled();
  await button("Play mine").click();
  await expect(button("Check my part")).toBeEnabled({ timeout: 20000 });
  await button("Check my part").click();
  await expect(room).toContainText("You found the part with help.");
  await expect(room).toContainText("First match · Solo · ¾ speed · One bar at a time · Correction");
  await expect(editor).toContainText('s("hh*2")');
  await button("First draft then match").click();
  await expect(stage).toHaveText("First draft");
  await expect.poll(level, { intervals: [30, 50, 80], timeout: 1800 }).toBeGreaterThan(0.001);
  await expect(stage).toHaveText("Match");
  await expect.poll(level, { intervals: [30, 50, 80], timeout: 1800 }).toBeGreaterThan(0.001);
  await expect(button("First draft then match")).toBeVisible();
  await room.getByText("Compare the two lines of Strudel").click();
  await expect(room).toContainText("Bar 1 · beat 3 · Added a sound");
  await expect(room).toContainText("First draft · Solo · ¾ speed · One bar at a time");
  await expect(room).toContainText("Added before matching · Correction");
  const changed = room.getByRole("combobox", { name: "Changed bar to compare" });
  await expect(changed.locator("option")).toHaveText(["Bar 1", "Bar 2"]);
  await changed.selectOption({ label: "Bar 2" });
  await expect(room).toContainText("Bar 2 · beat 3 · Added a sound");
  await button("First draft then match").click();
  await expect(stage).toHaveText("First draft");
  await changed.selectOption({ label: "Bar 1" });
  await expect(stage).toHaveCount(0);
  await expect(room.locator("details").filter({ hasText: "First draft" }).last()).toContainText(
    's("hh ~ ~ ~")',
  );
  await expect(editor).toContainText('s("hh*2")');
  await expect(button("Play both")).toBeDisabled();
  await write('hats: s("hh ~ hh ~").bank("RolandTR909").gain(.76)');
  await button("Play both").click();
  await expect(room).toContainText("Both parts sound the same");
  await write('hats: s("hh ~ ~ hh").bank("RolandTR909").gain(.76)');
  await button("Play both").click();
  await expect(button("Save both in Studio")).toBeVisible({ timeout: 25000 });
  await expect(room).toContainText("First change · Bar 1 · beat 3");
  await expect(room).toContainText("One tick moved in each repeat.");
  await button("Original bar").click();
  await expect(button("Original bar")).toBeVisible({ timeout: 10000 });
  await button("Reply bar").click();
  await expect(button("Reply bar")).toBeVisible({ timeout: 10000 });
  const thought =
    "I kept the first tick on beat one. The second waits a beat to make more room for the clap.";
  await room.getByLabel("What did you keep, and why?").fill(thought);
  await room.screenshot({ path: info.outputPath("reply.png") });
  const history = await api<{ items: { unit: string; take?: number }[] }>(
    request,
    "GET",
    "/api/listening/recall",
  );
  expect(history.items.filter((entry) => entry.unit === "U01" && entry.take !== undefined)).toMatchObject([
    { unit: "U01", take: 0, result: "guided", level: 0, supports: ["solo", "slow", "bar", "correction"] },
  ]);
  await button("Save both in Studio").click();
  await expect(page.getByTestId("sketch-title")).toHaveText(/^Four small steps · My answer/, {
    timeout: 25000,
  });
  const sketchId = new URL(page.url()).pathname.split("/").at(-1);
  const saved = await api<{ versions: { analysis: { bars: number } }[] }>(
    request,
    "GET",
    `/api/sketches/${sketchId}`,
  );
  expect(saved.versions[0]?.analysis?.bars).toBe(4);
  await page.evaluate((id) => localStorage.removeItem(`oak.studio.length.${id}`), sketchId);
  await page.reload();
  const studio = page.locator(".cm-content").first();
  await expect(studio).toContainText('s("hh*2")');
  await expect(studio).toContainText('s("hh ~ ~ hh")');
  await expect(studio).toContainText("arrange(");
  await expect(studio).not.toContainText(thought);
  await expect(page.getByTestId("locked-hints")).toBeHidden();
  const version = page.getByTestId("version-row").first();
  const details = version.locator("summary");
  await details.focus();
  await page.keyboard.press("Enter");
  await expect(version.getByText(thought, { exact: false })).toBeVisible();
  await expect(version).toContainText("First match · Solo");
  await expect(version).toContainText("beat 3 · Added a sound");
  await details.click();
  await expect(version.getByText(thought, { exact: false })).toBeHidden();
  // A beginner can save the form before the Advanced Sections lens opens at U09.
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-sections", "call reply");
  await expect(page.getByRole("combobox", { name: "Length" })).toHaveValue("4");
  await page.getByTestId("play-toggle").click();
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-playing", "1");
  await page.getByTestId("play-toggle").click();
  await expectNoOverflow(page);
});

test("an unassisted listen and a three-bar answer keep the extra ending through reload and Studio", async ({
  page,
  request,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  const room = page.getByRole("dialog", { name: "Listening room" });
  const button = (name: string) => room.getByRole("button", { name, exact: true });
  const editor = room.locator(".cm-content");
  const open = async () => {
    await page.goto("/practice");
    await page.getByRole("button", { name: "Open listening room" }).click();
    await room.getByRole("radio", { name: "Write by ear" }).click();
    await expect(editor).toBeVisible({ timeout: 20000 });
  };
  const write = async (value: string) => {
    await editor.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(`hats: s("${value}").bank("RolandTR909").gain(.76)`);
  };
  await open();
  const take = Number((await room.textContent())?.match(/Take (\d+) ·/)?.[1]);
  const pattern = ["hh ~ hh ~", "~ hh ~ hh", "hh hh ~ hh", "hh ~ ~ hh", "~ hh hh ~", "~ hh hh hh"][take - 1];
  if (!pattern) throw Error("No matching take");
  await button("Hear the part").click();
  await expect(button("Hear the part")).toBeVisible({ timeout: 20000 });
  await write(pattern);
  await button("Play mine").click();
  await expect(button("Check my part")).toBeEnabled({ timeout: 20000 });
  await button("Check my part").click();
  await expect(room).toContainText("First match · Full mix at the original speed");
  const choose = room.getByLabel("Reply length");
  await choose.selectOption("1");
  await write(`<[${pattern}] [${pattern}] [hh ~ ~ hh]>`);
  await page.reload();
  await open();
  await expect(choose).toHaveValue("1");
  await choose.selectOption("0");
  await expect(choose.locator("option:checked")).toHaveText("Auto · 3 bars");
  await write(`<[${pattern}] [${pattern}] [hh ~ hh hh]>`);
  await editor.press("ControlOrMeta+Enter");
  await expect(button("Stop")).toBeVisible({ timeout: 5000 });
  await expect(room.getByTestId("pulse-strip").locator("[data-pulse]")).toHaveCount(12);
  await button("Stop").click();
  await button("Play both").click();
  await expect(room.getByTestId("pulse-strip").locator("[data-pulse]")).toHaveCount(20);
  await expect(button("Save both in Studio")).toBeVisible({ timeout: 30000 });
  await expect(room).toContainText("First change · Bar 3 · beat 1");
  await expect(button("Original bar")).toHaveCount(0);
  await button("Reply bar").click();
  await expect(button("Reply bar")).toBeVisible({ timeout: 10000 });
  await button("Save both in Studio").click();
  await expect(page.getByTestId("sketch-title")).toHaveText(/^Four small steps · My answer/, {
    timeout: 25000,
  });
  const id = new URL(page.url()).pathname.split("/").at(-1);
  const saved = await api<{ versions: { code: string; analysis: { bars: number } }[] }>(
    request,
    "GET",
    `/api/sketches/${id}`,
  );
  expect(saved.versions[0]?.analysis?.bars).toBe(5);
  expect(saved.versions[0]?.code).toContain("[3, hatsReply]");
  await expectNoOverflow(page);
});

test("the reverb hint scrolls into view, and angle brackets play a setting across a bar", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 820, height: 760 });
  await page.goto("/practice");
  await page.getByRole("button", { name: "Open listening room" }).click();
  const room = page.getByRole("dialog", { name: "Listening room" });
  await room.getByRole("radio", { name: "Write by ear" }).click();
  const picker = room.getByRole("combobox", { name: "Choose a challenge" });
  const label = await picker.locator("option").filter({ hasText: "A wall behind the guitar" }).textContent();
  if (!label) throw Error("Missing reverb study");
  await picker.selectOption({ label });
  const button = (name: string) => room.getByRole("button", { name, exact: true });
  await button("Get a hint").click();
  await expect(room.getByTestId("writing-hint")).toBeInViewport({ ratio: 0.92 });
  await expect(room.getByTestId("sound-pattern")).toContainText('room("<0 0.9>")');
  await button("Hear two bars").click();
  await expect(button("Stop two bars")).toBeVisible({ timeout: 15000 });
  const active = room.getByTestId("sound-pattern").locator('[aria-current="step"]');
  await expect(active).toHaveText("0");
  await expect(active).toHaveText("0.9", { timeout: 5000 });
  await button("Stop two bars").click();
  await button("Hide hint").click();
  await expect(room.getByTestId("sound-pattern")).toHaveCount(0);
  await button("Show one solution").click();
  await expect(room.getByText("One way to play it")).toBeInViewport();
  await expectNoOverflow(page);
});
