import { expect, test } from "@playwright/test";
import { expectNoOverflow } from "./support.ts";

test("a fresh blank take has no note, code or prompt, and carries a separate first draft into a reply", async ({
  page,
}) => {
  test.setTimeout(120000);
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 995, height: 710 });
  const room = page.getByRole("dialog", { name: "Listening room" });
  const button = (name: string) => room.getByRole("button", { name, exact: true });
  const choose = async () => {
    await page.goto("/practice");
    await page.getByRole("button", { name: "Open listening room" }).click();
    await room.getByRole("radio", { name: "Write by ear" }).click();
    await room
      .getByRole("combobox", { name: "Choose a challenge" })
      .selectOption({ label: "Unit 10 · One step into D" });
  };
  const editor = room.locator(".cm-content");
  const write = async (code: string) => {
    await editor.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(code);
  };
  await choose();
  await expect(editor).toContainText('note("~")', { timeout: 30000 });
  const takes = [
    "<[d5 ~ f5 c5] [a4 ~ e5 c#5]>",
    "<[f5 d5 c5 ~] [e5 g4 ~ c#5]>",
    "<[a4 [c5 d5] ~ f4] [e4 ~ a4 c#5]>",
    "<[~ d5 c5 a4] [g4 [a4 e5] ~ c#5]>",
    "<[c5 [a4 f4] d5 ~] [e5 ~ g4 c#5]>",
    "<[d5@2 [f5 e5] c5] [a4 g4 a4 c#5]>",
  ];
  const prior = Number((await room.textContent())?.match(/Take (\d+) ·/)?.[1]);
  const take = prior % takes.length;
  const music = `note("${takes[take]}").s("piano")`;
  await write('note("a3 b3")');
  await button("New take from blank").click();
  await expect(editor).toHaveText("");
  await expect(room).toContainText("Blank editor");
  await expect(room).not.toContainText(/Find D in the first bar|Start at |Select the rest/);
  await write('note("f4")');
  await button("Show starting prompt").click();
  await expect(editor).toHaveText('note("f4")');
  await button("Return to last take").click();
  await expect(editor).toHaveText('note("a3 b3")');
  // Take another version so the just-seen prompt doesn't count as blank.
  await button("New take from blank").click();
  await button("New take from blank").click();
  await expect(editor).toHaveText("");
  const testTake = (take + 1) % takes.length;
  const line = music.replace(takes[take] ?? "", takes[testTake] ?? "");
  await write(line);
  await choose();
  await expect(editor).toHaveText(line, { timeout: 30000 });
  await expect(room.getByTestId("blank-start")).toBeVisible();
  await button("Hear the part").click();
  await expect(button("Hear the part")).toBeVisible({ timeout: 20000 });
  await button("Play mine").click();
  await expect(button("Check my part")).toBeEnabled({ timeout: 20000 });
  const checked = page.waitForRequest(
    (r) => r.method() === "POST" && r.url().endsWith("/api/listening/recall"),
  );
  await button("Check my part").click();
  expect((await checked).postDataJSON()).toEqual({
    unit: "U10",
    take: testTake,
    setup: "blank",
    supports: [],
    result: "independent",
  });
  await expect(room).toContainText(
    "Full mix at the original speed, without tips or corrections · Blank editor",
  );
  await expect(editor).toHaveText(line);
  await expectNoOverflow(page);
  await write(line.replace("c#5", "d5"));
  await button("Play both").click();
  await expect(button("Save both in Studio")).toBeVisible({ timeout: 25000 });
  await page.goto("/progress");
  const history = page.getByTestId("writing-progress");
  await expect(history).toContainText("one part from a blank editor");
  await expect(history).toContainText("Full mix at the original speed");
  const entry = history.getByRole("button", { name: "Open One step into D in the Listening room" });
  if (!(await entry.isVisible())) await history.getByText(/^Other exercises/).click();
  await entry.click();
  await expect(room).toContainText("Resumed your reply");
  await expect(editor).toHaveText(line.replace("c#5", "d5"));
  await expectNoOverflow(page);
});
